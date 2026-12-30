// How long after its router is the panel back, and what does looking for the
// router cost the people on the hotspot?
//
// core_wifi.h, core_hotspot.h and core_http.h as the panel compiles them, on a
// clock of their own, between a radio, a router that goes off and a phone. The
// headers keep their state in globals, so one run of this program is one
// power-on: without arguments it lists its runs, and check_wifi_return.py
// starts each of them.
//
// The radio's times are assumptions and not measurements: 6 s without beacons
// before the driver calls the link lost, 2.5 s for any try, whether it joins or
// finds nothing. The channel scan's 5.7 s are from the bench (core_hotspot.h),
// and what the Arduino core does with a lost link is from its WiFiGeneric.cpp.
#include <algorithm>
#include <atomic>
#include <cassert>
#include <cerrno>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <functional>
#include <map>
#include <memory>
#include <string>
#include <type_traits>
#include <vector>
#ifdef _MSC_VER
#define __ATOMIC_RELAXED 0
#define __ATOMIC_ACQUIRE 0
#define __ATOMIC_RELEASE 0
#define __ATOMIC_ACQ_REL 0
template<class T> T __atomic_load_n(T* p, int) { return std::atomic_ref<T>(*p).load(); }
template<class T, class V> void __atomic_store_n(T* p, V v, int) { std::atomic_ref<T>(*p).store(static_cast<T>(v)); }
template<class T, class V> T __atomic_exchange_n(T* p, V v, int) { return std::atomic_ref<T>(*p).exchange(static_cast<T>(v)); }
template<class T, class V> T __atomic_fetch_add(T* p, V v, int) { return std::atomic_ref<T>(*p).fetch_add(static_cast<T>(v)); }
template<class T, class V> T __atomic_fetch_sub(T* p, V v, int) { return std::atomic_ref<T>(*p).fetch_sub(static_cast<T>(v)); }
template<class T, class V> T __atomic_add_fetch(T* p, V v, int m) { return static_cast<T>(__atomic_fetch_add(p, v, m) + v); }
#endif
using std::min;
using std::max;

// ---- The clock, and what passes with it ------------------------------------

constexpr uint32_t STEP_MS = 25;  // pf-net's Wi-Fi tick (core_net_maintenance.h)
constexpr uint32_t LOST_AFTER_MS = 6000, TRY_MS = 2500, SCAN_MS = 5700;
constexpr uint32_t ADDRESS_KEPT_MS = 120000;  // CONFIG_ESP_NETIF_IP_LOST_TIMER_INTERVAL
constexpr uint32_t MINUTE = 60000, HOUR = 60 * MINUTE;

static const char* builtInSsid = "YOUR_WIFI_SSID";  // the placeholder, as shipped
#define PF_WIFI_SSID builtInSsid

static uint64_t clockMs = 0;  // since power-on; millis() is its low 32 bits
static uint32_t millis() { return static_cast<uint32_t>(clockMs); }
static void pass(uint32_t ms);
static void delay(uint32_t ms) { pass(ms); }

// ---- Arduino, as far as these headers go -----------------------------------

struct String : std::string {
  using std::string::string;
  String() = default;
  String(const std::string& s) : std::string(s) {}
  using std::string::operator+=;
  template<class N, class = std::enable_if_t<std::is_integral_v<N> && !std::is_same_v<N, char>>>
  String& operator+=(N n) { append(std::to_string(n)); return *this; }
};
struct Log { template<class... A> void printf(const char*, A...) {} void println(const char*) {} } Serial;
struct Chip { unsigned getFreeHeap() { return 0; } } ESP;
struct InputFrame {
  uint32_t now;
  long knobs[4];
  int knobDeltas[4];
  bool btnPressed[4], btnHeld[4], knobAudioActive[4], paramAbsoluteActive[4];
  float knobAudioValue[4];
  uint16_t paramAbsolute[4];
};
using TaskHandle_t = const void*;
static TaskHandle_t xTaskGetCurrentTaskHandle() { return &clockMs; }
namespace PFLoopSync { inline bool onLoopTask() { return false; } }
static size_t copyString(char* to, const char* from, size_t size) {
  snprintf(to, size, "%s", from);
  return strlen(from);
}
#define strlcpy copyString  // glibc has had one since 2.38, a Windows runtime has none
#define memcpy_P memcpy
#define strlen_P strlen
constexpr int MSG_DONTWAIT = 64;
static int send(int, const void*, size_t n, int) { return static_cast<int>(n); }
static int esp_ota_get_app_elf_sha256(char* to, size_t) { to[0] = '\0'; return 0; }
static const uint8_t PF_CONSOLE_JS_GZ[1] = {0};
constexpr size_t PF_CONSOLE_JS_GZ_LEN = 1;

struct Preferences {
  static inline std::map<std::string, std::string> kept;
  std::string space;
  bool begin(const char* name, bool) { space = std::string(name) + '/'; return true; }
  void end() {}
  void putInt(const char* key, int v) { kept[space + key] = std::to_string(v); }
  void putUChar(const char* key, uint8_t v) { putInt(key, v); }
  void putBool(const char* key, bool v) { putInt(key, v); }
  void putString(const char* key, const String& v) { kept[space + key] = v; }
  String getString(const char* key, const char* otherwise) const {
    const auto at = kept.find(space + key);
    return at == kept.end() ? String(otherwise) : String(at->second);
  }
  int getInt(const char* key, int otherwise) const {
    const auto at = kept.find(space + key);
    return at == kept.end() ? otherwise : std::atoi(at->second.c_str());
  }
  uint8_t getUChar(const char* key, uint8_t otherwise) const { return static_cast<uint8_t>(getInt(key, otherwise)); }
  bool getBool(const char* key, bool otherwise) const { return getInt(key, otherwise) != 0; }
};

// ---- The radio, and the networks around it ---------------------------------

struct Network {
  std::string ssid, pass;
  uint64_t offFrom = ~0ull, offUntil = 0;
  bool on(uint64_t at) const { return at < offFrom || at >= offUntil; }
};
static std::vector<Network> air;

enum wl_status_t {
  WL_IDLE_STATUS, WL_NO_SSID_AVAIL, WL_CONNECTED = 3, WL_CONNECT_FAILED, WL_CONNECTION_LOST, WL_DISCONNECTED,
  WL_NO_SHIELD = 255
};
constexpr int WIFI_STA = 1, WIFI_MODE_STA = 1, WIFI_AP = 2, WIFI_AP_STA = 3;
constexpr int WIFI_POWER_19_5dBm = 78, WIFI_IF_AP = 1, WIFI_BW_HT20 = 1;
constexpr uint8_t WIFI_REASON_AUTH_EXPIRE = 2, WIFI_REASON_ASSOC_LEAVE = 8, WIFI_REASON_ASSOC_FAIL = 203;
static void esp_wifi_set_bandwidth(int, int) {}
static void esp_wifi_set_event_mask(int) {}
struct IPAddress {
  uint32_t v = 0x0104A8C0;
  operator uint32_t() const { return v; }
  uint8_t operator[](int i) const { return static_cast<uint8_t>(v >> (8 * i)); }
  String toString() const { return "192.168.4.1"; }
};
enum WiFiEvent_t {
  ARDUINO_EVENT_WIFI_AP_PROBEREQRECVED, ARDUINO_EVENT_WIFI_AP_STACONNECTED, ARDUINO_EVENT_WIFI_AP_STADISCONNECTED,
  ARDUINO_EVENT_WIFI_AP_STAIPASSIGNED, ARDUINO_EVENT_WIFI_STA_DISCONNECTED
};
struct WiFiEventInfo_t {
  struct { uint8_t mac[6]; int aid; } wifi_ap_staconnected, wifi_ap_stadisconnected;
  struct { uint8_t reason; } wifi_sta_disconnected;
};

struct Try { uint64_t at; std::string ssid; };

// WiFi of the Arduino core 2.0.17: what a call does to the status, and what the
// core does by itself after a lost link or a failed try.
struct Radio {
  wl_status_t state = WL_NO_SHIELD;
  int bits = 0;
  bool hotspot = false, autoReconnect = true, firstFailure = true;
  bool trying = false, linked = false;  // the truth, which `state` is not always
  uint64_t since = 0, heardAt = 0, linkedAt = 0, lostAt = 0;
  uint32_t tryMs = TRY_MS;
  int refusals = 0;          // so many tries the router turns down
  uint8_t refusedWith = 0;
  std::string ssid, pass;    // of the last begin()
  std::vector<Try> tries;    // the firmware's own; the core's come on top
  void (*handler)(WiFiEvent_t, WiFiEventInfo_t) = nullptr;

  const Network* tuned() const {
    for (auto& n : air) if (n.ssid == ssid) return &n;
    return nullptr;
  }
  void connect() { trying = true; since = clockMs; }
  // A STA_DISCONNECTED in the core's order: the status, its own reconnect, and
  // then whoever asked to hear of it. It tries once more after the first
  // failure of a boot, and after any other only with auto-reconnect on.
  // AUTH_EXPIRE leaves the status as it was, and that try is one it makes only
  // when the status does not say connected.
  void drop(uint8_t reason) {
    trying = linked = false;
    lostAt = clockMs;
    if (reason != WIFI_REASON_AUTH_EXPIRE)
      state = reason == 201 ? WL_NO_SSID_AVAIL : reason == 200 ? WL_CONNECTION_LOST : WL_DISCONNECTED;
    if (reason != WIFI_REASON_ASSOC_LEAVE && (firstFailure || autoReconnect)) {
      firstFailure = false;
      if (state != WL_CONNECTED) connect();
    }
    WiFiEventInfo_t info{};
    info.wifi_sta_disconnected.reason = reason;
    if (handler) handler(ARDUINO_EVENT_WIFI_STA_DISCONNECTED, info);
  }
  void step() {
    const Network* net = tuned();
    if (linked) {
      if (net && net->on(clockMs)) heardAt = clockMs;
      else if (clockMs - heardAt >= LOST_AFTER_MS) drop(200);
    } else if (trying && clockMs - since >= tryMs) {
      if (!net || !net->on(since) || !net->on(clockMs)) drop(201);
      else if (net->pass != pass) drop(15);
      else if (refusals) { --refusals; drop(refusedWith); }
      else { trying = false; linked = true; state = WL_CONNECTED; heardAt = linkedAt = clockMs; }
    } else if (state == WL_CONNECTED && clockMs - lostAt >= ADDRESS_KEPT_MS) {
      state = WL_IDLE_STATUS;
    }
  }

  wl_status_t status() const { return state; }
  void _setStatus(wl_status_t s) { state = s; }
  int getMode() const { return bits; }
  void mode(int m) {
    if (!(m & WIFI_STA)) { trying = linked = false; state = WL_NO_SHIELD; }
    else if (!(bits & WIFI_STA)) state = WL_DISCONNECTED;
    bits = m;
  }
  void begin(const char* s, const char* p) {
    ssid = s;
    pass = p;
    mode(bits | WIFI_STA);
    tries.push_back({clockMs, ssid});
    connect();
  }
  void disconnect() { if ((bits & WIFI_STA) && (trying || linked)) drop(WIFI_REASON_ASSOC_LEAVE); }
  void reconnect() {
    if (!(bits & WIFI_STA)) return;
    disconnect();
    tries.push_back({clockMs, ssid});
    connect();
  }
  void setAutoReconnect(bool on) { autoReconnect = on; }
  int scanNetworks(bool, bool, bool, int) { ::pass(SCAN_MS); return 0; }
  bool softAP(const char*, const char*, int, int, int) { bits |= WIFI_AP; hotspot = true; return true; }
  void softAPdisconnect(bool) { bits &= ~WIFI_AP; hotspot = false; }
  int softAPgetStationNum() const;
  void onEvent(void (*fn)(WiFiEvent_t, WiFiEventInfo_t)) { handler = fn; }

  void persistent(bool) {}
  void setHostname(const char*) {}
  void setSleep(bool) {}
  bool setTxPower(int) { return true; }
  int getTxPower() const { return WIFI_POWER_19_5dBm; }
  void macAddress(uint8_t* mac) const { memset(mac, 0, 6); }
  IPAddress localIP() const { return {}; }
  IPAddress softAPIP() const { return {}; }
  int channel() const { return 6; }
  int channel(int) const { return 6; }
  String SSID(int) const { return ""; }
  int RSSI(int) const { return -60; }
  void scanDelete() {}
} WiFi;
struct WiFiUDP {
  bool begin(int) { return true; }
  void stop() {}
  int parsePacket() { return 0; }
  int read(uint8_t*, size_t) { return 0; }
  IPAddress remoteIP() { return {}; }
  uint16_t remotePort() { return 0; }
  bool beginPacket(IPAddress, uint16_t) { return true; }
  size_t write(const uint8_t*, size_t n) { return n; }
  bool endPacket() { return true; }
};

// ---- The console's server --------------------------------------------------

enum HTTPMethod { HTTP_GET, HTTP_POST, HTTP_ANY };
struct WebServer;
struct RequestHandler {
  virtual ~RequestHandler() = default;
  virtual bool canHandle(HTTPMethod, String) { return false; }
  virtual bool handle(WebServer&, HTTPMethod, String) { return false; }
};
struct WiFiClient {
  bool connected() const { return true; }
  int fd() const { return 1; }
  void stop() {}
};
struct Request { const char* host; HTTPMethod method; const char* uri; };

// In the vendored server's order (src/webserver/Parsing.cpp): one request per
// handleClient(), the handlers asked in the order they came and before the
// headers are read, and the Host kept until another request brings one.
struct WebServer {
  using Fn = std::function<void()>;
  struct Route : RequestHandler {
    std::string uri; HTTPMethod method; Fn fn;
    Route(const char* u, HTTPMethod m, Fn f) : uri(u), method(m), fn(f) {}
    bool canHandle(HTTPMethod m, String u) override { return u == uri && (method == HTTP_ANY || m == method); }
    bool handle(WebServer&, HTTPMethod, String) override { fn(); return true; }
  };
  std::vector<std::unique_ptr<RequestHandler>> handlers;
  Fn missing;
  std::deque<Request> waiting;
  Request now{"", HTTP_GET, ""};
  int answered = 0;

  explicit WebServer(int) {}
  virtual ~WebServer() = default;
  virtual void handleClient() {
    if (waiting.empty()) return;
    const Request next = waiting.front();
    waiting.pop_front();
    RequestHandler* route = nullptr;
    for (auto& h : handlers) if (!route && h->canHandle(next.method, next.uri)) route = h.get();
    now = next;
    if (route) route->handle(*this, now.method, now.uri);
    else missing();
  }
  void begin() {}
  void addHandler(RequestHandler* h) { handlers.emplace_back(h); }
  void on(const char* uri, HTTPMethod m, Fn fn) { addHandler(new Route(uri, m, fn)); }
  void on(const char* uri, Fn fn) { on(uri, HTTP_ANY, fn); }
  void onNotFound(Fn fn) { missing = fn; }
  void collectHeaders(const char**, size_t) {}
  WiFiClient client() { return {}; }
  String hostHeader() { return now.host; }
  String uri() { return now.uri; }
  HTTPMethod method() { return now.method; }
  int args() { return 0; }
  String argName(int) { return ""; }
  String arg(int) { return ""; }
  String arg(const char*) { return ""; }
  bool hasArg(const char*) { return false; }
  String header(const char*) { return ""; }
  void sendHeader(const char*, const String&) {}
  void setContentLength(size_t) {}
  void send(int code, const char* = "", const String& = "") { answered = code; }
};

#include "src/core_bus.h"
#include "src/core_wifi.h"
#include "src/core_hotspot.h"

// ---- A phone that knows the hotspot ----------------------------------------

// It joins 20 s after the hotspot comes up and stays until it goes down. In a
// pocket it is not silent, and the hotspot's DNS sends all of it to the panel:
// its system looks for the internet, an app wants a page of its own site, and a
// laptop would ask for a proxy at `wpad`, a name as short as the panel's own.
// In use it has the console's home page open.
struct Phone {
  bool around = false, joined = false, console = false;
  uint64_t upSince = 0, usedAt = 0;
  void ask(const char* host, HTTPMethod method, const char* uri) {
    PatternflowHttp::server().waiting.push_back({host, method, uri});
  }
  void step() {
    if (!around || !WiFi.hotspot) { joined = false; upSince = clockMs; return; }
    if (clockMs - upSince >= 20000) joined = true;
    if (!joined) return;
    if (clockMs % 30000 == 0) ask("connectivitycheck.gstatic.com", HTTP_GET, "/generate_204");
    if (clockMs % 45000 == 0) ask("www.example.com", HTTP_GET, "/");
    if (clockMs % 70000 == 0) ask("wpad", HTTP_GET, "/wpad.dat");
    if (console && clockMs % 10000 == 0) { ask("192.168.4.1", HTTP_GET, "/"); usedAt = clockMs; }
  }
} phone;
// Another one at the edge of the hotspot's range, there for 50 s of every
// minute.
static bool restless = false;
int Radio::softAPgetStationNum() const {
  return (phone.joined ? 1 : 0) + (restless && hotspot && clockMs % MINUTE < 50000 ? 1 : 0);
}

// Time with the hotspot up, the part of it with a try in flight, when the
// hotspot is off the air, and the part with the station interface there and no
// link on it, when the hotspot is slow.
static uint64_t upMs = 0, offAirMs = 0, slowMs = 0;

static void pass(uint32_t ms) {
  assert(ms % STEP_MS == 0);
  for (; ms; ms -= STEP_MS) {
    clockMs += STEP_MS;
    if (WiFi.hotspot) {
      upMs += STEP_MS;
      if (WiFi.trying) offAirMs += STEP_MS;
      if ((WiFi.bits & WIFI_STA) && !WiFi.linked) slowMs += STEP_MS;
    }
    WiFi.step();
    phone.step();
  }
}

// ---- The panel -------------------------------------------------------------

static void answer() { PatternflowHttp::server().send(200, "text/plain", "ok"); }
static uint32_t updateMs = 5 * MINUTE;

// loop() on the first link (patternflow.ino). "/" comes before begin(), as in
// core_home_http.h.
static void startServices() {
  static bool started = false;
  if (started) return;
  started = true;
  WebServer& server = PatternflowHttp::server();
  server.on("/", answer);
  PatternflowHttp::begin();
  PatternflowHotspot::registerRoutes();
  // A firmware image over a bad link, all of it in one request. The server's
  // waits keep the Wi-Fi ticking meanwhile.
  server.on("/update", HTTP_POST, [] {
    for (const uint64_t end = clockMs + updateMs; clockMs < end; delay(STEP_MS)) PFNetMaintenance::poll();
    answer();
  });
}

static void turn() {
  PFNetMaintenance::poll();
  PatternflowHttp::handle();
  if (PatternflowWifi::consumeJustConnected()) startServices();
  pass(STEP_MS);
}
static void live(uint32_t ms) { for (const uint64_t end = clockMs + ms; clockMs < end;) turn(); }
// Three hours without it are never.
template<class Fn> static void until(Fn there) { for (const uint64_t end = clockMs + 3 * HOUR; !there() && clockMs < end;) turn(); }

static const char* names[] = {"home", "studio", "cafe", "venue", "parents"};

static void powerOn(int saved, PatternflowHotspot::Mode mode = PatternflowHotspot::AUTO) {
  Preferences nvs;
  nvs.begin("pf_wifi", false);
  if (saved) nvs.putInt("count", saved);
  for (int i = 0; i < saved; ++i) {
    nvs.putString(("ssid" + std::to_string(i)).c_str(), String(names[i]));
    nvs.putString(("pass" + std::to_string(i)).c_str(), "right");
  }
  nvs.begin("pf_hotspot", false);
  nvs.putUChar("mode", static_cast<uint8_t>(mode));
  PatternflowWifi::begin();
  PatternflowHotspot::begin();
  PFNetMaintenance::attach([] {
    PatternflowWifi::tick();
    PatternflowHotspot::tick();
  });
}
static bool linked() { return WiFi.linked; }

// Seconds from `from` until the panel has a link.
static double linkedAfter(uint64_t from) {
  until(linked);
  return (static_cast<double>(clockMs) - static_cast<double>(from)) / 1000;
}
// Home's router goes off for this long. How long after it is the panel back?
static double backAfter(uint32_t offMs) {
  air[0].offFrom = clockMs;
  air[0].offUntil = clockMs + offMs;
  live(offMs);
  assert(!linked());
  return linkedAfter(air[0].offUntil);
}
// The same for a router that comes back at the worst moment, when a try for it
// from the hotspot has just begun and misses it.
static double backAtWorst() {
  air[0].offFrom = clockMs;
  air[0].offUntil = ~0ull;
  until([] { return WiFi.hotspot && WiFi.trying && WiFi.ssid == air[0].ssid; });
  air[0].offUntil = clockMs + STEP_MS;
  return linkedAfter(air[0].offUntil);
}
static void promise(double seconds, double limit, const char* what) {
  printf("%.1f ", seconds);
  if (seconds <= limit) return;
  printf("s: %s, and the promise is %.1f s\n", what, limit);
  fflush(stdout);
  std::exit(1);
}

// ---- The runs --------------------------------------------------------------

// What the two paces can hold whenever the router comes back. The try that
// missed it has to be followed by the next one for the same network. In the
// first eleven minutes that is every other one once two networks are saved.
static double soonAtMost(int saved) { return (PF_HOTSPOT_STA_SOON_MS * (saved > 1 ? 2.0 : 1.0) + TRY_MS) / 1000; }
constexpr double SLOW_AT_MOST = (PF_HOTSPOT_STA_RETRY_MS + TRY_MS) / 1000.0;

// A router that goes off, with nobody on the hotspot.
static void router(int saved) {
  powerOn(saved);
  live(HOUR);
  assert(linked() && !WiFi.hotspot);
  printf("%d saved, router off 20 s, 1, 5 and 10 min: back after ", saved);
  double afterFive = 0;
  for (uint32_t offMs : {20000u, MINUTE, 5 * MINUTE, 10 * MINUTE}) {
    const double seconds = backAfter(offMs);
    promise(seconds, 60, "a router that was off");
    if (offMs == 5 * MINUTE) afterFive = seconds;
    live(HOUR);
    assert(linked() && !WiFi.hotspot);
  }
  printf("s, at worst ");
  promise(backAtWorst(), soonAtMost(saved), "a router back at the worst moment");
  printf("s, off for a night ");
  promise(backAfter(8 * HOUR), SLOW_AT_MOST, "a router that was off for a night");
  printf("s");
  // millis() wraps two minutes into the five, and nothing is different.
  clockMs = ((1ull << 32) - 3 * MINUTE) / STEP_MS * STEP_MS;
  live(MINUTE);
  assert(linked() && backAfter(5 * MINUTE) == afterFive && clockMs > 1ull << 32);
}

// A power cut: the panel starts at once, the router takes a minute.
static void powerCut(int saved) {
  air[0].offFrom = 0;
  air[0].offUntil = MINUTE;
  powerOn(saved);
  live(MINUTE);
  // No link since power-on, so the hotspot's first try, the last one so far, is
  // for the slot a boot starts with.
  assert(WiFi.hotspot && WiFi.tries.back().at > 15000 && WiFi.tries.back().ssid == names[0]);
  printf("%d saved, power cut: ", saved);
  promise(linkedAfter(MINUTE), 60, "a router that starts a minute after the panel");
  printf("s");
}

// Carried to another place and powered on there. Its network is the last of
// three.
static void carried(int mode) {
  air[0].ssid = names[2];
  powerOn(3, static_cast<PatternflowHotspot::Mode>(mode));
  printf("%s, powered on at the last of 3: ", PatternflowHotspot::modeName(PatternflowHotspot::mode));
  promise(linkedAfter(0), 120, "another saved place");
  printf("s");
}

// Carried there without being switched off, for half an hour. The network it
// left does not hold up the others for longer than their own turns do.
static void moved(int saved) {
  powerOn(saved);
  live(HOUR);
  air[0].offFrom = clockMs;
  air[0].offUntil = ~0ull;
  air.push_back({names[saved - 1], "right"});
  air[1].offFrom = 0;
  air[1].offUntil = ~0ull;
  live(30 * MINUTE);
  until([] { return WiFi.trying && WiFi.ssid == air[1].ssid; });
  air[1].offUntil = clockMs + STEP_MS;
  printf("switched on and carried to the last of %d: at worst ", saved);
  promise(linkedAfter(air[1].offUntil), ((saved - 1.0) * PF_HOTSPOT_STA_RETRY_MS + TRY_MS) / 1000,
          "another saved place after half an hour");
  printf("s");
}

// A phone that joins the hotspot by itself and stays in a pocket.
static void pocket(int saved) {
  phone.around = true;
  powerOn(saved);
  live(HOUR);
  printf("%d saved, a phone in a pocket: ", saved);
  promise(backAfter(MINUTE), SLOW_AT_MOST, "a router back with an idle phone on the hotspot");
  live(HOUR);
  printf("s, at worst ");
  promise(backAtWorst(), SLOW_AT_MOST, "a router back at the worst moment, with an idle phone");
  printf("s");
}

// The same phone, and a panel that is being played, by a hand on its knobs or by
// something in it that writes the bus. That is not using the hotspot.
static void played(int saved) {
  phone.around = true;
  powerOn(saved);
  live(HOUR);
  air[0].offFrom = clockMs;
  air[0].offUntil = clockMs + MINUTE;
  for (const uint64_t end = clockMs + HOUR; clockMs < end && (clockMs < air[0].offUntil || !linked());) {
    PatternflowBus::applyRemoteParam(0, static_cast<long>(clockMs / 1000 % 1000));
    PatternflowBus::applyRemoteDelta(1, 1);
    live(1000);
  }
  printf("the same while the panel is played: ");
  promise(linkedAfter(air[0].offUntil), SLOW_AT_MOST + 1, "a router back with an idle phone and a panel in use");
  printf("s");
}

// Phones that come and go, on their own or beside one that stays. Each time one
// joins it could be somebody about to open the console.
static void comeAndGo(int saved) {
  restless = true;
  printf("a phone that joins every minute, alone and beside another: ");
  powerOn(saved);
  for (bool beside : {false, true}) {
    phone.around = beside;
    live(HOUR);
    assert(linked());
    promise(backAfter(20 * MINUTE), SLOW_AT_MOST + 60, "a router back with a phone that comes and goes");
  }
  printf("s");
}

// Another phone starts a firmware update and walks out of range with it. The
// server waits for the rest for two hours, and the first one is still there.
static void walkedAway(int saved) {
  phone.around = true;
  powerOn(saved);
  live(HOUR);
  air[0].offFrom = clockMs;
  until([] { return phone.joined; });
  live(5 * MINUTE);
  updateMs = 2 * HOUR;
  phone.ask("192.168.4.1", HTTP_POST, "/update");
  const uint64_t from = clockMs;
  air[0].offUntil = clockMs + MINUTE;
  live(STEP_MS);
  assert(clockMs - from >= 2 * HOUR && linked());
  printf("an update nobody finishes: back ");
  promise(static_cast<double>(WiFi.linkedAt - from) / 1000,
          PatternflowHotspot::REQUEST_OPEN_MAX_MS / 1000.0 + soonAtMost(1), "a request that never ends");
  printf("s after it began");
}

// Somebody using the panel over the hotspot. Not one try, and the station
// interface stays off, whatever they do with it.
static void inUse(int saved) {
  powerOn(saved);
  live(HOUR);
  air[0].offFrom = clockMs;
  air[0].offUntil = clockMs + 21 * MINUTE;
  live(20 * MINUTE);
  // The phone comes 20 s before the next try is due. Joining is enough to hold
  // that one back.
  until([before = WiFi.tries.size()] { return WiFi.tries.size() != before; });
  live(PF_HOTSPOT_STA_RETRY_MS - 40000);
  phone.around = true;
  until([] { return phone.joined; });
  const size_t tries = WiFi.tries.size();
  const uint64_t slow = slowMs;
  live(PF_HOTSPOT_IDLE_MS - 10000);
  // An hour with the console open, five minutes of it in one request. Then half
  // an hour with the console closed and a program that talks to the panel over
  // a connection of its own.
  phone.console = true;
  live(20 * MINUTE);
  phone.ask("192.168.4.1", HTTP_POST, "/update");
  live(40 * MINUTE);
  phone.console = false;
  for (int minute = 0; minute < 30; ++minute) {
    live(MINUTE);
    PatternflowWifi::noteUse();
    phone.usedAt = clockMs;
  }
  assert(phone.joined && WiFi.tries.size() == tries && slowMs == slow && !linked());
  printf("a phone in use: no try in 90 min, back ");
  promise(linkedAfter(phone.usedAt), (PF_HOTSPOT_IDLE_MS + PF_HOTSPOT_STA_SOON_MS + TRY_MS) / 1000.0 + 1, "the last use of a phone on the hotspot");
  printf("s after its last use");
}

// The router drops the panel, says why, and is gone for one second.
static double backAfterDrop(uint8_t reason) {
  air[0].offFrom = clockMs;
  air[0].offUntil = clockMs + 1000;
  const uint64_t lostAt = clockMs;
  WiFi.drop(reason);
  return linkedAfter(lostAt);
}

// `always`: the panel joins at boot, with the hotspot's scan in the way. Then
// the router drops it, with nobody on the hotspot and with somebody using it.
static void blip(int saved) {
  powerOn(saved, PatternflowHotspot::ALWAYS);
  assert(linkedAfter(0) < 10 && WiFi.hotspot);
  printf("always on, link lost for 1 s: ");
  for (bool used : {false, true}) {
    for (uint8_t reason : {uint8_t{4}, WIFI_REASON_AUTH_EXPIRE}) {
      phone.around = phone.console = used;
      live(HOUR);
      assert(linked() && phone.joined == used);
      promise(backAfterDrop(reason), 10, "a link lost for one second");
    }
  }
  printf("s");
}

// A router that restarts its Wi-Fi says goodbye with AUTH_EXPIRE. The first one
// of a boot is the core's to follow up, and the second is not.
static void restarted(int saved) {
  powerOn(saved);
  printf("the router restarts its Wi-Fi: back after ");
  for (int time = 0; time < 2; ++time) {
    live(HOUR);
    assert(linked() && !WiFi.hotspot);
    promise(backAfterDrop(WIFI_REASON_AUTH_EXPIRE), 10, "a router that restarts its Wi-Fi");
  }
  printf("s");
}

// `always` at boot, and the router turns down the first try, as one does that
// still holds the panel's last visit. The core's own second try is in time.
static void refused(int reason) {
  WiFi.refusals = 1;
  WiFi.refusedWith = static_cast<uint8_t>(reason);
  powerOn(3, PatternflowHotspot::ALWAYS);
  printf("always on, first try refused (%d): ", reason);
  promise(linkedAfter(0), 15, "a router that refuses once at boot");
  printf("s");
}

// A panel compiled with a network of its own, and others stored beside that one
// from the console. They are for the next places, so with the router back it is
// still the panel's own that has to be found.
static void builtIn(int stored) {
  builtInSsid = names[0];
  air[0].pass = PF_WIFI_PASS;
  powerOn(0, PatternflowHotspot::ALWAYS);
  assert(linkedAfter(0) < 10);
  for (int i = 1; i <= stored; ++i) PatternflowWifi::addNetwork(names[i], "right");
  printf("built in, with %d stored beside it: back after ", stored);
  for (uint32_t offMs : {20000u, MINUTE, 5 * MINUTE, 10 * MINUTE}) {
    live(HOUR);
    assert(linked());
    promise(backAfter(offMs), 60, "a router that was off, for a panel with built-in credentials");
  }
  printf("s, at worst ");
  promise(backAtWorst(), soonAtMost(stored), "a router back at the worst moment, for a panel with built-in credentials");
  printf("s");
}

// A panel that has been on its network since it was switched on, and somebody
// who sends it to another one with a typo in the password. That router's no is
// the first failure of this boot, and the page has to say what is wrong.
static void typo(int saved) {
  air.push_back({"venue", "right"});
  powerOn(saved);
  live(HOUR);
  assert(linked() && !WiFi.hotspot);
  WiFi.tryMs = 4000;
  using namespace PatternflowWifi;
  applyCredentials("venue", "typo");
  until([] { return joinState != JOIN_TRYING; });
  assert(joinState == JOIN_FAILED && joinWhy == WHY_PASSWORD && linked() && WiFi.ssid == "home");
  printf("a typo sent over the network it is on: the page says which, and the panel is back on it");
}

// The hotspot off: a try every 5 s and the next slot each time, for as long as
// there is no link. So it was before there was a hotspot.
static void hotspotOff(int saved) {
  powerOn(saved, PatternflowHotspot::OFF);
  live(HOUR);
  WiFi.tries.clear();
  const uint64_t lostAt = clockMs + LOST_AFTER_MS;
  const double seconds = backAfter(10 * MINUTE);
  for (size_t i = 0; i < WiFi.tries.size(); ++i) {
    assert(WiFi.tries[i].at == lostAt + (i + 1) * PF_WIFI_RETRY_INTERVAL_MS);
    assert(WiFi.tries[i].ssid == names[i % static_cast<size_t>(saved)]);
  }
  assert(!WiFi.hotspot && upMs == 0);
  printf("hotspot off: %u tries 5 s apart, ", static_cast<unsigned>(WiFi.tries.size()));
  promise(seconds, 20, "a router back with the hotspot off");
  printf("s");
}

// No network it knows anywhere near. How much of the time is the hotspot off
// the air, and does the station interface leave as soon as the driver has said
// no? Once with nobody around, once with a phone in a pocket.
static void nobodyHome(int withPhone) {
  air.clear();
  phone.around = withPhone != 0;
  powerOn(3);
  live(MINUTE);
  printf("%s, hotspot off the air ", withPhone ? "a phone in a pocket" : "nobody around");
  for (uint32_t ms : {10 * MINUTE, HOUR}) {
    upMs = offAirMs = slowMs = 0;
    const size_t before = WiFi.tries.size();
    live(ms);
    const size_t tries = WiFi.tries.size() - before;
    const bool soon = ms != HOUR && !withPhone;
    assert(tries && tries <= (soon ? ms / PF_HOTSPOT_STA_SOON_MS : 2 * (ms / PF_HOTSPOT_STA_RETRY_MS)) + 1);
    assert(upMs == ms && offAirMs <= tries * TRY_MS && slowMs - offAirMs <= tries * 2 * STEP_MS);
    printf("%.2f %% of %s", 100.0 * static_cast<double>(offAirMs) / static_cast<double>(upMs),
           ms == HOUR ? "the hour after" : "minutes 1 to 11, ");
  }
}

// A fresh board. Its hotspot does not leave the air while a new owner looks for
// it, or once their phone is on it. Then they send a password with a typo: the
// join keeps its whole window, and the reason is the driver's.
static void fresh(int) {
  powerOn(0);
  live(30000);
  assert(WiFi.hotspot);
  upMs = offAirMs = slowMs = 0;
  live(HOUR);
  phone.around = true;
  live(HOUR);
  assert(phone.joined && upMs == 2 * HOUR && offAirMs == 0 && slowMs == 0);
  using namespace PatternflowWifi;
  applyCredentials("home", "wrong");
  live(23000);
  assert(joinState == JOIN_TRYING && staProbing);
  live(2000);
  assert(joinState == JOIN_FAILED && joinWhy == WHY_PASSWORD && !staProbing && WiFi.getMode() == WIFI_AP);
  assert(!strcmp(PatternflowBanner::message(), "WRONG PASSWORD"));
  applyCredentials("home", "right");
  live(3000);
  assert(joinState == JOIN_OK && linked() && WiFi.hotspot);
  assert(!strcmp(PatternflowBanner::message(), "JOINED 192.168. 4.1"));
  // On a panel on its side the address has room for itself on one line.
  PFMount::choose(PFMount::Orientation::Landscape);
  applyCredentials("home", "right");
  live(3000);
  assert(joinState == JOIN_OK && !strcmp(PatternflowBanner::message(), "JOINED 192.168.4.1"));
  printf("a fresh board: on the air all the time");
}

int main(int argc, char** argv) {
  static const struct { const char* name; void (*run)(int); int with; } runs[] = {
    {"router-1", router, 1}, {"router-3", router, 3}, {"router-5", router, 5},
    {"cut-1", powerCut, 1}, {"cut-3", powerCut, 3}, {"cut-5", powerCut, 5},
    {"carried", carried, PatternflowHotspot::AUTO}, {"carried-always", carried, PatternflowHotspot::ALWAYS},
    {"moved", moved, 3},
    {"pocket-1", pocket, 1}, {"pocket-3", pocket, 3}, {"pocket-5", pocket, 5},
    {"played", played, 3}, {"come-and-go", comeAndGo, 3}, {"walked-away", walkedAway, 1}, {"in-use", inUse, 3},
    {"blip", blip, 3}, {"restarted", restarted, 3},
    {"refused-2", refused, WIFI_REASON_AUTH_EXPIRE}, {"refused-203", refused, WIFI_REASON_ASSOC_FAIL},
    {"built-in-1", builtIn, 1}, {"built-in-2", builtIn, 2}, {"built-in-4", builtIn, 4}, {"typo", typo, 1},
    {"off", hotspotOff, 3},
    {"nobody", nobodyHome, 0}, {"nobody-pocket", nobodyHome, 1}, {"fresh", fresh, 0},
  };
  if (argc < 2) {
    for (auto& one : runs) puts(one.name);
    return 0;
  }
  air.push_back({"home", "right"});
  for (auto& one : runs) if (!strcmp(argv[1], one.name)) { one.run(one.with); puts(""); return 0; }
  return 2;
}
