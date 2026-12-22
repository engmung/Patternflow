// ═══════════════════════════════════════════════════════════
// PatternFlow - who holds the panel's two RTP-MIDI places
//
// A computer that sleeps, crashes or loses its Wi-Fi never says goodbye, and
// AppleMIDI waits for one. It kept the place, and a call from an id it already
// has gets no answer from it. So the computer called again and again, the panel
// said nothing, and restarting the panel was the only way back in.
//
// This file sees every packet before the library does and clears what is in the
// way of a call. rtpMIDI was the model: called again by a panel it already
// knew, it said yes every time (measured 2026-12-22, version 1.1.14).
//
// AppleMIDI itself stays as it ships. It is CC BY-SA and this tree is MIT, so
// a patched copy has no place here.
//
// Everything here runs on the task that calls midi.read(), except copyPeer().
//
// License: MIT
// ═══════════════════════════════════════════════════════════
#pragma once

#include <Arduino.h>
#include <WiFiUdp.h>
#include <atomic>

// Initiator as well as listener: a panel that remembers its host can invite
// it on every boot, so a session survives the panel rebooting without a
// person reopening rtpMIDI (Windows) or Audio MIDI Setup (macOS). The host
// is a setting (POST /api/midi?host=<ip>).
#define APPLEMIDI_INITIATOR
#define USE_EXT_CALLBACKS
#include <AppleMIDI.h>

#include "../../src/core_wifi.h"
#include "core_midi.h"

#ifndef PF_MIDI_RTP_PORT
#define PF_MIDI_RTP_PORT 5004
#endif
#ifndef PF_MIDI_SESSION_NAME
#define PF_MIDI_SESSION_NAME "Patternflow"
#endif

namespace PatternflowMidiRtp {

class SessionUdp;
inline bool controlPacket(SessionUdp& udp, const uint8_t* packet);
inline bool dataPacket(SessionUdp& udp, const uint8_t* packet);
inline void midiPacket(SessionUdp& udp, const uint8_t* header);   // in core_midi_rtp.h

inline uint32_t readWord(const uint8_t* p) {
  return (uint32_t)p[0] << 24 | (uint32_t)p[1] << 16 | (uint32_t)p[2] << 8 | p[3];
}

// What a session packet is about, in its third and fourth byte.
enum Command : uint16_t { CALL = 0x494E, YES = 0x4F4B, NO = 0x4E4F, GOODBYE = 0x4259, SYNC = 0x434B };   // IN, OK, NO, BY, CK
inline uint16_t commandOf(const uint8_t* packet) { return packet[2] << 8 | packet[3]; }

// How much of a session packet the library takes, and 0 when it takes none. It
// would look for MIDI in the rest, and wait for the end of what it finds there.
inline int sessionLength(const uint8_t* packet, int size) {
  if (size < 16 || packet[0] != 0xFF || packet[1] != 0xFF) return 0;
  const uint16_t command = commandOf(packet);
  if (command == SYNC) return size < 36 ? 0 : 36;
  if (readWord(packet + 4) != 2) return 0;   // the version
  if (command == GOODBYE) return 16;
  return command == CALL || command == YES || command == NO ? 17 + (int)strlen((const char*)packet + 16) : 0;
}

// The library's socket. The start of each session packet is shown to
// controlPacket() or dataPacket() first, and one that they are done with the
// library never sees. All they look at is in the first 16 bytes. Of a MIDI
// packet it gets the header alone, because it counts those and confirms them.
class SessionUdp : public WiFiUDP {
 public:
  using WiFiUDP::begin;
  uint8_t begin(uint16_t on) override {
    control = on == PF_MIDI_RTP_PORT;
    return WiFiUDP::begin(on);
  }
  int parsePacket() override {
    held = given = 0;
    if (WiFiUDP::parsePacket() <= 0) return 0;
    arrived++;
    // A session on the panel's own hotspot is somebody who uses it, also between
    // two cues. A sync comes in at least once a minute.
    PatternflowWifi::noteUse();
    held = WiFiUDP::read(head, 12);
    if (!control && held == 12 && head[0] >> 6 == 2 && (head[1] & 0x7F) == 0x61) {
      midiPacket(*this, head);
      head[held++] = 0;   // no commands
    } else {
      held += WiFiUDP::read(head + held, sizeof(head) - 1 - held);
      head[held] = 0;     // a name may be longer than the library's buffer
      held = sessionLength(head, held);
      if (held && (control ? controlPacket(*this, head) : dataPacket(*this, head))) held = 0;
    }
    WiFiUDP::flush();
    return held;
  }
  int available() override { return held - given; }
  int read() override { return given < held ? head[given++] : -1; }
  int read(unsigned char* buffer, size_t size) override {
    const int got = min((int)size, held - given);
    memcpy(buffer, head + given, got);
    given += got;
    return got;
  }
  // The next byte of a MIDI packet, and -1 behind its end.
  int next() {
    uint8_t one;
    return WiFiUDP::read(&one, 1) == 1 ? one : -1;
  }

  static inline uint32_t arrived = 0;

 private:
  uint8_t head[APPLEMIDI_NAMESPACE::DefaultSettings::MaxBufferSize];
  int held = 0, given = 0;
  bool control = false;
};

using Session = APPLEMIDI_NAMESPACE::AppleMIDISession<SessionUdp>;
using Place = APPLEMIDI_NAMESPACE::Participant<APPLEMIDI_NAMESPACE::DefaultSettings>;
constexpr size_t PLACES = APPLEMIDI_NAMESPACE::DefaultSettings::MaxNumberOfParticipants;
using Places = APPLEMIDI_NAMESPACE::Deque<Place, PLACES>;

// What APPLEMIDI_CREATE_INSTANCE expands to, spelled out so the object can be
// `inline` like everything else in this tree.
inline Session session(PF_MIDI_SESSION_NAME, PF_MIDI_RTP_PORT);

// The library's list is private, and nothing public takes a computer off it.
// An explicit instantiation may name a private member, so this reaches the
// list itself instead of keeping a second one in step with it. If a later
// version renames the member, the build stops here.
inline Places& placesOf(Session& s);
template <Places Session::*List> struct ListOpener {
  friend inline Places& placesOf(Session& s) { return s.*List; }
};
template struct ListOpener<&Session::participants>;

// Whoever opened a session syncs its clock at least once a minute, macOS and
// rtpMIDI every ten seconds or so. After this long two syncs in a row are
// missing. One lost packet must not make a computer look gone.
constexpr uint32_t SILENT_MS = 125000;
// A call that has not come to its second half by then is not going to.
constexpr uint32_t UNANSWERED_MS = 25000;
// A host that still has a session of its own has synced it by then.
constexpr uint32_t OWN_SYNC_MS = 11000;
// A session whose syncs nobody answers has ended by then. rtpMIDI forgot a
// silent panel after 25 to 35 seconds, and a Mac is said to need 50.
constexpr uint32_t GIVES_UP_MS = 180000;
constexpr uint32_t REINVITE_MS = 20000;
// The library would end an unanswered call after 13 s, and with a goodbye.
constexpr uint32_t RINGS_MS = 12500;
static_assert(OWN_SYNC_MS < REINVITE_MS, "awaitSync() counts back from the next invitation");

inline int peers = 0;                     // computers that are on and not silent
inline portMUX_TYPE peerMux = portMUX_INITIALIZER_UNLOCKED;
inline char peerName[APPLEMIDI_NAMESPACE::DefaultSettings::MaxSessionNameLen + 1] = "";
inline std::atomic<uint32_t> hostAddress{0};
inline std::atomic<uint32_t> hostId{0};   // from its answer; it may call from another address
inline std::atomic<uint32_t> lastInviteMs{0};

inline uint64_t silentFor(const Place& p) { return APPLEMIDI_NAMESPACE::now - p.lastSyncExchangeTime; }
// Both halves of the call went through. The library sends MIDI to the same ones.
inline bool isJoined(const Place& p) { return p.ssrc != 0 && p.remoteDataPort != 0; }
inline bool isSilent(const Place& p) { return silentFor(p) > (isJoined(p) ? SILENT_MS : UNANSWERED_MS); }
inline bool isOurCall(const Place& p) { return p.kind == APPLEMIDI_NAMESPACE::Initiator; }
inline bool isHost(const Place& p) {
  return (uint32_t)p.remoteIP == hostAddress.load() || (p.ssrc != 0 && p.ssrc == hostId.load());
}

// Yes, to a call the library leaves unanswered.
inline void answerCall(SessionUdp& udp, const uint8_t* call) {
  uint8_t yes[16 + sizeof(PF_MIDI_SESSION_NAME)];
  memcpy(yes, call, 12);   // signature, command, version, and the caller's token
  yes[2] = 'O';
  yes[3] = 'K';
  const uint32_t id = session.getSynchronizationSource();
  for (int i = 0; i < 4; i++) yes[12 + i] = (uint8_t)(id >> (24 - 8 * i));
  memcpy(yes + 16, PF_MIDI_SESSION_NAME, sizeof(PF_MIDI_SESSION_NAME));
  if (!udp.beginPacket(udp.remoteIP(), udp.remotePort())) return;
  udp.write(yes, sizeof(yes));
  udp.endPacket();
}

// The host may still have a session of its own. The panel does not call it
// before that would have shown, because with two it brings every note twice.
inline void awaitSync() { lastInviteMs = millis() - REINVITE_MS + OWN_SYNC_MS; }

// The host may also hold a session the panel has no place for: the panel
// restarted, or gave the place up while the host slept. Beside the session the
// panel opens then, it brings every note twice for as long as its syncs are
// answered. So after a yes to the panel's call they are not, until it has
// dropped it.
inline uint32_t leftoverId = 0;
inline uint64_t answeredAt = 0;
inline bool isLeftover(uint32_t id) {
  return id == leftoverId && APPLEMIDI_NAMESPACE::now - answeredAt < GIVES_UP_MS;
}

// The last place that somebody else needed while its computer was only silent.
// That may be asleep, and then a sync brings it back.
inline Place lent;

// Takes a computer off the list that may not know it.
inline void giveUp(Places& places, size_t i) {
  if (isHost(places[i])) leftoverId = places[i].ssrc;
  if (isJoined(places[i])) lent = places[i];
  places.erase(i);
}

// A place for one more. One that nobody is in makes room, or else whoever has
// been silent longest.
inline bool makeRoom(Places& places) {
  if (!places.full()) return true;
  size_t spare = PLACES;
  for (size_t i = 0; i < places.size(); i++) {
    const Place& p = places[i];
    if (p.ssrc == 0) {   // the panel's own call, and no answer yet
      places.erase(i);
      return true;
    }
    if (!isSilent(p)) continue;
    if (spare == PLACES || !isJoined(p) || (isJoined(places[spare]) && silentFor(p) > silentFor(places[spare]))) spare = i;
  }
  if (spare == PLACES) return false;
  giveUp(places, spare);
  return true;
}

// A sync from the one that lost its place. It is awake, and goes on where it was.
inline void takeBack(Places& places, uint32_t id) {
  if (id == 0 || id != lent.ssrc) return;
  const Place back = lent;
  lent = Place();
  for (size_t i = 0; i < places.size(); i++) if (places[i].ssrc == id) return;   // it called again
  if (makeRoom(places)) places.push_back(back);
  else lent = back;
}

// A computer calls. True when the panel is done with it. Otherwise the library
// comes next and takes it in if there is a free place.
inline bool callArrived(SessionUdp& udp, const uint8_t* call) {
  Places& places = placesOf(session);
  const uint32_t token = readWord(call + 8);
  const uint32_t id = readWord(call + 12);
  const IPAddress ip = udp.remoteIP();
  const uint16_t port = udp.remotePort();
  bool known = false;
  for (size_t i = places.size(); i-- > 0;) {
    Place& p = places[i];
    const bool sameIp = p.remoteIP == ip, samePort = p.remotePort == port;
    if (p.ssrc == id) {
      // It is on already. The panel called it, or it calls from somewhere else
      // while the old place still speaks: MIDIMonster has the same id on every
      // machine. This call gets no answer, and a later one does once the old
      // session is silent. One the panel opened it syncs every ten seconds. If
      // that has had no answer the program has restarted, and is taken in as new.
      if (silentFor(p) < (isOurCall(p) ? OWN_SYNC_MS : sameIp && samePort ? 0 : UNANSWERED_MS)) return true;
      if (isOurCall(p)) {
        places.erase(i);
        continue;
      }
      // It was here before. The place stays as it is, so a call that arrives
      // twice does no harm to the session it opened.
      if (isJoined(p) && p.initiatorToken != token && !p.firstMessageReceived) {   // it has played
        PatternflowMidi::clearNotes();   // see countPlaces()
        Serial.printf("[MIDI] rtp session: \"%s\" called again\n", p.sessionName);
      }
      p.remoteIP = ip;
      p.remotePort = port;
      p.lastSyncExchangeTime = APPLEMIDI_NAMESPACE::now;
      p.firstMessageReceived = true;   // its packets are numbered from anywhere
      known = true;
    } else if (sameIp && isOurCall(p) && p.ssrc == 0) {
      // The panel's own call to it is out. When both called in the same moment
      // the call of the larger id stands, so two panels come to the same end.
      // Later than that the computer's call makes the panel's needless.
      if (p.connectionAttempts < 2 && id < session.getSynchronizationSource()) return true;
      places.erase(i);
    } else if (sameIp && samePort) {
      // What the same program left behind before it restarted with a new id.
      places.erase(i);
    }
  }
  if (known) {
    answerCall(udp, call);
    return true;
  }
  makeRoom(places);
  return false;
}

// Whom the panel called says yes. It may still hold a place from a call of its
// own, and with both it would bring every note twice. True when it is no answer
// to a call that is still out: the library would take it for one all the same.
inline bool answerArrived(SessionUdp& udp, const uint8_t* answer) {
  Places& places = placesOf(session);
  const uint32_t token = readWord(answer + 8);
  const uint32_t id = readWord(answer + 12);
  const uint64_t now = APPLEMIDI_NAMESPACE::now;
  static uint64_t hungUpAt = 0;
  auto isIts = [&](const Place& p) {
    return p.ssrc == id || (p.remoteIP == udp.remoteIP() && p.remotePort == udp.remotePort());
  };
  size_t ours = PLACES, own = PLACES;
  bool isOut = false;
  for (size_t i = 0; i < places.size(); i++) {
    const Place& p = places[i];
    if (!isOurCall(p) || p.ssrc != 0) { if (isIts(p)) own = i; }
    else if (p.initiatorToken == token) ours = i;
    else isOut = isIts(p);
  }
  const Place& before = own == PLACES ? lent : places[own];
  if (ours == PLACES) {
    // node-rtpmidi says it with the token of the session it has. If that is not
    // the one it had a place for, it has started again since, and the panel's
    // last call left it with half a session. The library's goodbye ends that
    // one, and is only held back while there is a place (see hangUp()).
    if (isOut && before.initiatorToken != token) {
      if (own != PLACES) places.erase(own);
      if (isIts(lent)) lent = Place();
    }
    return true;
  }
  answeredAt = now;
  // The setting may have changed since the call went out.
  if ((uint32_t)udp.remoteIP() == hostAddress.load()) hostId = id;
  if (!isIts(before)) return false;
  if (before.ssrc == id && isJoined(before) && (!isSilent(before) || now - hungUpAt > REINVITE_MS)) {
    // Its own session may only have slept. The panel hangs up and calls once
    // more when a sync would have come. Silent even then, that session is over.
    hungUpAt = now;
    awaitSync();
    places.erase(ours);
    return true;
  }
  leftoverId = before.ssrc;
  if (own != PLACES) places.erase(own);
  if (isIts(lent)) lent = Place();
  return false;
}

// A goodbye names the computer and not the session. One that had two says it
// for the one it drops, and a Mac is said to be up to a minute late with it for
// the session it had before the panel restarted. So a place it opened is only
// closed: nothing goes there any more, the next caller may have it, and a sync
// opens it again. One the panel opened the library takes away.
inline bool goodbyeArrived(const uint8_t* goodbye) {
  Places& places = placesOf(session);
  const uint32_t id = readWord(goodbye + 12);
  if (lent.ssrc == id) lent = Place();
  for (size_t i = 0; i < places.size(); i++) {
    Place& p = places[i];
    if (p.ssrc != id) continue;
    const bool leftover = p.ssrc == leftoverId;
    if (leftover) leftoverId = 0;
    if (isOurCall(p)) {
      if (leftover) lastInviteMs = 0;   // it was for that one: call again at once
      return false;
    }
    awaitSync();
    p.remoteDataPort = 0;
    p.lastSyncExchangeTime = APPLEMIDI_NAMESPACE::now - UNANSWERED_MS - 1;
    return true;
  }
  return false;
}

inline bool controlPacket(SessionUdp& udp, const uint8_t* packet) {
  switch (commandOf(packet)) {
    case CALL: return callArrived(udp, packet);
    case YES: return answerArrived(udp, packet);
    case GOODBYE: return goodbyeArrived(packet);
    // MIDIMonster syncs here and not on the data port.
    case SYNC: takeBack(placesOf(session), readWord(packet + 4));
  }
  return false;
}

// Of the data port the syncs matter here, and the second half of a call.
inline bool dataPacket(SessionUdp& udp, const uint8_t* packet) {
  Places& places = placesOf(session);
  if (commandOf(packet) == CALL) {
    for (size_t i = 0; i < places.size(); i++) {
      Place& p = places[i];
      if (p.ssrc != readWord(packet + 12)) continue;
      // The panel's call was faster, and it called from another address. The
      // library would mix the two up.
      if (isOurCall(p)) return true;
      p.initiatorToken = readWord(packet + 8);   // the library does not keep it
    }
    return false;
  }
  if (commandOf(packet) != SYNC) return false;
  const uint32_t id = readWord(packet + 4);
  const bool opens = packet[8] == 0;   // from whoever opened the session
  takeBack(places, id);
  for (size_t i = 0; i < places.size(); i++) {
    Place& p = places[i];
    if (p.ssrc != id) continue;
    if (isOurCall(p)) return opens && isLeftover(id);
    if (p.remoteDataPort != 0) return false;
    // Closed. A sync that was sent before the goodbye does not open it.
    if (silentFor(p) < UNANSWERED_MS + 1000) return true;
    p.remoteDataPort = udp.remotePort();
    return false;
  }
  if (opens && (uint32_t)udp.remoteIP() == hostAddress.load()) leftoverId = id;
  return false;
}

// Who is on, from the library's own list. Its callbacks cannot say: joined
// comes again with every repeated packet, and left comes for a call of ours
// that nobody ever answered.
inline void countPlaces() {
  static uint32_t before[PLACES] = {};
  uint32_t on[PLACES] = {};
  int count = 0;
  const char* name = "";
  Places& places = placesOf(session);
  for (size_t i = 0; i < places.size(); i++) {
    const Place& p = places[i];
    if (!isJoined(p) || isSilent(p)) continue;
    on[count++] = p.ssrc;
    name = p.sessionName;
  }
  auto holds = [](const uint32_t* ids, uint32_t id) {
    for (size_t i = 0; i < PLACES; i++) if (ids[i] == id) return true;
    return false;
  };
  bool came = false, gone = false;
  for (size_t i = 0; i < PLACES; i++) {
    if (on[i] && !holds(before, on[i])) came = true;
    if (before[i] && !holds(on, before[i])) gone = true;
  }
  if (!came && !gone) return;
  memcpy(before, on, sizeof(before));
  portENTER_CRITICAL(&peerMux);
  __atomic_store_n(&peers, count, __ATOMIC_RELAXED);
  strncpy(peerName, name, sizeof(peerName) - 1);
  peerName[sizeof(peerName) - 1] = 0;
  portEXIT_CRITICAL(&peerMux);
  if (gone) {
    // The peer that pressed a key is gone, so the note-off that would have
    // released it is never coming. Held-note state has exactly one clearing
    // edge, and it just left the network; without this the button stays down
    // for the rest of the boot, and while it is down the observeFrame mask
    // reads it as "not physical" and silences the panel's own button too.
    // Called directly rather than queued: it only writes flags to false, which
    // no reader can tear. A key pressed in the last frame may still be in the
    // queue, and that one stays down until the next time.
    PatternflowMidi::clearNotes();
    Serial.printf("[MIDI] rtp session left (%d)\n", count);
  }
  if (came) Serial.printf("[MIDI] rtp session joined by \"%s\" (%d)\n", name, count);
}

// The library ends a call that nobody answered with a goodbye. That names the
// computer, and a host that wakes just then would end the session it still has.
// While the panel keeps a place for that one, it hangs up first and says nothing.
inline void hangUp() {
  Places& places = placesOf(session);
  size_t call = PLACES;
  bool kept = isHost(lent);
  for (size_t i = 0; i < places.size(); i++) {
    if (isOurCall(places[i]) && places[i].ssrc == 0) call = i;
    else kept |= isHost(places[i]);
  }
  if (kept && call != PLACES && silentFor(places[call]) > RINGS_MS) places.erase(call);
}

// Invite the remembered host, and keep inviting while it is not on.
inline void inviteIfDue() {
  const uint32_t address = hostAddress.load();
  if (address == 0) return;
  const uint32_t now = millis();
  const uint32_t last = lastInviteMs.load();
  if (last != 0 && now - last < REINVITE_MS) return;
  Places& places = placesOf(session);
  for (size_t i = 0; i < places.size(); i++)
    if (isHost(places[i]) && !isSilent(places[i])) return;   // on, or halfway in
  if (!makeRoom(places)) return;
  lastInviteMs = now;
  session.sendInvite(IPAddress(address), PF_MIDI_RTP_PORT);
}

inline void copyPeer(char* name, size_t size, int& count) {
  portENTER_CRITICAL(&peerMux);
  count = peers;
  strncpy(name, peerName, size - 1);
  name[size - 1] = 0;
  portEXIT_CRITICAL(&peerMux);
}

}  // namespace PatternflowMidiRtp
