#include <algorithm>
#include <atomic>
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <set>
#include <string>
#include <vector>
#ifdef _MSC_VER
#define __ATOMIC_ACQUIRE 0
#define __ATOMIC_RELAXED 0
#define __ATOMIC_RELEASE 0
#define __ATOMIC_ACQ_REL 0
template<class T> T __atomic_exchange_n(T* p, T v, int) { return std::atomic_ref<T>(*p).exchange(v); }
template<class T> void __atomic_store_n(T* p, T v, int) { std::atomic_ref<T>(*p).store(v); }
#endif
using String = std::string;
using std::min;
using std::max;
#define PF_WIFI_ENABLED 1
#define PF_WIFI_RETRY_INTERVAL_MS 5000
static const char* builtInSsid = "first";  // a test below makes it the placeholder
#define PF_WIFI_SSID builtInSsid
#define PF_WIFI_PASS ""
#define PF_WIFI_TX_POWER 52
#define PF_OTA_HOSTNAME "patternflow"
#define PF_OTA_PASSWORD ""
#define PF_OTA_ENABLED 1
static uint32_t testMillis = 100;
static uint32_t millis() { return testMillis; }
struct Log { template<class... A> void printf(const char*, A...) {} void println(const char*) {} } Serial;
struct Preferences {
  bool begin(const char*, bool) { return true; }
  void putInt(const char*, int) {}
  void putString(const char*, const String&) {}
  int getInt(const char*, int fallback) { return fallback; }
  String getString(const char*, const char* fallback) { return fallback; }
  void end() {}
};
enum wl_status_t { WL_IDLE_STATUS, WL_CONNECTED, WL_NO_SSID_AVAIL, WL_CONNECT_FAILED, WL_DISCONNECTED };
constexpr int WIFI_STA = 1;
constexpr int WIFI_MODE_STA = 1;
constexpr int WIFI_AP = 2;
constexpr int WIFI_AP_STA = 3;
struct IPAddress {
  uint32_t value = 1;
  operator uint32_t() const { return value; }
  String toString() const { return "192.0.2.1"; }
};
struct Radio {
  wl_status_t state = WL_DISCONNECTED;
  IPAddress ip;
  std::vector<String> attempts;
  unsigned disconnectCalls = 0;
  wl_status_t status() const { return state; }
  IPAddress localIP() const { return ip; }
  void persistent(bool) {}
  void setHostname(const char*) {}
  void setSleep(bool) {}
  void setAutoReconnect(bool) {}
  int modeValue = WIFI_STA;
  int getMode() const { return modeValue; }
  void mode(int m) { modeValue = m; }
  void begin(const char* ssid, const char*) { attempts.emplace_back(ssid); state = WL_DISCONNECTED; }
  bool setTxPower(int) { return true; }
  int getTxPower() { return PF_WIFI_TX_POWER; }
  void disconnect() { ++disconnectCalls; state = WL_DISCONNECTED; }
  void reconnect() { disconnect(); }
  void macAddress(uint8_t* mac) { memset(mac, 0, 6); mac[4] = 0x12; mac[5] = 0x34; }
} WiFi;
using esp_err_t = int;
constexpr int ESP_OK = 0, ESP_FAIL = -1, ESP_IPADDR_TYPE_V4 = 0;
static const char* esp_err_to_name(int) { return "mock failure"; }
struct mdns_ip_addr_t {
  struct { int type; struct { struct { uint32_t addr; } ip4; } u_addr; } addr;
  mdns_ip_addr_t* next;
};
static std::set<String> services;
static bool failBegin = true, failService = false, failAlias = false;
static uint32_t aliasAddress = 0;
static unsigned aliasAdds = 0;
static unsigned beginCalls = 0;
static bool mdns_service_exists(const char* type, const char* proto, const char*) {
  return services.count(String(type) + proto) != 0;
}
static int mdns_service_add(const char*, const char* type, const char* proto, int, void*, int) {
  if (failService) return ESP_FAIL;
  services.insert(String(type) + proto); return ESP_OK;
}
static void mdns_delegate_hostname_remove(const char*) { aliasAddress = 0; }
static int mdns_delegate_hostname_add(const char*, mdns_ip_addr_t* ip) {
  ++aliasAdds;
  if (failAlias) return ESP_FAIL;
  aliasAddress = ip->addr.u_addr.ip4.addr; return ESP_OK;
}
struct Names {
  bool begin(const char*) { ++beginCalls; return !failBegin; }
  void enableArduino(int, bool) { services.insert("_arduino_tcp"); }
} MDNS;
struct Netbios { bool fail = true; bool begin(const char*) { return !fail; } } NBNS;

#include "core_wifi.h"
#include "core_names.h"

// ---- While the hotspot is up ----------------------------------------------
// When the panel looks for its network and which one it looks for: core_wifi.h
// alone, with the three words core_hotspot.h keeps for it set by hand.
// wifi_return_test.cpp has both headers and a router.
struct Try { uint32_t afterMs; String ssid; };

// The tick every 100 ms for `ms`, and what was tried when. The driver answers
// "no such network" 2.5 s into every try, as the event hook would pass it on.
static std::vector<Try> triesIn(uint32_t ms) {
  using namespace PatternflowWifi;
  std::vector<Try> tries;
  const uint32_t from = testMillis;
  for (uint32_t t = 100; t <= ms; t += 100) {
    testMillis = from + t;
    const size_t before = WiFi.attempts.size();
    tick();
    if (WiFi.attempts.size() != before) {
      tries.push_back({t, WiFi.attempts.back()});
      // The slot being tried is the one a join would move to the front.
      for (int i = 0; hotspotUp && credsFromNvs && i < savedCountValue; ++i)
        assert((savedSsids[i] == activeSsid) == (i == attemptIdx));
    }
    if (!tries.empty() && t == tries.back().afterMs + 2500) lastStaReason = 201;
  }
  return tries;
}

// The panel has been on `ssid` for a day, with these networks saved.
static void linkedTo(const char* ssid, const std::vector<String>& saved) {
  using namespace PatternflowWifi;
  savedCountValue = 0;
  for (auto& name : saved) savedSsids[savedCountValue++] = name;
  attemptIdx = bootIdx = 0;
  credsFromNvs = !saved.empty();
  activeSsid = ssid;
  hotspotUp = hotspotInUse = connectedNow = false;
  hotspotClients = 0;
  WiFi.modeValue = WIFI_STA;
  WiFi.state = WL_CONNECTED; tick();
  testMillis += 86400000; tick();
}
static void raiseHotspot() { PatternflowWifi::hotspotUp = true; WiFi.modeValue = WIFI_AP_STA; }
static void loseLink() { WiFi.state = WL_DISCONNECTED; PatternflowWifi::tick(); }

// The pace and the order, with the link lost at `lostAt`.
static void paceAndOrder(uint32_t lostAt) {
  using namespace PatternflowWifi;
  testMillis = lostAt - 86400000;
  // "venue" was stored from the console for the next place, so it sits in
  // slot 0 while the panel is on "home", and a boot is set to begin with
  // "studio". The first 15 s have no hotspot, and there the walk is what it
  // always was.
  linkedTo("home", {"home", "studio"});
  addNetwork("venue", "x");
  assert(savedSsids[0] == "venue" && savedSsids[1] == "home" && setBootIndex(2));
  loseLink();
  auto tries = triesIn(15000);
  assert(tries.size() == 3 && tries[0].afterMs == 5000 && tries[1].afterMs == 10000 && tries[2].afterMs == 15000);
  assert(tries[0].ssid == "home" && tries[1].ssid == "home" && tries[2].ssid == "studio");
  // Nobody on the hotspot: every 30 s until eleven minutes after the loss, then
  // "home" every five minutes and one of the rest 30 s after it. Every other
  // try is for "home", the first one included.
  raiseHotspot(); stationOff();
  tries = triesIn(1250000);
  assert(tries.size() == 25);
  static const char* order[] = {"home", "venue", "home", "studio"};
  for (uint32_t i = 0; i < 25; ++i) {
    const uint32_t slow = i < 22 ? 0 : i - 22;
    assert(tries[i].afterMs == (i < 22 ? 30000 * (i + 1) : 930000 + 300000 * (slow / 2) + 30000 * (slow % 2)));
    assert(tries[i].ssid == order[i % 4]);
  }
  assert(!staProbing && WiFi.modeValue == WIFI_AP);
  // The last of them was for "home". Had it answered, "home" goes to the front.
  WiFi.state = WL_CONNECTED; tick();
  assert(savedSsids[0] == "home" && savedSsids[1] == "venue" && savedSsids[2] == "studio");

  // Lost with the hotspot up and somebody using it: one try, 5 s after the
  // loss, and no other for as long as they do.
  hotspotClients = 1; hotspotInUse = true;
  loseLink();
  tries = triesIn(9 * 60000);
  assert(tries.size() == 1 && tries[0].afterMs == 5000 && tries[0].ssid == "home");
  // The phone goes into a pocket. Both turns are overdue, so one goes now and
  // the other 30 s later. From then on it is the slow pace, in the first eleven
  // minutes after the loss as well.
  hotspotInUse = false;
  tries = triesIn(11 * 60000);
  static const Try pocketed[] = {
    {100, "venue"}, {30100, "home"}, {60100, "studio"}, {330100, "home"}, {360100, "venue"}, {630100, "home"}};
  assert(tries.size() == 6);
  for (int i = 0; i < 6; ++i) assert(tries[i].afterMs == pocketed[i].afterMs && tries[i].ssid == pocketed[i].ssid);

  // The network it was on has been forgotten since: the slot a boot starts
  // with stands in for it.
  linkedTo("home", {"home", "studio", "cafe"});
  assert(setBootIndex(2) && removeNetwork("home") && bootIdx == 1);
  raiseHotspot();
  loseLink();
  tries = triesIn(70000);
  assert(tries.size() == 3 && tries[0].ssid == "cafe" && tries[1].ssid == "studio" && tries[2].ssid == "cafe");

  // One network saved and a phone in a pocket: one try every five minutes.
  linkedTo("home", {"home"});
  raiseHotspot();
  hotspotClients = 1;
  loseLink();
  tries = triesIn(16 * 60000);
  assert(tries.size() == 4);
  for (uint32_t i = 0; i < 4; ++i) assert(tries[i].afterMs == 5000 + 300000 * i && tries[i].ssid == "home");
}

// How a try ends.
static void probeEnds() {
  using namespace PatternflowWifi;
  linkedTo("home", {"home", "studio"});
  raiseHotspot();
  loseLink();
  // The loss had a reason of its own, no beacons. It must not pass for the
  // answer to the try that follows.
  lastStaReason = 200;
  testMillis += 5000; tick();
  assert(staProbing && lastStaReason == 0 && WiFi.attempts.back() == "home");
  testMillis += 2000; tick(); assert(staProbing);
  // The driver's no ends it, and the radio is the hotspot's again.
  lastStaReason = 201; tick(); assert(!staProbing && WiFi.modeValue == WIFI_AP);
  // With no answer it has its 8 s.
  testMillis += 28000; tick(); assert(staProbing && WiFi.attempts.back() == "studio");
  testMillis += STA_PROBE_MS - 1; tick(); assert(staProbing);
  ++testMillis; tick(); assert(!staProbing && WiFi.modeValue == WIFI_AP);
  // The console's reconnect starts from a clean answer as well.
  lastStaReason = 201; requestReconnect();
  testMillis += 500; tick(); assert(staProbing && lastStaReason == 0);
  testMillis += 100; tick(); assert(staProbing);
  lastStaReason = 201; tick(); assert(!staProbing);

  // A network somebody asked for keeps its whole window, whatever the driver
  // says. The panel left "home" for it 24 s ago and not a day ago, so "home" is
  // looked for 30 s after that, and the tries stay 30 s apart.
  linkedTo("home", {"home"});
  raiseHotspot();
  applyCredentials("studio", "typo");
  testMillis += 2500; lastStaReason = 15; tick(); assert(staProbing && joinState == JOIN_TRYING);
  testMillis += 3 * STA_PROBE_MS - 2501; tick(); assert(staProbing && joinState == JOIN_TRYING);
  ++testMillis; tick(); assert(!staProbing && joinState == JOIN_FAILED && joinWhy == WHY_PASSWORD);
  const auto tries = triesIn(66000);
  assert(tries.size() == 3 && tries[0].afterMs == 6000 && tries[0].ssid == "home");
}

static void credentialsInNoSlot() {
  using namespace PatternflowWifi;
  // Compiled in, with one network stored beside them from the console: the
  // built-in one is still the one to look for.
  linkedTo("first", {});
  addNetwork("venue", "x");
  raiseHotspot();
  loseLink();
  auto tries = triesIn(100000);
  assert(tries.size() == 4);
  for (auto& one : tries) assert(one.ssid == "first");
  // With two of them stored, the try right after a loss is still for it.
  linkedTo("first", {});
  addNetwork("venue", "x");
  addNetwork("cafe", "x");
  raiseHotspot();
  loseLink();
  tries = triesIn(40000);
  assert(tries.size() == 2 && tries[0].ssid == "first" && tries[1].ssid != "first");
  // A fresh board has the placeholder and nothing saved. Its hotspot does not
  // leave the air once, with a phone on it or without. Nor does the hotspot of
  // a panel whose only network has been forgotten.
  builtInSsid = "YOUR_WIFI_SSID";
  linkedTo("home", {"home"});
  raiseHotspot();
  assert(hasCredentials() && removeNetwork("home"));
  loseLink();
  for (bool lost : {true, false}) {
    retryCurrentNetwork = lost;
    stationOff();
    assert(!hasCredentials());
    for (hotspotClients = 0; hotspotClients < 2; ++hotspotClients) assert(triesIn(3600000).empty());
    assert(WiFi.modeValue == WIFI_AP);
  }
  builtInSsid = "first";
}

int main() {
  using namespace PatternflowWifi;
  begin(); assert(WiFi.attempts.back() == "first");
  savedCountValue = 2; savedSsids[0] = "first"; savedSsids[1] = "second";
  WiFi.state = WL_CONNECTED; tick(); assert(consumeJustConnected()); assert(!consumeJustConnected());
  // A brief drop gives IDF its full grace window and then retries the same
  // working SSID once. Only a continued outage advances to another SSID.
  testMillis = 20000; WiFi.state = WL_DISCONNECTED; tick();
  assert(disconnects == 1); assert(WiFi.attempts.size() == 1);
  testMillis += 4999; tick(); assert(WiFi.attempts.size() == 1);
  ++testMillis; tick(); assert(WiFi.attempts.back() == "first");
  testMillis += 5000; tick(); assert(WiFi.attempts.back() == "second");
  testMillis += 200; WiFi.state = WL_CONNECTED; tick();
  assert(consumeJustConnected()); assert(lastReconnectMs == 10200);
  assert(savedSsids[0] == "second" && savedSsids[1] == "first");
  assert(activeSsid == "second");
  WiFi.ip.value = 2; tick(); assert(consumeJustConnected());
  tick(); assert(!consumeJustConnected());
  // HTTP-requested reconnect waits for the reply, also across millis wrap.
  testMillis = 0xffffff00; requestReconnect();
  unsigned calls = WiFi.disconnectCalls;
  testMillis += 499; tick(); assert(WiFi.disconnectCalls == calls);
  ++testMillis; tick(); assert(WiFi.disconnectCalls == calls + 1);
  testMillis += 100; WiFi.state = WL_CONNECTED; tick(); assert(lastReconnectMs == 100);

  // A network sent from a console is reported back: joined and where, or
  // why not. Nothing above opened one - a join at boot reports nothing.
  assert(joinState == JOIN_NONE);
  testMillis = 1000000;
  applyCredentials("studio", "right");
  assert(joinState == JOIN_TRYING && joinSsid == "studio");
  const uint32_t seq = joinSeq;
  testMillis += 3000; WiFi.state = WL_CONNECTED; tick();
  assert(joinState == JOIN_OK && joinIp == "192.0.2.1" && joinSeq == seq + 1);
  // A wrong password on the hotspot: the probe window closes with the
  // driver's handshake timeout on record.
  hotspotUp = true;
  applyCredentials("studio", "wrong");
  lastStaReason = 15; WiFi.state = WL_DISCONNECTED;
  testMillis += 1000; tick(); assert(joinState == JOIN_TRYING);
  testMillis += 3 * STA_PROBE_MS; tick();
  assert(joinState == JOIN_FAILED && joinWhy == WHY_PASSWORD && joinReason == 15);
  assert(joinSeq == seq + 2);
  // A name that is not there, no reason heard: the status says which.
  applyCredentials("nowhere", "x"); WiFi.state = WL_NO_SSID_AVAIL;
  testMillis += 3 * STA_PROBE_MS + 1; tick();
  assert(joinState == JOIN_FAILED && joinWhy == WHY_NOT_FOUND);
  // Without the hotspot a join that gets nowhere is given up on.
  hotspotUp = false;
  applyCredentials("far", "x"); WiFi.state = WL_DISCONNECTED;
  testMillis += JOIN_GIVE_UP_MS - 1; tick(); assert(joinState == JOIN_TRYING);
  testMillis += 1; tick(); assert(joinState == JOIN_FAILED && joinWhy == WHY_NO_ANSWER);
  assert(whyFromReason(201, false, false) == WHY_NOT_FOUND);
  assert(whyFromReason(204, false, false) == WHY_PASSWORD);
  assert(whyFromReason(203, false, false) == WHY_REFUSED);
  assert(whyFromReason(0, false, true) == WHY_PASSWORD);
  assert(whyFromReason(200, false, false) == WHY_NO_ANSWER);
  WiFi.state = WL_CONNECTED; tick();  // the name tests below start from a live link
  assert(joinState == JOIN_FAILED);   // a later link does not rewrite a settled join

  namespace N = PatternflowNames;
  N::begin(); assert(!N::mdnsUp); N::tick(); assert(!N::ready);
  unsigned tries = beginCalls;
  testMillis += 4999; N::tick(); assert(beginCalls == tries);
  failBegin = false; failService = true;
  ++testMillis; N::tick(); assert(N::mdnsUp && !N::ready);
  // Partial failure does not destroy another owner's registered record.
  services.insert("_feature_udp"); failService = false;
  testMillis += 5000; N::tick(); assert(!N::ready); // NBNS failure
  unsigned aliases = aliasAdds;
  testMillis += 5000; N::tick(); assert(!N::ready);
  assert(aliasAdds == aliases && aliasAddress == 2);
  WiFi.ip.value = 3;
  NBNS.fail = false; failAlias = true;
  testMillis += 5000; N::tick(); assert(!N::ready);
  failAlias = false; testMillis += 5000; N::tick(); assert(N::ready);
  assert(services.count("_feature_udp")); assert(services.count("_http_tcp"));
  assert(services.count("_arduino_tcp")); assert(aliasAddress == 3);
  tries = beginCalls;
  WiFi.state = WL_DISCONNECTED; N::tick(); assert(!N::ready);
  WiFi.ip.value = 4; WiFi.state = WL_CONNECTED; N::announce(); N::tick();
  assert(N::ready && aliasAddress == 4); assert(beginCalls == tries);
  unsigned announces = N::announcements;
  N::announce(); N::tick(); assert(N::announcements == announces);
  assert(services.count("_feature_udp"));

  paceAndOrder(1000000000);
  paceAndOrder(0u - 5 * 60000);   // millis() wraps while the tries are 30 s apart
  paceAndOrder(0u - 12 * 60000);  // and while they are five minutes apart
  probeEnds();
  credentialsInNoSlot();
  puts("network: retry grace, SSID rotation, DHCP edge, timer wrap, join outcome, hotspot pace and order, mDNS partial failure and recovery passed");
}
