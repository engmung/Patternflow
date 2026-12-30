// ═══════════════════════════════════════════════════════════
// PatternFlow - Device status page
//
//   GET  /status       human page, refreshes itself
//   GET  /api/status   the same numbers as JSON
//   POST /api/sleep    on=1|0|toggle — the console's panel switch
//
// Sleep control lives here rather than on /api/display, where the plumbing
// first landed, for two reasons: it is a power state and not a display
// calibration, and /api/display is independently compile-out-able
// (-DPF_DISPLAY_HTTP_ENABLED=0), which would leave the console's switch dead in
// a build that otherwise has a complete console. This endpoint is gated by the
// same flag as the server that serves that console.
//
// Exists because these are the numbers that actually explain the device when
// something is off. Internal heap in particular: HUB75's DMA buffers take most
// of it, and once it drops near zero the web console starts answering with
// headers and no body while Wi-Fi and OSC carry on looking healthy — an
// unpleasant thing to diagnose blind. Worth showing rather than hiding.
// License: MIT
// ═══════════════════════════════════════════════════════════
#pragma once

#include "../net_config.h"

#include <esp_system.h>   // esp_reset_reason(): needed with or without the endpoint

#ifndef PF_STATUS_HTTP_ENABLED
#define PF_STATUS_HTTP_ENABLED 1
#endif

#if PF_STATUS_HTTP_ENABLED
#include <FFat.h>
#include "webserver/WebServer.h"  // vendored: fixes the 5 s final-chunk stall (see src/webserver/VENDORED.md)
#include <WiFi.h>
#include <esp_heap_caps.h>
#include <esp_flash.h>     // esp_flash_default_chip->chip_id
#include "core_names.h"

#include "core_http.h"
#include "core_build.h"    // PFBuild::id()
#include "core_crash.h"    // the `crash` object and DELETE /api/crash
#include "core_bus.h"
#include "core_canvas.h"   // presentUs
#include "core_mount.h"    // which way up the words are drawn
#include "core_send.h"
#include "core_sleep.h"    // panel-off state
#include "core_net_task.h"

#include "status_index.h"
#endif

// Smoothed frame time, owned by the sketch's loop().
extern uint32_t renderFrameUs;
// Settings persistence. A failed NVS write shows up a boot later, as a
// setting that did not stick or a pattern the board decided to forget, so
// the count is published rather than only logged to a serial nobody is
// watching. nvsUsable false means the namespace never opened at all.
extern bool nvsUsable;
extern uint32_t nvsFailures;
// Panel brightness as set; the sketch owns it (K1 and /api/display move it).
extern uint8_t currentBrightness;
// The Arduino core's handle for the task loop() runs on (cores/esp32/main.cpp).
extern TaskHandle_t loopTaskHandle;

namespace PatternflowStatusHttp {

// Why the board is running right now, as a word. Two reboots in one
// afternoon went unnoticed because from the network they look exactly like
// a power cut — uptime back near zero and every other number healthy — and
// the serial logger was not attached for either. `uptime` says THAT the
// board restarted; this says whether it was a hand on the plug ("poweron"),
// a request ("sw": the reboot button, a finished update) or a bug ("panic",
// "task_wdt", "int_wdt", "brownout"). Outside the PF_STATUS_HTTP_ENABLED
// gate because setup() prints it at boot whether or not the endpoint is
// compiled in.
inline const char* resetReasonName() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON:   return "poweron";
    case ESP_RST_EXT:       return "ext";
    case ESP_RST_SW:        return "sw";
    case ESP_RST_PANIC:     return "panic";
    case ESP_RST_INT_WDT:   return "int_wdt";
    case ESP_RST_TASK_WDT:  return "task_wdt";
    case ESP_RST_WDT:       return "wdt";
    case ESP_RST_DEEPSLEEP: return "deepsleep";
    case ESP_RST_BROWNOUT:  return "brownout";
    case ESP_RST_SDIO:      return "sdio";
    default:                return "unknown";
  }
}

#if PF_STATUS_HTTP_ENABLED

// One core-owned server (core_http.h); this used to borrow audio's.
inline WebServer& server() { return PatternflowHttp::server(); }

// Extra /api/status fields, supplied from outside the core. The sketch
// points this at the feature dispatcher at boot; a build with no features
// leaves it null and the endpoint is unchanged. Declared here rather
// than including features/, because dependencies point one way: the core
// never reaches into what attaches to it.
inline void (*extraStatus)(String&) = nullptr;

// Extra capability strings, same arrangement: the sketch points this at
// the feature dispatcher, and each feature that declares a `cap` adds it.
// Appends `,"name"` per cap — the core always emits at least two, so a
// leading comma is always correct here.
inline void (*extraCaps)(String&) = nullptr;
// Console-header nav entries contributed by features: `["/path","Label"]`
// pairs. The header's own pages stay in the header; this is how a page the
// core has never heard of gets linked without the core naming it.
inline void (*extraNav)(String&) = nullptr;

inline bool initialized = false;

inline void appendKb(String& json, const char* key, uint32_t bytes) {
  json += "\"";
  json += key;
  json += "\":";
  json += bytes;
  json += ',';
}

// Text nobody here chose - a network's name, a pattern's, an error message -
// goes in escaped. One SSID with a quote in it made the whole reply invalid
// JSON, and the console reads an unparseable status as "not a panel".
inline void appendText(String& json, const char* s) {
  for (; s && *s; s++) {
    if (*s == '"' || *s == '\\') { json += '\\'; json += *s; }
    else if ((uint8_t)*s >= 0x20) json += *s;
  }
}

// One address out of a core dump. An address inside the module the breadcrumb
// named is written "+0x<offset into its code>": the raw value is wherever
// that module's code was placed on that boot - internal RAM at 0x40xxxxxx, or
// PSRAM seen through the instruction bus at 0x43xxxxxx - which no ELF can
// decode, while the offset is what the .pfm's own symbol table resolves.
// Everything else is firmware code and goes out as the address addr2line
// wants.
inline void appendCrashAddress(String& json, const PFCrash::Record& r, uint32_t address) {
  char text[12];
  uint32_t offset;
  if (PFCrash::inModule(r, address, offset)) {
    snprintf(text, sizeof(text), "+0x%x", (unsigned)offset);
  } else {
    snprintf(text, sizeof(text), "0x%08x", (unsigned)address);
  }
  json += '"';
  json += text;
  json += '"';
}

// `crash`: what the last death left (core_crash.h), absent on a board with
// nothing to report - which is nearly every board, so nearly every reply is
// unchanged. Two halves that come and go separately. pattern/phase/code are
// the breadcrumb and are only there on the boot that follows a panic or a
// watchdog, describing the reset `resetReason` names. `dump` is the core dump
// and stays through power cycles until the next panic replaces it or DELETE
// /api/crash erases it; fromThisReset says whether the two are one event.
//
// The task name, the slug and the build hash are escaped like any other text
// nobody here chose: they come out of flash and uninitialised RAM, and a dump
// written by some other firmware is only probably well-formed.
inline void appendCrash(String& json) {
  const PFCrash::Record* r = PFCrash::record;
  if (!r) return;
  char hex[12];
  json += "\"crash\":{";
  if (r->trailed) {
    json += "\"pattern\":\"";
    PatternflowHttp::appendJsonText(json, r->slug);
    json += "\",\"phase\":\"";
    json += PFCrash::phaseName(r->phase);
    json += '"';
    if (r->codeSize) {
      snprintf(hex, sizeof(hex), "0x%08x", (unsigned)r->codeBase);
      json += ",\"code\":{\"base\":\"";
      json += hex;
      json += "\",\"size\":";
      json += r->codeSize;
      json += '}';
    }
  }
  if (r->dumped) {
    if (r->trailed) json += ',';
    json += "\"dump\":{\"fromThisReset\":";
    json += r->dumpFromThisReset ? "true" : "false";
    json += ",\"task\":\"";
    PatternflowHttp::appendJsonText(json, r->task);
    json += "\",\"cause\":";
    json += r->cause;
    snprintf(hex, sizeof(hex), "0x%08x", (unsigned)r->vaddr);
    json += ",\"vaddr\":\"";
    json += hex;
    json += "\",\"pc\":";
    appendCrashAddress(json, *r, r->pc);
    json += ",\"backtrace\":[";
    for (uint8_t i = 0; i < r->depth; i++) {
      if (i) json += ',';
      appendCrashAddress(json, *r, r->frames[i]);
    }
    json += "],\"corrupted\":";
    json += r->corrupted ? "true" : "false";
    json += ",\"build\":\"";
    PatternflowHttp::appendJsonText(json, r->build);
    json += "\",\"bytes\":";
    json += r->bytes;
    json += '}';
  }
  json += "},";
}

// What is keeping the device from answering promptly, as a word an open
// console slows its polling for: "update" while a firmware image is arriving
// or the reboot after it is due, "storage" while the pattern volume is being
// written, "" otherwise.
inline const char* busyWord() {
  if (PatternflowWebUpdate::isUploading() || PatternflowWebUpdate::isRebootPending()) {
    return "update";
  }
  if (PatternflowPatternsHttp::storageBusy()) return "storage";
  return "";
}

inline void handleStatus() {
  String json = "{";

  json += "\"version\":\"" PF_IMPROV_FW_VERSION "\",";
  // Which image exactly, where `version` names only the release: eight hex
  // digits of the firmware's ELF hash. Console page URLs carry it as ?v=, so
  // a page that reads a different build here knows it is stale.
  json += "\"build\":\"";
  json += PFBuild::id();
  json += "\",";
  // Which firmware this is, and what it can do. `variant` is for humans and
  // for the site's variant list; `caps` is what the lab and the console
  // probe instead of assuming a feature exists (RFC §2.2).
  json += "\"variant\":\"" PF_VARIANT "\",";
  json += "\"variantVersion\":\"" PF_VARIANT_VERSION "\",";
  json += "\"caps\":[";
  {
    bool first = true;
    auto cap = [&](const char* name) {
      if (!first) json += ',';
      first = false;
      json += '"';
      json += name;
      json += '"';
    };
    cap("patterns");   // the .pfm loader and its volume - always core
    cap("params");     // the absolute bus + POST /api/params - always core
    // "osc" is no longer emitted here: OSC is a feature and declares its own
    // cap, and leaving this behind reported it twice on a build that has it
    // and once on a build that does not.
#if PF_SLEEP_ENABLED
    cap("sleep");
#endif
    // Everything else is a feature saying what it is. Built from the
    // features actually loaded, not from compile flags: a build with the
    // show code present but no show feature registered does not play
    // shows, and a client probing caps must not be told otherwise.
    (void)cap;  // the core's own entries above use it
    if (extraCaps) extraCaps(json);
  }
  json += "],";
  // Pages the loaded features serve. Empty on a build with no features, which
  // is the default, and the console header then draws only its own.
  json += "\"featureNav\":[";
  if (extraNav) extraNav(json);
  json += "],";
  json += "\"uptime\":";
  json += (uint32_t)(millis() / 1000);
  json += ',';
  // Next to uptime on purpose: the two are read together (see resetReasonName).
  json += "\"resetReason\":\"";
  json += resetReasonName();
  json += "\",";
  // And when that word is a bug, where it happened.
  appendCrash(json);
  json += "\"panel\":\"";
  json += PANEL_RES_W;
  json += 'x';
  json += PANEL_RES_H;
  json += "\",";

  // Network
  bool up = WiFi.status() == WL_CONNECTED;
  json += "\"wifi\":";
  json += up ? "true" : "false";
  json += ",\"ssid\":\"";
  if (up) appendText(json, WiFi.SSID().c_str());
  json += "\",\"ip\":\"";
  json += up ? WiFi.localIP().toString() : String("");
  json += "\",\"rssi\":";
  json += up ? WiFi.RSSI() : 0;
  json += ",\"host\":\"" PF_OTA_HOSTNAME "\",";
  json += "\"hostAlias\":\"";
  json += PatternflowNames::alias();
  json += "\",";
  PatternflowHotspot::appendStatus(json);
  // Whether THIS request came in over the panel's own access point: one
  // phone on a link the panel carries itself, where the console prefetches
  // nothing. Checked against `up` too, because the subnet test alone would
  // also match a home network that happens to be 192.168.4.x.
  const bool viaHotspot = PatternflowHotspot::up &&
      PatternflowHotspot::fromHotspot(server().client().remoteIP());
  json += "\"viaHotspot\":";
  json += viaHotspot ? "true" : "false";
  json += ',';
#ifdef PF_WIFI_NEEDED
  json += "\"network\":{\"disconnects\":";
  json += PatternflowWifi::disconnects;
  json += ",\"retries\":";
  json += PatternflowWifi::retryAttempts;
  json += ",\"reconnectMs\":";
  json += PatternflowWifi::lastReconnectMs;
  json += ",\"namesReady\":";
  json += PatternflowNames::ready ? "true" : "false";
  json += ",\"announcements\":";
  json += PatternflowNames::announcements;
  json += "},";
#endif
  // Actual transmit power, in dBm. Core sets 13 as a conformance fix and a
  // variant may override it, so the number a panel is really running at
  // stopped being knowable from the firmware version alone — and the panel
  // is the only thing that can answer honestly. The radio reports quarter
  // dBm; a join must have happened or this reads garbage, hence the guard.
  json += "\"txDbm\":";
  json += up ? String((float)WiFi.getTxPower() / 4.0f, 1) : String("null");
  json += ',';

  // Memory. Internal is the scarce one; PSRAM is where the cold data lives.
  appendKb(json, "heapInternal", heap_caps_get_free_size(MALLOC_CAP_INTERNAL));
  appendKb(json, "heapLargest", heap_caps_get_largest_free_block(MALLOC_CAP_INTERNAL));
  appendKb(json, "heapPsram", heap_caps_get_free_size(MALLOC_CAP_SPIRAM));

  // Storage
  json += "\"fsMounted\":";
  json += moduleStorageMounted ? "true" : "false";
  json += ',';
  appendKb(json, "fsTotal", moduleStorageMounted ? (uint32_t)FFat.totalBytes() : 0);
  appendKb(json, "fsUsed", moduleStorageMounted ? (uint32_t)FFat.usedBytes() : 0);
  // Why storage is not mounted, in words (pattern_registry.h); empty while it
  // is. The core logs "Error: -1" whatever the cause.
  json += "\"fsError\":\"";
  if (!moduleStorageMounted) appendText(json, moduleStorageError);
  json += "\",";
  // The flash chip's JEDEC id as detected at boot — "c22018" is a 16 MB
  // Macronix part. A storage fault that follows one flash vendor is otherwise
  // invisible without USB and esptool. Read from the driver's struct, not
  // from the chip: no flash operation.
  {
    char flashId[12];
    snprintf(flashId, sizeof(flashId), "%06x",
             esp_flash_default_chip
                 ? (unsigned)(esp_flash_default_chip->chip_id & 0xFFFFFFu) : 0u);
    json += "\"flashId\":\"";
    json += flashId;
    json += "\",";
  }

  // Patterns
  json += "\"patterns\":";
  json += NUM_PATTERNS;
  json += ",\"presets\":";
  json += NUM_PRESETS;
  json += ",\"modules\":";
  json += numModules;
  json += ",\"active\":\"";
  appendText(json, (activePatternIdx >= 0 && patterns) ? patterns[activePatternIdx].name : "-");
  json += "\",\"activeIsModule\":";
  json += (activePatternIdx >= 0 && patterns && patterns[activePatternIdx].modulePath)
              ? "true" : "false";
  json += ',';
  // A module is being loaded on the other core: `active` reads "-" for the
  // second or three that takes, and this says why.
  json += "\"loading\":";
  json += loadInFlight ? "true" : "false";
  json += ',';

  // Sleep. Worth a field of its own rather than leaving it to be inferred: a
  // sleeping device answers every other question here looking perfectly
  // healthy, and "the panel is dark" is the one thing the page can't show.
  json += "\"sleep\":";
  json += PatternflowSleep::isSleeping() ? "true" : "false";
  json += ',';
  // Brightness as set, 5..255. Here rather than only on /api/display so the
  // console's slider follows K1 from the poll it already makes; what the
  // power clamp actually applies is /api/display's power_applied.
  json += "\"brightness\":";
  json += (unsigned)currentBrightness;
  json += ',';
  // How the panel is mounted, for the control on the home page.
  json += "\"orientation\":\"";
  json += PFMount::word();
  json += "\",";

  // The other reason the panel can be dark while everything here reads fine:
  // this very page is what paused it. The console has always had a branch for
  // this state — it just never received the field to trigger it.
  // Knob positions and the absolute-parameter bus. These lived only in
  // GET /api/mqtt, which is a feature — so a build without MQTT could be
  // written to but not read, and an HTTP-only integration (Home
  // Assistant) would have lost knob state the day MQTT left. They belong
  // in core, next to everything else a client polls for.
  json += "\"knobs\":[";
  for (int i = 0; i < 4; i++) {
    if (i) json += ',';
    json += PatternflowBus::knobAt(i);
  }
  json += "],\"params\":[";
  for (int i = 0; i < 4; i++) {
    if (i) json += ',';
    json += PatternflowBus::heldValue(i);
  }
  json += "],\"laneActive\":[";
  for (int i = 0; i < 4; i++) {
    if (i) json += ',';
    json += PatternflowBus::laneIsActive(i) ? "true" : "false";
  }
  json += "],\"lanes\":[";
  for (int i = 0; i < 4; i++) {
    if (i) json += ',';
    json += String(PatternflowBus::laneAt(i), 3);
  }
  json += "],\"paramActive\":[";
  for (int i = 0; i < 4; i++) {
    if (i) json += ',';
    json += PatternflowBus::isHeld(i) ? "true" : "false";
  }
  json += "],";
  json += "\"consolePaused\":";
  json += PatternflowPatternsHttp::isConsolePaused() ? "true" : "false";
  json += ",\"busy\":\"";
  json += busyWord();
  json += "\",";

  // Render + last module load
  json += "\"frameUs\":";
  json += renderFrameUs;
  // How the frame splits, which core the render loop is on, and what the
  // driver settled on for depth/refresh. The last two are not fixed: the
  // library trades colour depth against the requested min_refresh_rate, so
  // reading them back is the only way to know what the panel is really doing.
  json += ",\"presentUs\":";
  json += PFCanvas::presentUs;
  json += ",\"loopCore\":1";
  json += ",\"httpCore\":";
  json += xPortGetCoreID();
  json += ",\"netMaintenance\":{\"calls\":"; json += PFNetMaintenance::calls;
  json += ",\"maxGapMs\":"; json += PFNetMaintenance::maxGapMs;
  json += "}";
  // The loop task's stack, the least it has ever had free. The blit runs
  // inside whatever frame a pattern's draw() is holding and takes about 640 B
  // of it; a module with a large local in draw() is what would bring this
  // down, and until this field nothing reported it.
  json += ",\"loopStackMin\":";
  json += loopTaskHandle ? (uint32_t)uxTaskGetStackHighWaterMark(loopTaskHandle) : 0;
  json += ",\"netStackMin\":";
  json += PatternflowNetTask::stackMinFree;
  // Handlers that had to run on the loop task, and the longest one waited.
  const auto runtime = PFRuntime::snapshot(server().arg("resetTiming") == "1");
  json += ",\"runtime\":{\"loops\":"; json += runtime.loops;
  json += ",\"lastUs\":"; json += runtime.lastUs;
  json += ",\"maxUs\":"; json += runtime.maxUs;
  json += ",\"over50ms\":"; json += runtime.over50ms;
  json += ",\"housekeepingMaxUs\":"; json += runtime.housekeepingMaxUs;
  json += ",\"syncMaxUs\":"; json += runtime.syncMaxUs;
  json += "}";
  json += ",\"loopSyncServed\":";
  json += PFLoopSync::served;
  json += ",\"loopSyncMaxUs\":";
  json += PFLoopSync::maxWaitUs;
  // How long since loop() was last at its frame boundary, read straight off
  // the stamp and never through the loop: this is the number that says the
  // loop is the thing that is stuck, so it cannot wait on the loop to be
  // produced. A frame or two is a running panel. Seconds, and larger on the
  // next poll by the time between the polls, is a pattern that is not coming
  // back from draw() - `active` above names it, and Reboot still answers.
  // One reading for both fields, so a reply never says an age under the
  // limit and stalled in the same breath.
  const uint32_t loopAge = PFLoopSync::loopAgeMs();
  json += ",\"loopAgeMs\":";
  json += loopAge;
  json += ",\"loopStalled\":";
  json += loopAge >= PF_LOOP_STALL_MS ? "true" : "false";
  json += ",\"loopSyncGaveUp\":";
  json += PFLoopSync::gaveUp;
  json += ",\"colorBits\":";
  json += dma_display->getCfg().getPixelColorDepthBits();
  json += ",\"refreshHz\":";
  json += dma_display->calculated_refresh_rate;
  // Why the last module load failed, if it did. Without it a refusal is
  // invisible from the network: the panel just stops and nothing says why.
  json += ",\"loadError\":\"";
  // A worker may still recover from a temporary admission refusal. Its
  // error text is mutable until the frame adopts the published result.
  if (!__atomic_load_n(&loadInFlight, __ATOMIC_ACQUIRE)) appendText(json, PFModuleLoader::error());
  json += "\"";
  json += ",\"load\":{\"total\":";
  json += PFModuleLoader::lastTotalUs;
  json += ",\"read\":";
  json += PFModuleLoader::lastReadUs;
  json += ",\"relocate\":";
  json += PFModuleLoader::lastRelocateUs;
  json += ",\"setup\":";
  json += PFModuleLoader::lastSetupUs;
  // Where the module's sections landed. `internal` is the number that
  // decides whether the console survives the pattern (see the loader).
  json += ",\"internal\":";
  json += PFModuleLoader::lastInternalBytes;
  json += ",\"psram\":";
  json += PFModuleLoader::lastPsramBytes;
  // Where the resident module's code runs from. In PSRAM it is counted in
  // `psram` above and costs the services nothing.
  json += ",\"code\":\"";
  json += PFModuleLoader::lastCodeExternal ? "psram" : "internal";
  // Whether the module on the panel came back from residency rather than
  // from a load - the timings above are then its own, from when it first
  // loaded - and what coming back took, in µs.
  json += "\",\"resumed\":";
  json += PFModuleLoader::resumed ? "true" : "false";
  json += ",\"resumeUs\":";
  json += PFModuleLoader::lastResumeUs;
  json += "}";
  json += ",\"moduleMemory\":{\"reserve\":"; json += PF_MODULE_INTERNAL_RESERVE;
  json += ",\"runtimeBytes\":"; json += PFModuleLoader::runtimeBytes;
  json += ",\"runtimePeakBytes\":"; json += PFModuleLoader::runtimePeakBytes;
  json += ",\"runtimeLimit\":"; json += PF_MODULE_RUNTIME_MAX_BYTES;
  json += ",\"loaderStackBytes\":"; json += patternLoaderWorker ? LOAD_TASK_STACK : 0;
  json += ",\"loaderStackMin\":"; json += patternLoaderStackMin;
  json += ",\"loaderRetries\":"; json += patternLoaderRetries;
  json += ",\"serviceFree\":";
  json += heap_caps_get_free_size(PFModuleMemory::internalData);
  // Admission is one comparison; publish both sides of it. A module loads when
  // codeBytes <= budget, and both numbers are readable while it is running.
  json += ",\"budget\":"; json += (uint32_t)PFModuleMemory::budget();
  json += ",\"codeBytes\":"; json += PFModuleLoader::lastCodeBytes;
  // The rule in force for where code goes (core_module_memory.h): 2 as built,
  // 0 once a PSRAM placement has failed to verify on this unit since boot.
  json += ",\"codePolicy\":"; json += PFModuleMemory::codeRule();
  json += ",\"execLargest\":";
  json += heap_caps_get_largest_free_block(PFModuleMemory::internalCode);
  json += ",\"refusals\":"; json += PFModuleMemory::refusals;
  // Modules kept loaded after another pattern took over (core_module_resident.h).
  // Counters only: the table belongs to the loop and the loader worker, and
  // this runs on the network task, so the slots are never walked from here.
  json += ",\"resident\":{\"count\":"; json += PFModuleLoader::resident.count;
  json += ",\"bytes\":"; json += PFModuleLoader::resident.bytes;
  json += ",\"slots\":"; json += PFModuleLoader::resident.capacity();
  json += ",\"resumes\":"; json += PFModuleLoader::resident.resumes;
  json += ",\"evictions\":"; json += PFModuleLoader::resident.evictions;
  json += "}";
  json += "}";
  json += ",\"nvs\":{\"usable\":"; json += nvsUsable ? "true" : "false";
  json += ",\"failures\":"; json += nvsFailures;
  json += "}";
  json += ",\"thumbs\":{\"captures\":";
  json += PFThumbs::captures;
  json += ",\"reads\":";
  json += PFThumbs::reads;
  json += ",\"writes\":";
  json += PFThumbs::writes;
  json += ",\"captureMaxUs\":";
  json += PFThumbs::captureMaxUs;
  json += ",\"ioMaxUs\":";
  json += PFThumbs::ioMaxUs;
  json += "}";

  // Whoever registered extraStatus appends its fields — an MQTT bridge
  // reports its role and connection there, so this file never has to
  // know what MQTT is.
  if (extraStatus) extraStatus(json);
  json += "}";

  server().sendHeader("Cache-Control", "no-store");
  server().send(200, "application/json", json);
}

// DELETE /api/crash
//
// Erases the core dump and drops the record, so `crash` leaves the status
// reply. Nothing else clears it and that is deliberate: the dump has to
// outlive the power cycle a person does before they think to look, so it
// stays until a newer panic replaces it or somebody says they have read it.
// 404 when there was nothing, as DELETE /api/wifi does for an unknown name.
//
// The erase is 64 KB of flash and holds both cores for as long as that takes;
// the panel keeps its last frame meanwhile. It runs here and not through the
// loop task because it touches nothing a frame is using.
inline void handleCrashClear() {
  PatternflowPatternsHttp::noteConsoleApiCall();
  server().sendHeader("Cache-Control", "no-store");
  if (!PFCrash::clear()) {
    server().send(404, "application/json",
                  "{\"ok\":false,\"error\":\"no crash recorded\"}");
    return;
  }
  Serial.println("[CRASH] core dump erased, record cleared");
  server().send(200, "application/json", "{\"ok\":true}");
}

inline void handleIndex() {
  if (PatternflowPatternsHttp::noteConsolePageOpened()) {
    PatternflowPatternsHttp::sendConsoleWakePage();
    return;
  }
  PFSend::gz(server(), STATUS_INDEX_HTML_GZ, STATUS_INDEX_HTML_GZ_LEN);
}

// POST /api/sleep  on=1|0|toggle
//
// The reply reports the state BEFORE the transition, because request() only
// queues it — the actual work (stopping the DMA engine, reclocking the CPU)
// belongs in loop(), not inside an open HTTP response. That is a deliberate
// property, not a rough edge: the console sets its switch optimistically and
// lets the next poll confirm.
// POST /api/params?p1=..&p2=..&p3=..&p4=..  (0..1000, any subset)
//   dN=<-100..100>  relative clicks; rN=1  release channel N
//
// Writing the absolute bus over plain HTTP. Until now the only way in was
// MQTT, which made "turn a knob remotely" require a broker — so the bus,
// which is module-ABI ground, had an optional feature as its only door.
// This is that door in the core (RFC §2.2), and it is what lets MQTT leave
// without taking a capability with it.
//
// One shot per request, by contract: this server takes a single connection
// and pauses drawing while it answers, so a slider must debounce rather
// than stream. Physical encoder motion releases a channel exactly as it
// does for any other writer.
inline void handleParams() {
  PatternflowPatternsHttp::noteConsoleApiCall();

  int written = 0;
  String error;
  for (int i = 0; i < 4; i++) {
    // Built without character escapes on purpose: a literal NUL once
    // landed here through the editing path, and this cannot repeat.
    char key[3] = {'p', (char)('1' + i), 0};
    if (server().hasArg(key)) {
      String raw = server().arg(key);
      raw.trim();
      long value = raw.toInt();
      if (raw.length() == 0 || value < 0 || value > PF_BUS_MAX) {
        error = String(key) + " must be 0.." + String(PF_BUS_MAX);
        break;
      }
      PatternflowBus::applyRemoteParam(i, value);
      written++;
    }

    char dKey[3] = {'d', (char)('1' + i), 0};
    if (server().hasArg(dKey)) {
      // Bounded, which it was not: toInt() took anything, so d1=999999999
      // was accepted and handed to a pattern as that many encoder clicks.
      // A hundred is four full turns of a detented encoder in one request.
      const long dVal = server().arg(dKey).toInt();
      if (dVal < -100 || dVal > 100) {
        error = String(dKey) + " must be -100..100";
        break;
      }
      PatternflowBus::applyRemoteDelta(i, (int)dVal);
      written++;
    }

    // rN=1 releases channel N, the counterpart to pN. The bus could be
    // written over HTTP but not let go of over HTTP: the only ways back were
    // a hand on that encoder, or MQTT and the show player, which the default,
    // audio and clock editions do not carry. So a console slider could pin a
    // lane - and fillAbsolute() clears knobAudioActive on a held channel, so
    // pinning one also silenced the audio lane under it - with no way to undo
    // it from the same console that did it.
    //
    // releaseAbsolute() applies its own grace window, so this cannot be used
    // to fight the encoder-noise guard either.
    char rKey[3] = {'r', (char)('1' + i), 0};
    if (server().hasArg(rKey) && server().arg(rKey) != "0") {
      PatternflowBus::releaseAbsolute(i);
      written++;
    }
  }

  server().sendHeader("Cache-Control", "no-store");
  if (error.length()) {
    server().send(400, "application/json",
                  String("{\"ok\":false,\"error\":\"") + error + "\"}");
    return;
  }
  if (written == 0) {
    server().send(400, "application/json",
                  "{\"ok\":false,\"error\":\"send at least one of p1..p4\"}");
    return;
  }

  String body = "{\"ok\":true,\"params\":[";
  for (int i = 0; i < 4; i++) {
    if (i) body += ',';
    body += PatternflowBus::heldValue(i);
  }
  body += "],\"active\":[";
  for (int i = 0; i < 4; i++) {
    if (i) body += ',';
    body += PatternflowBus::isHeld(i) ? "true" : "false";
  }
  body += "]}";
  server().send(200, "application/json", body);
}

inline void handleSleep() {
  PatternflowPatternsHttp::noteConsoleApiCall();

  String on = server().hasArg("on") ? server().arg("on") : String("1");
  on.toLowerCase();
  on.trim();

  bool wanted;
  if (on == "toggle") {
    wanted = !PatternflowSleep::isSleeping();
  } else if (on == "1" || on == "true" || on == "sleep") {
    wanted = true;
  } else if (on == "0" || on == "false" || on == "wake") {
    wanted = false;
  } else {
    server().sendHeader("Cache-Control", "no-store");
    server().send(400, "application/json",
                  "{\"ok\":false,\"error\":\"on must be 1, 0, or toggle\"}");
    return;
  }
  PatternflowSleep::request(wanted);

  String body = "{\"ok\":true,\"requested\":";
  body += wanted ? "true" : "false";
  body += ",\"sleep\":";
  body += PatternflowSleep::isSleeping() ? "true" : "false";
  body += "}";
  server().sendHeader("Cache-Control", "no-store");
  server().send(200, "application/json", body);
}

inline void begin() {
  if (initialized) return;
  if (!PatternflowWifi::linkUp()) return;

  server().on("/status", HTTP_GET, handleIndex);
  server().on("/api/status", HTTP_GET, handleStatus);
  server().on("/api/crash", HTTP_DELETE, handleCrashClear);
  server().on("/api/sleep", HTTP_POST, handleSleep);
  server().on("/api/params", HTTP_POST, handleParams);

  PatternflowHttp::begin();  // idempotent; whoever is first starts it

  initialized = true;
  Serial.printf("[STATUS] Ready - http://%s.local/status\n", PF_OTA_HOSTNAME);
}

#else   // PF_STATUS_HTTP_ENABLED

inline void begin() {}

#endif  // PF_STATUS_HTTP_ENABLED

}  // namespace PatternflowStatusHttp
