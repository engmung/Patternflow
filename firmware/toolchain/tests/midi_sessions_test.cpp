// core_midi_rtp.h and midi_sessions.h as the firmware builds them, on the
// AppleMIDI library it ships, against computers that come and go. There is no
// socket and no real time: a step is 2 ms, the pf-midi task's own pace.
//
// The computers do what rtpMIDI 1.1.14 did when a pretend panel asked it
// (2026-12-22). It says yes to every call, also to one it has said yes to
// before, and it forgets a silent caller after 30 s without a word. A Mac is
// said to wait longer and to say goodbye then, so some of them do that.
#include <algorithm>
#include <atomic>
#include <cassert>
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <string>
#include <vector>
#ifdef _MSC_VER
#define __ATOMIC_RELAXED 0
template <class T> T __atomic_load_n(T* p, int) { return *p; }
template <class T, class V> void __atomic_store_n(T* p, V v, int) { *p = static_cast<T>(v); }
template <class T, class V> T __atomic_fetch_add(T* p, V v, int) { T was = *p; *p = static_cast<T>(was + v); return was; }
template <class T, class V> T __atomic_fetch_sub(T* p, V v, int) { T was = *p; *p = static_cast<T>(was - v); return was; }
template <class T, class V> T __atomic_add_fetch(T* p, V v, int) { return *p = static_cast<T>(*p + v); }
template <class T, class V> T __atomic_exchange_n(T* p, V v, int) { T was = *p; *p = static_cast<T>(v); return was; }
typedef uint16_t __uint16_t;
typedef uint32_t __uint32_t;
typedef uint64_t __uint64_t;
#define __attribute__(x)
#endif

// ── The board ────────────────────────────────────────────────────────────
static uint64_t clockMs = 1000;
static uint32_t millis() { return (uint32_t)clockMs; }
static uint32_t micros() { return (uint32_t)(clockMs * 1000); }
static uint32_t dice = 1;
static uint32_t roll() { dice ^= dice << 13; dice ^= dice >> 17; dice ^= dice << 5; return dice; }
static void randomSeed(unsigned long) {}
static long random(long low, long high) { return low + (long)(roll() % (uint32_t)(high - low)); }
typedef uint8_t byte;
using std::max;
using std::min;

struct String : std::string {
  String(const char* s = "") : std::string(s) {}
  String& operator+=(const char* s) { append(s); return *this; }
  String& operator+=(char c) { push_back(c); return *this; }
  String& operator+=(uint32_t v) { append(std::to_string(v)); return *this; }
};
struct IPAddress {
  uint32_t value;
  IPAddress(uint32_t v = 0) : value(v) {}
  operator uint32_t() const { return value; }
  bool operator==(const IPAddress& other) const { return value == other.value; }
  bool operator!=(const IPAddress& other) const { return value != other.value; }
  // The test writes addresses as plain numbers.
  bool fromString(const String& s) { value = (uint32_t)strtoul(s.c_str(), nullptr, 10); return value != 0; }
  String toString() const { return String(std::to_string(value).c_str()); }
};
#define INADDR_NONE 0

static bool loud = false;
struct {
  void printf(const char* format, ...) {
    if (!loud) return;
    std::printf("%10.3f  ", clockMs / 1000.0);
    va_list args;
    va_start(args, format);
    std::vprintf(format, args);
    va_end(args);
  }
  void println(const char* s) { printf("%s\n", s); }
} Serial;
struct {
  int status() { return 3; }
  IPAddress localIP() { return IPAddress(1); }
} WiFi;
enum { WL_CONNECTED = 3 };
#define ESP_OK 0
static bool mdns_service_exists(const char*, const char*, const char*) { return true; }
static int mdns_service_add(const char*, const char*, const char*, uint16_t, void*, size_t) { return ESP_OK; }
struct Preferences {
  bool begin(const char*, bool) { return true; }
  void end() {}
  bool getBool(const char*, bool value) { return value; }
  int getInt(const char*, int value) { return value; }
  String getString(const char*, const char* value) { return String(value); }
  void putBool(const char*, bool) {}
  void putInt(const char*, int) {}
  void putString(const char*, const String&) {}
};
struct portMUX_TYPE {};
#define portMUX_INITIALIZER_UNLOCKED {}
#define portENTER_CRITICAL(lock) (void)(lock)
#define portEXIT_CRITICAL(lock) (void)(lock)
#define MALLOC_CAP_SPIRAM 1u
#define MALLOC_CAP_8BIT 2u
static void* heap_caps_malloc(size_t size, uint32_t) { return malloc(size); }
static void heap_caps_free(void* p) { free(p); }
typedef void* TaskHandle_t;
#define pdPASS 1
#define pdMS_TO_TICKS(ms) (ms)
// The task "starts" and run() below does its work.
static int xTaskCreatePinnedToCore(void (*)(void*), const char*, uint32_t, void*, int, TaskHandle_t* task, int) {
  static int one;
  *task = &one;
  return pdPASS;
}
static uint32_t uxTaskGetStackHighWaterMark(TaskHandle_t) { return 0; }
static void vTaskDelay(int) {}
struct InputFrame {
  uint32_t now = 0;
  long knobs[4]{};
  int knobDeltas[4]{};
  bool btnPressed[4]{}, btnHeld[4]{}, knobAudioActive[4]{}, paramAbsoluteActive[4]{};
  float knobAudioValue[4]{};
  uint16_t paramAbsolute[4]{};
};

// ── The air ──────────────────────────────────────────────────────────────
typedef std::vector<uint8_t> Bytes;
struct Packet { Bytes bytes; uint32_t ip; uint16_t port; };        // ip and port of the computer
struct Flight { uint64_t due; bool toPanel; int socket; Packet packet; };
static std::vector<Flight> air;
static bool panelOnline = true;
static uint32_t lossPercent = 0;
static uint32_t slowMs = 0;                                        // up to this much later
static void put(bool toPanel, int socket, const Packet& packet) {
  if (!panelOnline || roll() % 100 < lossPercent) return;
  air.push_back({clockMs + 2 + (slowMs ? roll() % slowMs : 0), toPanel, socket, packet});
}

// WiFiUDP of core 2.0.17, with the two habits that matter: sending overwrites
// the address the last packet came from, and flush() drops what is unread.
struct UDP {
  virtual ~UDP() {}
  virtual uint8_t begin(uint16_t) = 0;
  virtual int parsePacket() = 0;
  virtual int available() = 0;
  virtual int read() = 0;
  virtual int read(unsigned char*, size_t) = 0;
  virtual void flush() = 0;
};
class WiFiUDP : public UDP {
 public:
  std::deque<Packet> waiting;
  uint8_t begin(uint16_t p) override { socket = p == 5004 ? 0 : 1; sockets[socket] = this; return 1; }
  void stop() {}
  int parsePacket() override {
    if (unread()) return 0;
    if (waiting.empty()) return 0;
    current = waiting.front().bytes;
    ip = waiting.front().ip;
    port = waiting.front().port;
    waiting.pop_front();
    at = 0;
    return (int)current.size();
  }
  int available() override { return (int)unread(); }
  int read() override { return unread() ? current[at++] : -1; }
  int read(unsigned char* to, size_t size) override {
    size = min(size, unread());
    if (size) memcpy(to, &current[at], size);
    at += size;
    return (int)size;
  }
  void flush() override { at = current.size(); }
  int beginPacket(IPAddress to, uint16_t toPort) { ip = to; port = toPort; sending.clear(); return port != 0; }
  size_t write(uint8_t b) { sending.push_back(b); return 1; }
  size_t write(const uint8_t* from, size_t size) { sending.insert(sending.end(), from, from + size); return size; }
  int endPacket() { put(false, socket, {sending, ip, port}); return 1; }
  IPAddress remoteIP() { return ip; }
  uint16_t remotePort() { return port; }
  static WiFiUDP* sockets[2];

 private:
  size_t unread() const { return current.size() - at; }
  Bytes current, sending;
  size_t at = 0;
  IPAddress ip;
  uint16_t port = 0;
  int socket = 0;
};
WiFiUDP* WiFiUDP::sockets[2];

namespace PatternflowWifi {
static int uses = 0;
static void noteUse() { uses++; }
}

#include "features/midi/core_midi_rtp.h"
#include <AppleMIDI.cpp>
using namespace PatternflowMidiRtp;

// ── A computer ───────────────────────────────────────────────────────────
static uint32_t wordAt(const Bytes& b, size_t i) {
  return (uint32_t)b[i] << 24 | (uint32_t)b[i + 1] << 16 | (uint32_t)b[i + 2] << 8 | b[i + 3];
}
static void addWord(Bytes& b, uint32_t v) { for (int i = 3; i >= 0; i--) b.push_back((uint8_t)(v >> (8 * i))); }

// A session of a computer's, opened by it or by the panel.
struct Link {
  bool mine;
  enum State { CALLING, HALF, ON } state;
  uint32_t token, panel;          // the panel's id: what comes from another one does not count
  uint64_t heard, next;           // the next try, or the next sync
  int count;                      // of either
};
struct Computer {
  uint32_t ip;
  uint32_t id;
  uint16_t port = 5004;
  std::string name = "Computer";
  bool calls = true;              // the panel is in its list, and it calls until it gets through
  bool answers = true;            // lets the panel in
  bool hangsUp = false;           // lets it in and says goodbye at once
  bool firewalled = false;        // hears no call
  bool aPanel = false;            // of two calls that cross, the one of the larger id stands
  bool anyPanel = false;          // does not look whose id is in the answer to a sync
  bool saysBye = false;           // when it lets go of a silent panel, as a Mac does
  bool syncsBack = false;         // node-rtpmidi answers the end of a sync with one of its own
  bool oldToken = false;          // and a call with the token of the one before it, also of half a session
  bool syncsOnControl = false;    // MIDIMonster, which has no idea that a session may end
  bool quickStart = true;         // syncs every 1.5 s at first
  uint32_t syncEvery = 10000;
  uint32_t patience = 30000;      // lets go of a silent panel after this
  bool online = true, asleep = false;
  int knobs = 0, byes = 0, called = 0, answered = 0;   // answered: the syncs of syncsBack
  uint64_t nextCall = 0, sleptAt = 0;
  uint16_t numbered = 0;
  std::vector<Link> links;

  Computer(uint32_t address, uint32_t ssrc) : ip(address), id(ssrc) {}
  Link* own() { for (Link& l : links) if (l.mine) return &l; return nullptr; }
  bool ownIsOn() { return own() && own()->state == Link::ON; }
  int sessions() const { int n = 0; for (const Link& l : links) n += l.state == Link::ON; return n; }
  void drop(size_t i) { links.erase(links.begin() + (long)i); }

  void send(int socket, const Bytes& bytes) {
    if (online && !asleep) put(true, socket, {bytes, ip, (uint16_t)(port + socket)});
  }
  Bytes command(char a, char b, uint32_t withToken) {
    Bytes p{0xFF, 0xFF, (uint8_t)a, (uint8_t)b};
    addWord(p, 2);
    addWord(p, withToken);
    addWord(p, id);
    if (a != 'B') p.insert(p.end(), name.c_str(), name.c_str() + name.size() + 1);
    return p;
  }
  Bytes sync(uint8_t count) {
    Bytes p{0xFF, 0xFF, 'C', 'K'};
    addWord(p, id);
    p.insert(p.end(), {count, 0, 0, 0});
    p.insert(p.end(), 24, 0);
    return p;
  }
  // The start of a MIDI packet. After it come the length and the commands.
  Bytes midiPacket() {
    numbered++;
    Bytes p{0x80, 0xE1, (uint8_t)(numbered >> 8), (uint8_t)numbered};
    addWord(p, (uint32_t)clockMs * 10);
    addWord(p, id);
    return p;
  }
  void call() {
    for (size_t i = links.size(); i-- > 0;) if (links[i].mine) drop(i);
    links.push_back({true, Link::CALLING, roll(), 0, clockMs, clockMs, 0});
  }
  void bye() { send(0, command('B', 'Y', 0)); }
  void leave() { for (const Link& l : links) if (l.state == Link::ON) bye(); links.clear(); }
  void crash() { links.clear(); nextCall = clockMs + 3000; }
  void sleep() { asleep = true; sleptAt = clockMs; }
  void wake(bool clockStopped) {
    asleep = false;
    if (!clockStopped) return;
    nextCall += clockMs - sleptAt;
    for (Link& l : links) { l.heard += clockMs - sleptAt; l.next += clockMs - sleptAt; }
  }
  // A note goes out once on every session it has.
  void play(uint8_t status, uint8_t note) {
    for (const Link& l : links) {
      if (l.state != Link::ON) continue;
      Bytes p = midiPacket();
      p.insert(p.end(), {3, status, note, 100});
      send(1, p);
    }
  }

  void receive(int socket, const Bytes& b) {
    if (!online || asleep || b.size() < 12) return;
    if (b[0] == 0x80) {
      for (const Link& l : links) if (l.state == Link::ON && l.panel == wordAt(b, 8)) { knobs++; break; }
      return;
    }
    const std::string what{(char)b[2], (char)b[3]};
    if (what == "CK") {
      answered += syncsBack && b[8] == 1;
      for (Link& l : links) {
        if (l.state != Link::ON || l.mine != (b[8] == 1)) continue;
        if (l.panel != wordAt(b, 4) && !(anyPanel && l.mine)) continue;
        l.heard = clockMs;
        if (b[8] < 2) send(1, sync((uint8_t)(b[8] + 1)));
        else if (syncsBack) send(1, sync(0));
      }
      return;
    }
    if (b.size() < 16 || wordAt(b, 4) != 2) return;
    const uint32_t token = wordAt(b, 8), panel = wordAt(b, 12);
    if (what == "IN") {
      if (firewalled) return;
      if (aPanel && socket == 0 && own() && own()->state == Link::CALLING) {
        if (own()->count < 2 && id > panel) return;
        links.clear();
      }
      called += socket == 0;
      Link* theirs = nullptr;
      for (Link& l : links) if ((oldToken || !l.mine) && l.panel == panel) theirs = &l;
      if (socket == 0 ? !answers : !theirs) { send(socket, command('N', 'O', token)); return; }
      if (!theirs) { links.push_back({false, Link::HALF, token, panel, 0, 0, 0}); theirs = &links.back(); }
      theirs->heard = clockMs;
      if (socket == 1) theirs->state = Link::ON;
      send(socket, command('O', 'K', oldToken ? theirs->token : token));
      if (socket == 1 && hangsUp) leave();
    } else if (what == "OK" && b.size() > 16 && b.back() == 0 && own() && own()->token == token) {
      Link& l = *own();
      if (socket == 0 && l.state == Link::CALLING) { l.state = Link::HALF; l.panel = panel; l.next = clockMs; l.count = 0; }
      if (socket == 1 && l.state == Link::HALF) {
        l.state = Link::ON;
        l.heard = clockMs;
        l.next = clockMs + (quickStart ? 0 : syncEvery);
        l.count = 0;
      }
    } else if (what == "NO" || what == "BY") {
      byes += what == "BY";
      for (size_t i = links.size(); i-- > 0;) {
        if (what == "NO" ? !links[i].mine || links[i].token != token : links[i].panel != panel) continue;
        if (links[i].mine) nextCall = clockMs + 5000;
        drop(i);
      }
    }
  }
  void tick() {
    if (asleep) return;
    for (size_t i = links.size(); i-- > 0;) {
      Link& l = links[i];
      if (l.state == Link::ON ? clockMs - l.heard > patience : !l.mine && !oldToken && clockMs - l.heard > 10000) {
        if (saysBye && l.state == Link::ON) bye();
        if (l.mine) nextCall = clockMs + 2000;
        drop(i);
      } else if (l.mine && clockMs >= l.next) {
        if (l.state == Link::ON) { l.next += quickStart && l.count++ < 6 ? 1500 : syncEvery; send(!syncsOnControl, sync(0)); continue; }
        if (l.count++ == 12) { nextCall = clockMs + 5000; drop(i); continue; }
        l.next = clockMs + 1000;
        send(l.state == Link::HALF, command('I', 'N', l.token));
      }
    }
    if (calls && !own() && clockMs >= nextCall && !(aPanel && !links.empty())) call();
  }
};

static std::vector<Computer*> everyone;
static void step() {
  clockMs += 2;
  for (size_t i = 0; i < air.size();) {
    if (air[i].due > clockMs) { i++; continue; }
    const Flight f = air[i];
    air.erase(air.begin() + (long)i);
    if (f.toPanel) { WiFiUDP::sockets[f.socket]->waiting.push_back(f.packet); continue; }
    for (Computer* c : everyone) {
      if (c->ip == f.packet.ip && c->port + f.socket == f.packet.port) c->receive(f.socket, f.packet.bytes);
    }
  }
  for (Computer* c : everyone) c->tick();
  pump();
  if (clockMs % 16 == 0) handle();
  // Never two places for one id, or a goodbye would leave one behind.
  Places& places = placesOf(session);
  if (places.size() == 2) assert(places[0].ssrc == 0 || places[0].ssrc != places[1].ssrc);
}
static void run(uint64_t ms) { for (const uint64_t end = clockMs + ms; clockMs < end;) step(); }

// One turn of a knob and one key: how often does each arrive?
static bool once(Computer& c) {
  const uint64_t trip = 60 + slowMs;
  const int knobs = c.knobs;
  sink(0xB0, 26, 65);
  run(trip);
  const uint32_t notes = PatternflowMidi::rxCount;
  c.play(0x90, 60);
  run(trip);
  const bool fine = c.knobs == knobs + 1 && PatternflowMidi::rxCount == notes + 1;
  c.play(0x80, 60);
  run(trip);
  return fine;
}
// Seconds until a computer and the panel hear each other, each thing once.
static double back(Computer& c, double limit) {
  const uint64_t from = clockMs;
  while (!once(c)) {
    if ((clockMs - from) / 1000.0 > limit) return -1;
    run(200);
  }
  return (clockMs - from) / 1000.0;
}
// Does anything get through, once or twice? The probe is a key and a knob.
static bool hears(Computer& c) {
  const int knobs = c.knobs;
  const uint32_t notes = PatternflowMidi::rxCount;
  sink(0xB0, 26, 65);
  c.play(0x90, 60);
  c.play(0x80, 60);
  run(60 + slowMs);
  return c.knobs > knobs && PatternflowMidi::rxCount > notes;
}
static int counted() {
  char name[32];
  int count;
  copyPeer(name, sizeof(name), count);
  assert((count > 0) == (name[0] != 0));
  return count;
}
static void startOver(std::vector<Computer*> with) {
  everyone.clear();
  air.clear();
  panelOnline = true;
  lossPercent = slowMs = 0;
  setHost("");
  placesOf(session).clear();
  leftoverId = 0;
  lent = Place();
  run(2);
  assert(counted() == 0);
  everyone = with;
}
static void setHostTo(const Computer& c) { setHost(IPAddress(c.ip).toString()); }
static void panelAway(uint64_t ms) { panelOnline = false; run(ms); panelOnline = true; }
static void restartPanel(uint64_t ms) {
  panelAway(ms);
  placesOf(session).clear();
  session.begin();   // draws a new id
  hostId = leftoverId = 0;
  lent = Place();
  lastInviteMs = millis();
}

static int situations = 0;
static double slowest = 0;
static void expect(const char* what, bool right) {
  situations++;
  if (right) return;
  std::printf("FAILED: %s\n", what);
  exit(1);
}
static void expectBack(const char* what, Computer& c, double limit) {
  const double s = back(c, limit);
  if (loud) std::printf("%-70s %s %.1f s\n", what, s < 0 ? "NOT back in" : "back after", s < 0 ? limit : s);
  slowest = max(slowest, s);
  expect(what, s >= 0);
}

static void expectStays(const char* what, Computer& c, int times) {
  for (int i = 0; i < times; i++) { run(3000); expect(what, c.sessions() == 1 && once(c)); }
}
static const uint32_t A = 101, B = 102, C = 103;

// Computers that call by themselves. The library alone never let one in again.
static void computersCall() {
  for (const uint64_t away : {10000, 40000, 180000, 600000}) {
    Computer a(A, 0xA1);
    startOver({&a});
    expectBack("first call", a, 1);
    for (int i = 0; i < 3; i++) {
      panelAway(away);
      expectBack("the panel's Wi-Fi was away, the computer calls again", a, 8);
      expect("and it is one computer", counted() == 1);
      expectStays("called again, and it stays", a, 40);
    }
  }
  {  // A program with a new id every time it starts.
    Computer a(A, 0xA1);
    startOver({&a});
    expectBack("first call", a, 1);
    for (uint32_t i = 0; i < 4; i++) {
      a.crash();
      a.id++;
      expectBack("restarted with a new id", a, 4);
      expect("the old place is gone", counted() == 1 && placesOf(session).size() == 1);
    }
  }
  {  // The same id from another address, and from another port.
    Computer a(A, 0xA1);
    startOver({&a});
    expectBack("first call", a, 1);
    a.crash();
    a.ip = C;
    expectBack("came back with another address", a, 35);
    a.crash();
    a.port = 6004;
    expectBack("restarted on another port", a, 35);
    a.crash();
    expectBack("restarted once more", a, 4);
    expect("still one computer", counted() == 1 && placesOf(session).size() == 1);
  }
  for (const uint32_t where : {A, B}) {  // A second one with the same id, here or on another machine.
    Computer a(A, 0xA1), twin(where, 0xA1);
    twin.port = 6004;
    startOver({&a});
    expectBack("first call", a, 1);
    everyone.push_back(&twin);
    for (int i = 0; i < 100; i++) {
      if (i % 20 == 7) while (a.own()->next > clockMs + 4) step();   // and one sync is lost
      if (i % 20 == 7) panelAway(20);
      run(3000);
      expect("of two with one id the first stays on", once(a) && twin.sessions() == 0);
    }
    a.online = false;
    expectBack("of two with one id the first is gone", twin, 35);
  }
  {  // Two programs on one computer.
    Computer a(A, 0xA1), other(A, 0xA2);
    other.port = 6004;
    startOver({&a, &other});
    for (int i = 0; i < 60; i++) { run(3000); expect("two programs on one computer", once(a) && once(other) && counted() == 2); }
  }
  {  // The panel's first yes is lost on the air.
    Computer a(A, 0xA1);
    startOver({&a});
    while (!a.own() || air.empty()) step();
    run(4);
    air.clear();
    expectBack("the first answer was lost", a, 3);
  }
  for (uint64_t late = 0; late < 40; late += 2) {  // The call itself twice, the second one late.
    Computer a(A, 0xA1);
    startOver({&a});
    while (!a.own() || air.empty()) step();
    run(late);
    a.send(0, a.command('I', 'N', a.own()->token));
    run(500);
    expectStays("a call that arrived twice", a, 12);
    expect("a call that arrived twice left the session alone", a.byes == 0 && counted() == 1);
  }
  {  // KadmiumRtpMidi repeats its call every five seconds for as long as it is on.
    Computer a(A, 0xA1);
    startOver({&a});
    expectBack("first call", a, 1);
    a.play(0x90, 61);
    for (int i = 0; i < 20; i++) {
      run(5000);
      for (const int half : {0, 1}) a.send(half, a.command('I', 'N', a.own()->token));
    }
    expect("a call that comes again and again lets go of no key", PatternflowMidi::noteHeld[1] && counted() == 1);
    Computer listener(B, 0xB1);   // Another one of these only listens, and its token is a new one each time.
    listener.calls = false;
    everyone.push_back(&listener);
    for (int i = 0; i < 20; i++) { listener.call(); run(5000); }
    expect("and so does the call of one that never plays", PatternflowMidi::noteHeld[1] && counted() == 2);
  }
  {  // Nobody plays for twenty minutes. On the panel's own hotspot that is somebody all the same.
    Computer a(A, 0xA1);
    a.syncEvery = 60000;
    a.patience = 200000;
    startOver({&a});
    expectBack("first call", a, 1);
    for (int i = 0; i < 10; i++) {
      const int uses = PatternflowWifi::uses;
      run(120000);
      expect("an open session is somebody who uses the panel", PatternflowWifi::uses != uses);
    }
    a.online = false;
    run(1000);
    const int uses = PatternflowWifi::uses;
    run(300000);
    expect("and a computer that vanished is nobody", PatternflowWifi::uses == uses);
  }
  {  // Restarted, and its packets are numbered from anywhere.
    Computer a(A, 0xA1);
    startOver({&a});
    for (int i = 0; i < 100; i++) { run(20); a.play(0x90, 60); a.play(0x80, 60); }
    const uint32_t gaps = PatternflowMidiTransport::packetGaps.load();
    a.crash();
    a.numbered = 0x7000;
    expectBack("restarted with the same id", a, 4);
    expect("a restart is no gap", PatternflowMidiTransport::packetGaps.load() == gaps);
  }
  {  // A caller that syncs once a minute, and one of its syncs is lost.
    Computer a(A, 0xA1);
    a.syncEvery = 60000;
    a.patience = 200000;
    startOver({&a});
    expectBack("first call", a, 1);
    for (int i = 0; i < 100; i++) {
      if (i % 20 == 7) while (a.own()->next > clockMs + 4) step();
      if (i % 20 == 7) panelAway(20);
      run(3000);
      expect("a lost sync changes nothing", counted() == 1 && once(a));
    }
    a.quickStart = a.online = false;
    a.crash();
    run(200000);
    a.online = true;
    expectBack("called again, and its first sync is a minute away", a, 8);
  }
}

static void computersShareTwoPlaces() {
  {  // Two vanish for good, a third calls.
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1);
    startOver({&a, &b, &c});
    c.calls = false;
    expectBack("first of two", a, 1);
    expectBack("second of two", b, 1);
    a.online = b.online = false;
    run(20000);
    c.calls = true;
    expectBack("two vanished, a third calls", c, 125);
    expect("only the third counts", counted() == 1);
  }
  {  // One vanishes for ten minutes while another plays on.
    Computer a(A, 0xA1), b(B, 0xB1);
    startOver({&a, &b});
    expectBack("first of two", a, 1);
    expectBack("second of two", b, 1);
    a.online = false;
    for (int i = 0; i < 200; i++) { run(3000); expect("the other plays on", once(b)); }
    expect("the silent one does not count", counted() == 1);
    a.online = true;
    expectBack("the first is back", a, 8);
    expect("both are on", once(b) && counted() == 2 && b.byes == 0);
  }
  {  // Two are on and a third keeps calling.
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1);
    c.calls = false;
    startOver({&a, &b, &c});
    expectBack("first of two", a, 1);
    expectBack("second of two", b, 1);
    c.calls = true;
    for (int i = 0; i < 200; i++) { run(3000); expect("a refused caller disturbs nobody", once(a) && once(b)); }
    expect("a third is refused", c.sessions() == 0 && counted() == 2);
  }
  {  // Callers that never finish calling.
    Computer a(A, 0xA1);
    a.calls = false;
    startOver({&a});
    for (uint32_t i = 0; i < 2; i++) {
      Computer half(C + i, 0xD1 + i);
      half.send(0, half.command('I', 'N', 1));
      run(10);
    }
    expect("two half calls are nobody", placesOf(session).size() == 2 && counted() == 0);
    a.calls = true;
    expectBack("two half calls hold their places for 25 s", a, 35);
  }
}

static void somebodySleeps() {
  for (const bool withHost : {false, true}) {  // A laptop sleeps, and wakes with its session.
    for (const uint64_t asleep : {30000, 180000, 1200000}) {
      Computer a(A, 0xA1);
      startOver({&a});
      expectBack("first call", a, 1);
      if (withHost) setHostTo(a);
      run(30000);
      a.sleep();
      run(asleep + 1234);
      expect("a sleeping computer stops counting", counted() == (asleep > 125000 ? 0 : 1));
      a.wake(true);
      expectBack("awake again", a, 11);
      expectStays("awake, one session", a, 40);
      expect("it kept the session it had", a.ownIsOn() && a.byes == 0 && counted() == 1);
    }
  }
  // It wakes while the panel is calling it. The library ends a call that nobody
  // answered with a goodbye, and whoever wakes in that second loses its session.
  for (uint64_t late = 0; late < 40000; late += 1100) {
    Computer a(A, 0xA1);
    a.calls = false;
    startOver({&a});
    a.call();
    expectBack("first call", a, 1);
    setHostTo(a);
    a.sleep();
    run(130000 + late);
    a.wake(true);
    expectBack("awake in the middle of a call", a, 20);
    expectStays("awake in the middle of a call, one session", a, 10);
  }
  {  // Another one comes while it sleeps, and there is a place for both.
    Computer a(A, 0xA1), b(B, 0xB1);
    a.calls = b.calls = false;
    startOver({&a, &b});
    a.call();
    expectBack("first call", a, 1);
    a.sleep();
    run(130000);
    b.call();
    expectBack("another one, while the first sleeps", b, 1);
    run(5000);
    a.wake(true);
    expectBack("awake, and another one is on", a, 11);
    run(11000);
    expect("the sleeper and the other one are on", once(b) && counted() == 2);
  }
  {  // The host sleeps and the other one vanishes. The host's is the place to keep.
    Computer a(A, 0xA1), b(B, 0xB1);
    a.calls = b.calls = false;
    for (const bool first : {true, false}) {
      a.asleep = false;
      a.links.clear();
      b.links.clear();
      b.online = true;
      startOver({&a, &b});
      (first ? a : b).call();
      run(500);
      (first ? b : a).call();
      run(500);
      expect("two are on", once(a) && once(b));
      setHostTo(a);
      a.sleep();
      b.online = false;
      run(200000);
      a.wake(true);
      expectBack("the host slept, and the other one is gone", a, 11);
      expect("the host kept its session", a.ownIsOn() && a.byes == 0);
      expectStays("the host is awake", a, 20);
    }
  }
  // Its place went to another one, and the panel calls it. It may sleep again
  // before the session it had has ended.
  for (const bool again : {false, true}) for (uint64_t late = 0; late < 20000; late += 900) {
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1);
    b.calls = c.calls = false;
    startOver({&a, &b, &c});
    expectBack("first call", a, 1);
    setHostTo(a);
    b.call();
    expectBack("a second one", b, 1);
    run(20000);
    a.sleep();
    run(130000);
    c.call();
    expectBack("a third takes the place", c, 1);
    c.leave();
    run(200000 + late);
    a.wake(true);
    expectBack("awake without a place", a, 22);
    if (again) {
      a.sleep();
      run(400000);
      a.wake(true);
    }
    expectBack("awake without a place, perhaps once more", a, 22);
    expectStays("awake without a place, one session", a, 20);
    expect("and nobody was told goodbye", once(b) && a.byes + b.byes == 0);
    a.crash();
    a.online = false;
    run(100000);
    while (placesOf(session).size() < 2 || placesOf(session)[1].ssrc != 0) step();
    a.online = true;
    expectBack("the program on the host was away, and is back while the panel calls", a, 2);
  }
  {  // It wakes with the panel's call, and syncs only when the panel calls once more.
    Computer a(A, 0xA1);
    a.calls = false;
    startOver({&a});
    a.call();
    expectBack("first call", a, 1);
    setHostTo(a);
    a.sleep();
    while (counted() || air.empty()) step();
    a.wake(true);
    a.own()->next = clockMs + 60000;
    run(1000);
    while (air.empty()) step();
    a.own()->next = clockMs;
    expectBack("a sync crosses the panel's second call", a, 1);
    expect("a sync crossed the panel's second call, and the session is the old one", a.ownIsOn() && a.byes == 0);
    expectStays("a sync crossed the panel's second call, one session", a, 10);
  }
}

// Somebody else needed the place of one that slept. A sync from it is enough to
// have a place again, because a program that never heard of the change goes on
// with the session it had, and some do that for ever.
static void aSleeperLosesItsPlace() {
  for (const bool hostFirst : {true, false}) {  // The panel needed it, to call a host that is not there.
    Computer a(A, 0xA1), b(B, 0xB1);
    startOver({&a, &b});
    expectBack("first of two", a, 1);
    expectBack("second of two", b, 1);
    setHostTo(a);
    if (!hostFirst) { b.sleep(); run(20000); }
    a.online = false;
    run(20000);
    if (hostFirst) b.sleep();
    run(300000);
    b.wake(true);
    expectBack("awake, and the panel has called its host meanwhile", b, 11);
    expectStays("awake, and the panel calls its host, one session", b, 20);
    expect("it kept the session it had, though the panel calls its host", b.ownIsOn() && b.byes == 0);
  }
  for (const bool first : {true, false}) for (const uint64_t asleep : {30000, 60000, 100000, 140000}) {  // The other one says goodbye, and a third calls, once.
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1);
    a.calls = b.calls = c.calls = false;
    startOver({&a, &b, &c});
    (first ? a : b).call();
    expectBack("first of two", first ? a : b, 1);
    (first ? b : a).call();
    expectBack("second of two", first ? b : a, 1);
    a.sleep();
    run(asleep);
    b.leave();
    run(1000);
    c.call();
    expectBack("one sleeps, one has left, and a third calls", c, 1);
    a.wake(true);
    const uint32_t notes = PatternflowMidi::rxCount;
    a.play(0x80, 60);
    run(100);
    expect("the third took the place that was left, and the sleeper has kept its own", PatternflowMidi::rxCount == notes + 1);
    expectBack("the sleeper is back beside the third", a, 11);
    run(11000);
    expect("and both are on", once(a) && once(c) && counted() == 2 && a.byes == 0);
  }
  for (const bool onControl : {false, true}) {  // A third has the place for as long as it is on.
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1);
    a.calls = b.calls = c.calls = false;
    a.syncsOnControl = onControl;
    a.patience = ~0u;
    startOver({&a, &b, &c});
    a.call();
    expectBack("first of two", a, 1);
    b.call();
    expectBack("second of two", b, 1);
    a.online = false;
    run(200000);
    c.call();
    expectBack("a third takes the place of one that vanished", c, 1);
    a.online = true;
    for (int i = 0; i < 20; i++) { run(3000); expect("a sync takes no place from anybody", once(b) && once(c) && counted() == 2); }
    c.leave();
    expectBack("the third has left, and the first goes on where it was", a, 11);
    expectStays("the first goes on where it was, one session", a, 20);
    expect("and the second one never noticed", once(b) && b.byes == 0 && counted() == 2);
  }
  {  // It has started again, and calls when both of the others have left.
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1);
    a.calls = b.calls = c.calls = false;
    startOver({&a, &b, &c});
    a.call();
    expectBack("first of two", a, 1);
    b.call();
    expectBack("second of two", b, 1);
    a.online = false;
    a.crash();
    run(130000);
    c.call();
    expectBack("a third takes the place of one that vanished", c, 1);
    b.leave();
    c.leave();
    run(1000);
    a.online = true;
    a.call();
    expectBack("the one that lost its place calls again", a, 1);
    expectStays("the one that lost its place called again, one session", a, 10);
  }
  {  // One vanished long ago, one sleeps, and two others come. Of the two places the sleeper's is the last to go.
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1), d(104, 0xD1);
    a.calls = c.calls = d.calls = false;
    startOver({&a, &b, &c, &d});
    a.call();
    expectBack("first of two", a, 1);
    expectBack("second of two", b, 1);
    a.online = false;
    run(100000);
    b.sleep();
    run(130000);
    c.call();
    expectBack("one vanished, one sleeps, and a third calls", c, 1);
    d.call();
    expectBack("and a fourth", d, 1);
    c.leave();
    b.wake(true);
    expectBack("the sleeper is back beside the fourth", b, 11);
    expect("with the session it had", b.ownIsOn() && b.byes == 0 && once(d));
  }
  for (uint64_t late = 0; late < 20000; late += 2300) {  // Both sleep, both places go, and the first of them was the host's.
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1), d(104, 0xD1);
    a.calls = b.calls = c.calls = d.calls = false;
    startOver({&a, &b, &c, &d});
    a.call();
    expectBack("first of two", a, 1);
    b.call();
    expectBack("second of two", b, 1);
    setHostTo(a);
    a.sleep();
    run(1000);
    b.sleep();
    run(130000);
    c.call();
    expectBack("two sleep, and a third calls", c, 1);
    d.call();
    expectBack("and a fourth takes the other place", d, 1);
    c.leave();
    d.leave();
    run(60000 + late);
    a.wake(true);
    run(60000);
    expectStays("the host lost its place first of two, one session", a, 10);
  }
}

// The host setting names the computer that the panel calls.
static void thePanelCalls() {
  for (const uint64_t away : {40000, 180000}) {
    Computer a(A, 0xA1), b(B, 0xB1);
    a.calls = false;
    startOver({&a});
    setHostTo(a);
    expectBack("the panel calls", a, 1);
    for (int i = 0; i < 3; i++) {
      panelAway(away);
      expectBack("the panel calls again", a, 60);
    }
    everyone.push_back(&b);
    expectBack("another one calls", b, 1);
    for (int i = 0; i < 3; i++) {
      a.crash();
      a.online = false;
      run(away);
      a.online = true;
      expectBack("the panel calls again, though another one is on", a, 60);
      expect("and the other one never noticed", once(b) && b.byes == 0 && counted() == 2);
    }
  }
  for (const uint64_t away : {10000, 40000, 180000}) {  // Both call.
    Computer a(A, 0xA1);
    startOver({&a});
    setHostTo(a);
    for (int i = 0; i < 6; i++) {
      expectBack("both call", a, 60);
      run(70000);
      expect("both call, and there is one session", a.sessions() == 1 && once(a));
      panelAway(away + 777u * (unsigned)i);
    }
  }
  for (const uint32_t id : {0xA1u, 0xFFFFFFF1u}) for (const bool panel : {false, true}) for (int apart = -60; apart <= 60; apart += 2) {
    Computer a(A, id);   // In the same moment, and the other end may be a panel too.
    a.aPanel = panel;
    a.calls = false;
    startOver({&a});
    run(100);
    if (apart < 0) { a.calls = true; a.nextCall = 0; run((uint64_t)-apart); setHostTo(a); }
    else { setHostTo(a); run((uint64_t)apart); a.calls = true; a.nextCall = 0; }
    expectBack("the two calls cross", a, 3);
    expectStays("the two calls crossed, one session", a, 20);
  }
  {  // The setting names a machine that is not there; another one calls.
    Computer a(A, 0xA1), absent(B, 0xB1);
    absent.online = false;
    startOver({&a, &absent});
    setHostTo(absent);
    expectBack("a caller while the panel calls someone else", a, 1);
    for (int i = 0; i < 60; i++) { run(3000); expect("an absent host takes nothing away", once(a) && counted() == 1); }
    expect("and nobody was told goodbye", a.byes == 0);
  }
  for (uint64_t late = 0; late < 20000; late += 700) {  // There is a second place at any moment of that.
    Computer a(A, 0xA1), b(B, 0xB1), absent(C, 0xC1);
    b.calls = absent.online = false;
    startOver({&a, &b, &absent});
    setHostTo(absent);
    run(1000 + late);
    b.call();
    expectBack("the panel's own call makes room", b, 1);
    expect("and the first one never noticed", once(a) && a.byes == 0);
  }
  for (int apart = -20; apart <= 20; apart += 2) {  // Another one calls in the moment the panel calls the host.
    Computer a(A, 0xA1), b(B, 0xB1);
    a.calls = b.calls = false;
    startOver({&a, &b});
    run(100);
    if (apart < 0) { b.call(); run((uint64_t)-apart); setHostTo(a); }
    else { setHostTo(a); run((uint64_t)apart); b.call(); }
    expectBack("the host is in, though another one called", a, 2);
    expect("and so is the other one", once(b));
  }
  {  // Two others are on. The host gets no place before one of them is gone.
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1);
    a.calls = false;
    startOver({&b, &c});
    expectBack("first of two", b, 1);
    expectBack("second of two", c, 1);
    everyone.push_back(&a);
    setHostTo(a);
    for (int i = 0; i < 60; i++) { run(3000); expect("the host pushes nobody out", once(b) && once(c)); }
    c.online = false;
    expectBack("the host gets the place of one that vanished", a, 150);
    expect("and the other one is still on", once(b));
  }
  {  // The program on the host has a new id, and does not call.
    Computer a(A, 0xA1);
    a.calls = false;
    startOver({&a});
    a.call();
    expectBack("first call", a, 1);
    setHostTo(a);
    a.crash();
    a.id++;
    expectBack("the host has a new id", a, 130);
    expect("and its old place is gone", placesOf(session).size() == 1);
  }
  for (uint64_t late = 0; late < 20000; late += 700) {  // Its firewall lets no call in. Its own must get through.
    Computer a(A, 0xA1);
    a.calls = false;
    a.firewalled = true;
    startOver({&a});
    setHostTo(a);
    run(1000 + late);
    a.call();
    expectBack("a host that hears no call calls", a, 3);
  }
  for (const bool hangsUp : {false, true}) {  // It will not have the panel.
    Computer a(A, 0xA1);
    a.calls = false;
    a.answers = hangsUp;
    a.hangsUp = hangsUp;
    startOver({&a});
    setHostTo(a);
    leftoverId = a.id;
    run(200000);
    expect("a host that will not have it is not called all the time", a.called > 5 && a.called < 15);
  }
  {  // The setting changes while the call is out, and the old host answers after all.
    Computer a(A, 0xA1), b(B, 0xB1);
    a.calls = b.calls = a.online = b.online = false;
    startOver({&a, &b});
    setHostTo(a);
    run(5000);
    setHostTo(b);
    a.online = true;
    expectBack("the old host answers", a, 3);
    run(20000);
    b.online = true;
    expectBack("the panel calls the new one all the same", b, 25);
  }
  {  // The host's own call stopped halfway, and it does not try again.
    Computer a(A, 0xA1);
    a.calls = false;
    startOver({&a});
    a.send(0, a.command('I', 'N', 7));
    run(10);
    setHostTo(a);
    expectBack("half a call from the host, and the panel calls", a, 30);
  }
  for (const uint64_t away : {40000, 180000}) {  // Called by hand, once. The setting does the rest.
    Computer a(A, 0xA1);
    a.calls = false;
    startOver({&a});
    a.call();
    expectBack("called by hand", a, 1);
    setHostTo(a);
    panelAway(away);
    expectBack("called by hand, and the panel calls back", a, away > 125000 ? 40 : 130);
  }
  {  // Called by hand, no host setting: a second click has to be enough.
    Computer a(A, 0xA1);
    a.calls = false;
    startOver({&a});
    a.call();
    expectBack("called by hand", a, 1);
    panelAway(60000);
    a.call();
    expectBack("called by hand again", a, 1);
  }
  {  // The program on the host crashes, and calls with the id it had.
    Computer a(A, 0xA1);
    a.calls = false;
    startOver({&a});
    setHostTo(a);
    expectBack("the panel calls", a, 1);
    run(33000);
    a.crash();
    a.calls = true;
    expectBack("the host restarted, and it calls", a, 20);
    expectStays("the host restarted, and there is one session", a, 20);
  }
  for (const bool itCalled : {true, false}) for (uint64_t late = 0; late < 20000; late += 2300) {  // node-rtpmidi
    Computer a(A, 0xA1);
    a.calls = false;
    a.syncsBack = a.oldToken = true;
    a.patience = ~0u;
    startOver({&a});
    if (itCalled) { a.call(); expectBack("first call", a, 1); }
    setHostTo(a);
    expectBack("the panel calls", a, 1);
    panelAway(200000 + late);
    expectBack("a host that never lets go of a session", a, itCalled ? 11 : 45);
    expectStays("a host that never lets go of a session, one session", a, 20);
  }
  for (const uint64_t asleep : {60000, 200000}) {  // The same one slept beside another computer, and says goodbye when it is back.
    Computer a(A, 0xA1), b(B, 0xB1);
    a.calls = false;
    a.syncsBack = a.oldToken = true;
    a.patience = ~0u;
    startOver({&a, &b});
    a.call();
    expectBack("first of two", a, 1);
    expectBack("second of two", b, 1);
    setHostTo(a);
    a.sleep();
    run(asleep);
    a.wake(true);
    expectBack("the host slept beside another one", a, 11);
    run(20000);
    a.leave();
    expectBack("it has said goodbye, and the panel calls it", a, 35);
    expectStays("it has said goodbye and was called, one session", a, 20);
    expect("and the other one never noticed", once(b) && b.byes == 0);
  }
  for (const bool another : {true, false}) {  // The same one started anew before the panel called it. In the first round another one has its place.
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1);
    a.calls = b.calls = c.calls = false;
    a.syncsBack = a.oldToken = true;
    a.patience = ~0u;
    startOver({&a, &b, &c});
    a.call();
    expectBack("first of two", a, 1);
    b.call();
    expectBack("second of two", b, 1);
    a.online = false;
    a.crash();
    run(130000);
    if (another) {
      c.call();
      expectBack("a third takes the place", c, 1);
      c.leave();
    }
    setHostTo(a);
    a.online = true;
    expectBack("the panel calls the one that lost its place", a, 45);
    panelAway(200000);
    expectBack("and calls it again after an outage", a, 45);
  }
  {  // The host slept, and its next sync is far off. The panel calls it meanwhile, and the old session ends.
    Computer a(A, 0xA1);
    a.calls = false;
    a.syncEvery = 60000;
    a.patience = 150000;
    startOver({&a});
    a.call();
    expectBack("first call", a, 1);
    setHostTo(a);
    run(20000);
    a.sleep();
    run(130000);
    a.wake(true);
    a.own()->next = clockMs + 45000;
    run(200000);
    expectStays("the host synced after the panel had called it, one session", a, 20);
  }
  {  // It has two addresses. The setting names one, and it calls from the other.
    Computer named(A, 0xA1), calling(B, 0xA1);
    named.calls = false;
    startOver({&named, &calling});
    expectBack("first call", calling, 1);
    setHostTo(named);
    run(60000);
    named.links.clear();
    for (int i = 0; i < 100; i++) { run(3000); expect("a host with two addresses", once(calling) && named.links.empty()); }
  }
  for (int apart = -20; apart <= 20; apart += 2) {  // And both call in the same moment.
    Computer named(A, 0xA1), calling(B, 0xA1);
    named.calls = calling.calls = false;
    startOver({&named, &calling});
    if (apart < 0) { calling.call(); run((uint64_t)-apart); setHostTo(named); }
    else { setHostTo(named); run((uint64_t)apart); calling.call(); }
    run(3000);
    expect("a host with two addresses is on at once", hears(named) || hears(calling));
    run(70000);
    expect("a host with two addresses has one session", named.sessions() + calling.sessions() == 1);
    expectStays("a host with two addresses keeps it", named.sessions() ? named : calling, 10);
  }
  {  // node-rtpmidi syncs a session that the panel opened.
    Computer a(A, 0xA1);
    a.calls = false;
    a.syncsBack = true;
    startOver({&a});
    setHostTo(a);
    expectBack("the panel calls", a, 1);
    run(20000);
    expect("a called computer that syncs as well is answered", a.answered > 5);
    expectStays("a called computer that syncs as well", a, 200);
  }
  {  // It has opened one itself, and the panel restarts. Its syncs are not answered at first.
    Computer a(A, 0xA1);
    a.calls = false;
    a.syncsBack = true;
    startOver({&a});
    a.call();
    expectBack("first call", a, 1);
    setHostTo(a);
    restartPanel(6000);
    run(270000);
    const int before = a.answered;
    run(30000);
    expect("in the end its syncs are answered", a.answered > before && a.sessions() == 1 && once(a));
  }
}

// The computer holds the session with the panel's old id for a while. A Mac says
// goodbye for it, and that must not cost it the new one. Only if the panel opened
// both it does, until the panel calls again, 20 s after the last time. A program
// that does not look at the id would keep the old one for good if its syncs were
// answered.
static void thePanelRestarts() {
  for (const uint32_t patience : {30000, 45000, 60000}) for (int kind = 0; kind < 16; kind++) {
    Computer a(A, 0xA1), b(B, 0xB1);
    a.calls = kind & 1;
    a.saysBye = kind & 2;
    a.anyPanel = b.anyPanel = kind & 4;
    a.patience = b.patience = patience;
    startOver({&a});
    if (kind & 8) everyone.push_back(&b);
    a.call();
    expectBack("first call", a, 1);
    setHostTo(a);
    for (int i = 0; i < 2; i++) {
      run(60000 + roll() % 10000);
      restartPanel(6000);
      uint64_t from = clockMs;
      while (!hears(a)) expect("the panel restarted, and it is back", clockMs - from < 41000);
      for (from = clockMs; clockMs - from < 90000;) {
        const uint64_t last = clockMs;
        do {
          run(500);
          expect("the panel restarted, and nobody is cut off again", clockMs - last < (i == 0 || kind & 1 ? 13000 : 21000));
        } while (!hears(a));
      }
      expectStays("the panel restarted, and there is one session", a, 20);
      if (!(kind & 1)) a.call();   // by hand
    }
    expect("the panel restarted, and said goodbye to nobody", a.byes == 0);
  }
}

static void somebodySaysGoodbye() {
  {
    Computer a(A, 0xA1), b(B, 0xB1), c(C, 0xC1);
    a.calls = b.calls = c.calls = false;
    startOver({&a, &b, &c});
    a.call();
    expectBack("first call", a, 1);
    a.send(1, a.command('I', 'N', a.own()->token));   // the second half of the call twice
    run(100);
    expect("a repeated packet is not a second computer", counted() == 1);
    a.leave();
    run(10);
    a.send(1, a.sync(0));   // overtaken by the goodbye
    run(100);
    sink(0xB0, 26, 1);
    pump();
    expect("nothing goes to who said goodbye", counted() == 0 && air.empty());
    a.call();
    expectBack("called again after a goodbye", a, 1);
    a.leave();
    b.call();
    c.call();
    expectBack("the place is free after a goodbye", b, 1);
    expectBack("and so is the other one", c, 1);
  }
  for (const bool withHost : {false, true}) {  // It had two sessions, and says it for the other one.
    Computer a(A, 0xA1);
    a.calls = false;
    startOver({&a});
    a.call();
    expectBack("first call", a, 1);
    if (withHost) setHostTo(a);
    run(30000);
    a.bye();
    run(100);
    expect("a goodbye closes the place", counted() == 0);
    expectBack("a goodbye for another session", a, 12);
    expectStays("a goodbye for another session, and one is left", a, 40);
    expect("and it is the one it had", a.ownIsOn());
  }
  {  // A key was down when the computer went.
    Computer a(A, 0xA1), b(B, 0xB1);
    b.calls = false;
    startOver({&a, &b});
    expectBack("first call", a, 1);
    a.play(0x90, 61);
    run(100);
    b.call();
    run(100);
    expect("the key is down, also when another one joins", PatternflowMidi::noteHeld[1] && counted() == 2);
    b.leave();
    a.online = false;
    run(140000);
    expect("the key is let go with the computer", !PatternflowMidi::noteHeld[1]);
    a.online = true;
    expectBack("back again", a, 10);
    a.play(0x90, 61);
    run(100);
    panelAway(40000);
    expectBack("back within the two minutes", a, 8);
    expect("a new call lets go of the old key", !PatternflowMidi::noteHeld[1]);
  }
}

// The library reads 64 bytes at a time and loses its way in a longer packet.
// The panel reads those itself.
static void longPackets() {
  Computer a(A, 0xA1);
  startOver({&a});
  expectBack("first call", a, 1);
  const auto aKeyAfter = [&](const char* what) {
    run(100);
    const uint32_t notes = PatternflowMidi::rxCount;
    a.play(0x90, 60);
    run(100);
    expect(what, PatternflowMidi::rxCount == notes + 1);
  };
  for (const size_t size : {20, 100, 150, 600}) for (const int kind : {0, 1, 2}) for (int knob = 0; knob < 12; knob++) {
    Bytes p = a.midiPacket();
    if (kind < 2) {
      // A SysEx. F7 ends it, and with F4 its sender takes it back.
      p.insert(p.end(), {(uint8_t)(0x80 | size >> 8), (uint8_t)size, 0xF0});
      p.insert(p.end(), size - 2, 1);
      p.push_back(kind ? 0xF4 : 0xF7);
    } else {
      // A knob, and a system journal.
      p.insert(p.end(), {0x43, 0xB0, 20, 1, 0x40, 0, 1, (uint8_t)(size >> 8), (uint8_t)size});
      p.insert(p.end(), size - 2, 0);
    }
    a.send(1, p);
    for (int i = 0; i < 12; i++) { if (i == knob) sink(0xB0, 26, 1); step(); }
    expectBack("a long packet, and a knob in the middle of it", a, 1);
  }
  for (const size_t size : {6, 40, 100, 600}) {
    for (const bool first : {true, false}) {
      Bytes p = a.midiPacket();
      p.insert(p.end(), {(uint8_t)(0xC0 | size >> 8), (uint8_t)size, (uint8_t)(first ? 0xF0 : 0xF7)});
      p.insert(p.end(), size - 2, 1);
      p.insert(p.end(), {(uint8_t)(first ? 0xF0 : 0xF4), 0, 0, 1});   // and an empty journal
      a.send(1, p);
    }
    aKeyAfter("a key gets through after a SysEx that was taken back in its second piece");
  }
  for (const size_t first : {1, 2}) for (int clocks = 0; clocks < 70; clocks++) {  // A SysEx behind some clocks. It may begin in the last of the 64.
    Bytes p = a.midiPacket();
    const size_t size = first + 2 * clocks + 6;
    p.insert(p.end(), {(uint8_t)(0x80 | size >> 8), (uint8_t)size});
    if (first == 1) p.push_back(0xF8); else p.insert(p.end(), {0xD0, 1});
    for (int i = 0; i < clocks; i++) p.insert(p.end(), {0, 0xF8});
    p.insert(p.end(), {0, 0xF0, 1, 2, 3, 0xF7});
    a.send(1, p);
    aKeyAfter("a key gets through after a SysEx, wherever that began");
  }
  for (int n = 0; n < 2000; n++) {  // Commands of every kind, as many as a packet holds, and a program at the end.
    static const struct { uint8_t status; int data; } kinds[] = {
      {0x80, 2}, {0x90, 2}, {0xB0, 2}, {0xC0, 1}, {0x95, 2}, {0xA0, 2}, {0xD0, 1}, {0xE0, 2},
      {0xF0, 0}, {0xF7, 0}, {0xF1, 1}, {0xF2, 2}, {0xF3, 1}, {0xF6, 0}, {0xF8, 0}, {0xFE, 0}};
    Bytes list;
    std::vector<size_t> ends;   // of the commands that a panel hears
    uint8_t status = 0;
    const bool timed = roll() % 2;
    const size_t size = roll() % (n % 3 ? 90 : 1200);
    for (bool last = false; !last;) {
      last = list.size() >= size;
      const auto& kind = kinds[last ? 3 : roll() % 16];
      if (timed || !list.empty()) {
        for (int more = roll() % 4; more > 0; more--) list.push_back((uint8_t)(0x80 | roll()));
        list.push_back(roll() & 0x7F);
      }
      if (kind.status != status || roll() % 2) list.push_back(kind.status);
      for (int i = kind.data; i > 0; i--) list.push_back(roll() & 0x7F);
      if (kind.status == 0xF0 || kind.status == 0xF7) {   // a SysEx, or a piece of one, and clocks in it
        for (int i = roll() % 200; i > 0; i--) list.push_back(roll() % 20 ? roll() & 0x7F : 0xF8);
        list.push_back((uint8_t)(roll() % 3 ? 0xF7 : roll() % 2 ? 0xF0 : 0xF4));
      }
      if (kind.status < 0xF8) status = kind.status < 0xF0 ? kind.status : 0;
      if (&kind < kinds + 4) ends.push_back(14 + list.size());
    }
    Bytes p = a.midiPacket();
    if (roll() % 2) p[1] = 0x61;
    p.insert(p.end(), {(uint8_t)(0x80 | timed << 5 | list.size() >> 8), (uint8_t)list.size()});
    p.insert(p.end(), list.begin(), list.end());
    if (roll() % 3 == 0) {
      p[12] |= 0x40;   // a journal behind it, of whatever
      for (int i = roll() % 40; i > 0; i--) p.push_back((uint8_t)roll());
    }
    for (const bool whole : {true, false}) {
      if (!whole) p.resize(roll() % p.size());   // The core keeps 1460 bytes of one, and up to 1472 can come.
      const uint32_t before = PatternflowMidi::rxCount;
      a.send(1, p);
      run(40);
      const uint32_t heard = (uint32_t)std::count_if(ends.begin(), ends.end(), [&](size_t end) { return end <= p.size(); });
      expect("every command in a packet is heard, as far as it goes", PatternflowMidi::rxCount == before + heard);
      if (whole) expect("and as it was sent", PatternflowMidi::pendingPattern == list.back());
      else aKeyAfter("a key gets through after a packet that broke off");
    }
    p = a.midiPacket();
    for (int i = roll() % 40; i > 0; i--) p.push_back((uint8_t)roll());
    a.send(1, p);
    aKeyAfter("a key gets through after a packet of nonsense");
  }
  expect("what broke off is counted", PatternflowMidiTransport::parseErrors.load() > 0);
  for (const bool called : {false, true}) {  // A name longer than 64 bytes. Every Georgian letter starts
    Computer b(B, 0xB1);                     // with E1, and a MIDI packet has that for its second byte.
    b.name = "თბილისის სახელმწიფო კონსერვატორია";
    b.calls = !called;
    startOver({&b});
    if (called) setHostTo(b);
    expectBack("a long name", b, 1);
  }
  startOver({&a});
  a.crash();
  expectBack("first call once more", a, 4);
  for (int knob = 0; knob < 12; knob++) {  // More than one poll takes in.
    Bytes p = a.midiPacket();
    p.insert(p.end(), {0x81, 0x8F, 0x90, 60, 1});
    for (int i = 1; i < 100; i++) p.insert(p.end(), {0, 0x90, 60, (uint8_t)(i + 1)});
    run(100);
    const uint32_t notes = PatternflowMidi::rxCount;
    a.send(1, p);
    for (int i = 0; i < 100; i++) { if (i == knob) sink(0xB0, 26, 1); step(); }
    expect("a hundred notes in one packet, and a knob in the middle of it", PatternflowMidi::rxCount == notes + 100);
  }
}

// What no computer should send. The session goes on.
static void oddPackets() {
  Computer a(A, 0xA1), x(B, 0xB1);
  a.calls = x.calls = false;
  startOver({&a, &x});
  a.call();
  expectBack("first call", a, 1);
  x.call();
  expectBack("the other one, for a moment", x, 1);
  x.leave();
  run(100);
  const auto cut = [](Bytes p, size_t size) { p.resize(size); return p; };
  // The start of a MIDI packet of 4095 bytes. The library looked for those here too, and waited for the rest.
  const auto longer = [](Bytes p) { p.insert(p.end(), {0x80, 0x61, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0xA1, 0x8F, 0xFF}); return p; };
  Bytes call = a.command('I', 'N', 7), other = call, note = x.midiPacket();
  other[7] = 3;   // of another version
  note.insert(note.end(), {3, 0x90, 60, 100});
  const struct { Computer& from; int socket; Bytes bytes; } odd[] = {
    {a, 1, cut(a.sync(0), 20)}, {a, 1, longer(a.sync(2))}, {a, 0, longer(a.sync(2))},
    {a, 0, cut(call, 12)}, {a, 0, longer(call)}, {a, 1, longer(call)}, {a, 1, longer(other)},
    {a, 1, longer(a.command('X', 'X', 7))}, {a, 1, longer({0, 0, 0, 0})}, {a, 1, longer(x.command('B', 'Y', 7))},
    {a, 0, longer(a.midiPacket())}, {x, 1, note}, {x, 0, x.command('O', 'K', 7)}};
  for (int round = 0; round < 4; round++) for (const auto& one : odd) {
    const uint32_t notes = PatternflowMidi::rxCount;
    one.from.send(one.socket, one.bytes);
    run(100);
    expect("nothing is heard in it", PatternflowMidi::rxCount == notes);
    expectStays("a packet that nobody should send", a, 14);
  }
  a.crash();
  a.call();
  expectBack("back after the odd packets", a, 1);
}

static void theClockWraps() {
  Computer a(A, 0xA1), b(B, 0xB1);
  b.calls = false;
  startOver({&a, &b});
  expectBack("first call", a, 1);
  clockMs = 0x100000000ull - 30000;
  for (Computer* c : everyone) c->crash();
  a.nextCall = 0;
  for (int i = 0; i < 20; i++) { run(3000); expect("across the wrap", once(a) && counted() == 1); }
  a.calls = false;
  a.leave();
  setHostTo(b);
  expectBack("the panel calls after the wrap", b, 25);
}

// Three computers and the panel do as they like for ten minutes. Then it is
// quiet, and whoever wants to be on is on, once.
static void storm() {
  Computer a(A, 0xA0000001), b(B, 0xB0000001), c(C, 0xC0000001);
  c.calls = false;
  startOver({&a, &b, &c});
  for (Computer* one : everyone) {
    one->saysBye = roll() % 2;
    one->syncsBack = roll() % 4 == 0;
    one->patience = 25000 + roll() % 35000;
  }
  slowMs = roll() % 3 ? 0 : 60;
  for (const uint64_t end = clockMs + 600000; clockMs < end;) {
    Computer& who = *everyone[roll() % 3];
    switch (roll() % 13) {
      case 0: who.online = !who.online; break;
      case 1: if (!who.asleep) who.sleep(); break;
      case 2: case 3: if (who.asleep) who.wake(roll() % 2 != 0); break;
      case 4: who.asleep = false; who.crash(); who.id += 1 + roll() % 5; break;
      case 5: if (!who.asleep) who.crash(); break;
      case 6: if (who.online && !who.asleep) who.leave(); break;
      case 7: if (!who.asleep && !who.own()) who.call(); break;
      case 8: panelOnline = !panelOnline; break;
      case 9: panelOnline = true; break;
      case 10: lossPercent = roll() % 3 ? 0 : roll() % 25; break;
      case 11: if (who.ownIsOn()) break; if (roll() % 4) setHostTo(who); else setHost(""); break;
      case 12: restartPanel(roll() % 8000); break;
    }
    run(roll() % 4 ? roll() % 5000 : roll() % 90000);
  }
  panelOnline = true;
  lossPercent = 0;
  for (Computer* one : everyone) { one->online = true; if (one->asleep) one->wake(roll() % 2 != 0); }
  run(240000);
  int on = 0;
  for (Computer* one : everyone) {
    expect("after the storm, never two sessions", one->sessions() <= 1);
    if (one->sessions()) { on++; expect("after the storm, everything once", once(*one)); }
  }
  expect("after the storm, the panel counts right", counted() == on);
  expect("after the storm, two places are used", on == 2 || (a.sessions() && b.sessions()));
  for (Computer* one : everyone) expect("after the storm, a caller is on", one->sessions() || on == 2);
}

int main(int argc, char** argv) {
  loud = argc > 2;
  dice = 2463534242u + (argc > 1 ? (uint32_t)atoi(argv[1]) * 7919u : 0);
  PatternflowMidiRtp::begin();
  computersCall();
  computersShareTwoPlaces();
  thePanelCalls();   // before the next one, which waits for a call without a limit
  somebodySleeps();
  aSleeperLosesItsPlace();
  thePanelRestarts();
  somebodySaysGoodbye();
  expect("nothing was misread so far", PatternflowMidiTransport::parseErrors.load() == 0);
  longPackets();
  oddPackets();
  theClockWraps();
  constexpr int STORMS = 60;
  for (int i = 0; i < STORMS; i++) storm();
  std::printf("PASS: %d checks, slowest return %.0f s, %d ten-minute storms\n", situations, slowest, STORMS);
}
