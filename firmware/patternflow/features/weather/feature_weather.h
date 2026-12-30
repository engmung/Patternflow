// ═══════════════════════════════════════════════════════════
// PatternFlow - weather, as a feature
//
// The second port onto the feature seam, and the one that grew it: the show
// player needed six hooks, weather needed two more.
//
//   fillInput  - a live reading drives the four knob lanes, so a pattern
//                animates from the weather without knowing what weather is.
//   chromeVisible (on PFFeatureFrame) - the corner clock has to stay off the
//                panel while the device's own UI is up. In the sketch that
//                was four separate globals; a feature cannot see those, and
//                should not have to.
//
// The clock itself moved here whole. It used to be drawClockOverlay() in
// the sketch — 30 lines of the core knowing what a clock is.
//
// License: MIT
// ═══════════════════════════════════════════════════════════
#pragma once

#include "../pf_feature.h"
#include "../../src/core_mount.h"
#include "../../src/core_ui_text.h"
#include "core_weather.h"
#include "core_weather_http.h"

namespace PFFeatureWeather {

inline void setup() {
  PatternflowWeather::loadConfig();
}

inline void onNetwork() {
  PatternflowWeatherHttp::begin();
}

inline void loop(const PFFeatureFrame&) {
  PatternflowWeather::refreshLocalTime();
  PatternflowWeather::handle();
}

// A live reading overrides the audio lane; the absolute bus still outranks
// this, because fillAbsolute runs after every feature has had its say.
inline void fillInput(InputFrame& input) {
  if (!PatternflowWeather::driving()) return;
  for (int i = 0; i < 4; i++) {
    input.knobAudioActive[i] = true;
    input.knobAudioValue[i] = PatternflowWeather::value(i);
  }
}

// Optional HH:MM:SS corner clock (NTP + /weather UTC offset). Drawn after
// the pattern: white glyphs with a 1px black outline so the pattern shows
// through. Top-right for the way the panel is mounted.
inline bool overlayActive(const PFFeatureFrame& frame) {
  if (!PatternflowWeather::clockOverlayEnabled()) return false;
  if (!PatternflowWeather::timeSynced()) return false;
  if (frame.chromeVisible) return false;
  // The Weather pattern draws its own clock, and Black owns the panel when
  // it is showing a face.
  if (frame.patternName && strcmp(frame.patternName, "Weather") == 0) return false;
  return true;
}

inline void drawOverlay(const PFFeatureFrame& frame) {
  if (!overlayActive(frame)) return;

  char buf[12];
  snprintf(buf, sizeof(buf), "%02d:%02d:%02d",
           PatternflowWeather::localHour(), PatternflowWeather::localMinute(),
           PatternflowWeather::localSecond());

  uint8_t prevRot = dma_display->getRotation();
  dma_display->setRotation(PFMount::textRotation());
  int16_t x1, y1;
  uint16_t w, h;
  uiTextBounds(buf, &x1, &y1, &w, &h);
  int x = dma_display->width() - (int)w - 3;
  int y = 2;
  const uint16_t ink = dma_display->color565(245, 245, 245);
  // Two-pass pixel outline — not 8x print() (that flickered the digits).
  uiDrawOutlinedAtBaseline(buf, x - x1, y - y1, ink);
  uiUseDefaultFont();
  dma_display->setRotation(prevRot);
}

inline const PFFeature descriptor = {
    "weather",
    "weather",
    setup,
    onNetwork,
    loop,
    nullptr,       // observeFrame
    fillInput,
    nullptr,       // onUserInput
    nullptr,       // claimsPattern
    nullptr,       // takePattern
    nullptr,       // onSleep
    nullptr,       // requestSleep
    nullptr,       // shortName - not listed in the device menu
    nullptr,       // isRuntimeEnabled
    nullptr,       // setRuntimeEnabled
    nullptr,       // appendStatus
    drawOverlay,
    "/weather",    // navPath - the console header link
    "Weather",     // navLabel
    "Clock, timezone and local readings — can drive the knobs from "
    "the sky outside.",
    nullptr,       // composeFrame
    nullptr,       // handleSelectInput
    nullptr,       // drawSelect
    nullptr,       // decorateSelect
    overlayActive,
};

}  // namespace PFFeatureWeather
