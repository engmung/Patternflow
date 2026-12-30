// ═══════════════════════════════════════════════════════════
// PatternFlow - Runtime display calibration API
//
//   GET /api/display                          current values as JSON
//   GET /api/display?wb_g=0.72&sat=0.9&...    set any subset, then JSON
//
// Params: wb_r wb_g wb_b (0..1.5) · gamma_r gamma_g gamma_b (0.2..5) ·
//         sat (0..4) · screen (0..3 summons the test-card overlay, -1
//         dismisses it) · level (8..255, WHITE screen drive) ·
//         brightness (5..255) · power_limit (0 or 1) · power_budget (mA) ·
//         orientation (portrait, landscape, portrait-flipped or
//         landscape-flipped: how the panel is mounted, src/core_mount.h).
//
// Reports "sleep" read-only, because a dark panel is the first thing to rule
// out while tuning. SETTING it lives on POST /api/sleep (core_status_http.h) —
// this endpoint is independently compile-out-able, and the console's switch
// must not disappear with it.
//         Color values land in PFCanvas's runtime calibration
//         state; present() rebuilds its LUT lazily, so the handler does no
//         per-pixel work. Values are session-only — reboot restores the
//         config.h defaults. The point is the tuning loop: put a white/test
//         card on the panel, drag sliders until it looks right, then copy the
//         converged numbers into config.h as the new shipped defaults.
//
// GET on purpose (not POST): tunable from a browser address bar, and the
// local tuning page can fire simple no-preflight requests. CORS is open:
// nothing here is a secret. Brightness, the orientation and the power clamp's
// settings are stored, and the rest is gone at a reboot.
// License: MIT
// ═══════════════════════════════════════════════════════════
#pragma once

#include "../net_config.h"

// Same default as core_status_http.h, so this header works whatever the
// include order — the API rides that module's WebServer.
#ifndef PF_STATUS_HTTP_ENABLED
#define PF_STATUS_HTTP_ENABLED 1
#endif

// The calibration API is a keeper (panels vary; every owner tunes their own
// numbers), but it is also optional tooling: compile it out with
// -DPF_DISPLAY_HTTP_ENABLED=0 and the sketch builds with no other change.
#ifndef PF_DISPLAY_HTTP_ENABLED
#define PF_DISPLAY_HTTP_ENABLED 1
#endif

#if PF_STATUS_HTTP_ENABLED && PF_DISPLAY_HTTP_ENABLED
#include "core_canvas.h"
#include "core_mount.h"             // which way up the words are drawn
#include "core_power.h"             // total power clamp: budget + telemetry
#include "core_sleep.h"             // panel-off / low-power state
#include "core_status_http.h"       // shared WebServer
#include "../presets/preset_calib.h"  // absolute screen/level control
#endif

// Global brightness lives in the sketch (K1 longpress UI + NVS).
extern uint8_t currentBrightness;
// The two words the K1 session sets beside the value, so loop() saves it to
// NVS once it has been still (patternflow.ino, BRIGHTNESS_SAVE_DELAY_MS).
extern bool brightnessDirty;
extern uint32_t brightnessIdleAtMs;

namespace PatternflowDisplayHttp {

// Both flags, as the #else and #endif below have always claimed. This guard
// had lost the second one, so -DPF_DISPLAY_HTTP_ENABLED=0 — documented at the
// top of this file as a supported build — skipped the includes and then
// compiled the endpoint anyway, because everything it needs also arrives
// through the sketch's other headers. The flag produced a byte-identical
// binary and the endpoint stayed live.
#if PF_STATUS_HTTP_ENABLED && PF_DISPLAY_HTTP_ENABLED

inline WebServer& server() { return PatternflowStatusHttp::server(); }

inline bool initialized = false;

inline float clampf(float v, float lo, float hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

// Reads one float query param into `target` if present. Returns true when the
// LUT has to be rebuilt (any gamma/WB change).
inline bool applyArg(const char* name, float& target, float lo, float hi) {
  if (!server().hasArg(name)) return false;
  target = clampf(server().arg(name).toFloat(), lo, hi);
  return true;
}

inline void handleDisplay() {
  bool lutDirty = false;
  lutDirty |= applyArg("wb_r", PFCanvas::wbR, 0.0f, 1.5f);
  lutDirty |= applyArg("wb_g", PFCanvas::wbG, 0.0f, 1.5f);
  lutDirty |= applyArg("wb_b", PFCanvas::wbB, 0.0f, 1.5f);
  lutDirty |= applyArg("gamma_r", PFCanvas::gammaR, 0.2f, 5.0f);
  lutDirty |= applyArg("gamma_g", PFCanvas::gammaG, 0.2f, 5.0f);
  lutDirty |= applyArg("gamma_b", PFCanvas::gammaB, 0.2f, 5.0f);
  if (lutDirty) PFCanvas::gammaLUTReady = false;

  if (server().hasArg("sat")) {
    PFCanvas::setSatBoost(clampf(server().arg("sat").toFloat(), 0.0f, 4.0f));
  }

  // Test-card overlay control. ?screen=N (0..3) summons the card over the
  // running pattern and shows that screen; ?screen=-1 dismisses it and the
  // pattern underneath resumes. ?level= sets the WHITE screen's drive.
  if (server().hasArg("screen")) {
    int requested = (int)server().arg("screen").toInt();
    if (requested >= 0) {
      CalibPattern::requestedScreen = requested;
      CalibPattern::overrideOn = true;
    } else {
      CalibPattern::overrideOn = false;
    }
  }
  if (server().hasArg("level")) {
    CalibPattern::requestedLevel = (int)server().arg("level").toInt();
  }

  // Global brightness, 5..255 - the same value K1's long-press session
  // sets, from the console's slider. Only the value moves here: the frame
  // applies it through the power clamp on its next pass, so the clamp keeps
  // the last word, and loop() writes it to NVS once it has been still for a
  // few seconds. A byte and two words, written from the network core and
  // read by the frame - nothing here needs a lock.
  if (server().hasArg("brightness")) {
    const int b = (int)server().arg("brightness").toInt();
    if (b >= 5 && b <= 255) {
      currentBrightness = (uint8_t)b;
      brightnessIdleAtMs = millis();
      brightnessDirty = true;
    }
  }

  // Any other word is ignored, like a brightness out of range.
  if (server().hasArg("orientation")) {
    PFMount::chooseWord(server().arg("orientation").c_str());
  }

  // Power clamp: budget is settable here, the rest is read-only telemetry.
  if (server().hasArg("power_budget")) {
    PatternflowPower::setBudgetMa((int)server().arg("power_budget").toInt());
  }
  if (server().hasArg("power_limit")) {
    PatternflowPower::setEnabled(server().arg("power_limit") != "0");
  }

  // snprintf, not String: this endpoint is hit continuously while somebody
  // drags a slider, and the shared heap is the scarcest thing on the board.
  char json[448];
  snprintf(json, sizeof(json),
           "{\"wb_r\":%.3f,\"wb_g\":%.3f,\"wb_b\":%.3f,"
           "\"gamma_r\":%.3f,\"gamma_g\":%.3f,\"gamma_b\":%.3f,"
           "\"sat\":%.3f,\"brightness\":%u,\"orientation\":\"%s\","
           "\"calib\":%d,\"screen\":%d,\"level\":%d,"
           "\"sleep\":%d,"
           "\"power_limit\":%d,\"power_budget\":%u,\"power_ma\":%u,"
           "\"power_demand\":%u,\"power_limiting\":%d,\"power_applied\":%u}",
           PFCanvas::wbR, PFCanvas::wbG, PFCanvas::wbB,
           PFCanvas::gammaR, PFCanvas::gammaG, PFCanvas::gammaB,
           PFCanvas::satBoost, (unsigned)currentBrightness, PFMount::word(),
           CalibPattern::overrideOn ? 1 : 0,
           CalibPattern::screen, CalibPattern::whiteLevel,
           PatternflowSleep::isSleeping() ? 1 : 0,
           PatternflowPower::enabled ? 1 : 0,
           (unsigned)PatternflowPower::budgetMa,
           (unsigned)PatternflowPower::estimateMa,
           (unsigned)PatternflowPower::demandPercent(),
           PatternflowPower::limiting ? 1 : 0,
           (unsigned)PatternflowPower::allowedBrightness);

  server().sendHeader("Cache-Control", "no-store");
  server().sendHeader("Access-Control-Allow-Origin", "*");
  server().send(200, "application/json", json);
}

inline void begin() {
  if (initialized) return;
  if (!PatternflowWifi::linkUp()) return;

  server().on("/api/display", HTTP_GET, handleDisplay);

  initialized = true;
  Serial.printf("[DISPLAY] Ready - http://%s.local/api/display\n", PF_OTA_HOSTNAME);
}

#else   // PF_STATUS_HTTP_ENABLED && PF_DISPLAY_HTTP_ENABLED

inline void begin() {}

#endif  // PF_STATUS_HTTP_ENABLED && PF_DISPLAY_HTTP_ENABLED

}  // namespace PatternflowDisplayHttp
