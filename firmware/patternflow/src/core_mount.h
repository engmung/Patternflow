// ═══════════════════════════════════════════════════════════
// PatternFlow - how the panel is mounted
//
// Portrait is a panel stood on its end, landscape one that lies on its side,
// and either can be flipped. The board has no tilt sensor, so a person says
// which, on the console's home page or with GET /api/display?orientation=, and
// the panel remembers it.
//
// Landscape is portrait turned a quarter turn clockwise, which is how a 128x64
// pattern reads upright. It turns words and nothing else: the pattern's name,
// SELECT and the banner. A pattern says for itself which way it was
// composed (PFCanvas::setFrame, src/core_canvas.h). The name does not follow
// the pattern, because most have no up or down to follow: 139 of 240 community
// patterns looked at in December 2026.
//
// NETWORK, UPDATE, KNOB MAP and the PAUSED and FAILED cards stay portrait.
// They are laid out down 128 rows, and a panel on its side has 64.
//
// The flipped ones are the same two on a panel the other way up. There the
// driver turns the whole picture by 180 degrees, patterns and every screen
// with it (setUpsideDown(), src/hub75), so nothing that draws has to know.
//
// License: MIT
// ═══════════════════════════════════════════════════════════
#pragma once

#include <Arduino.h>
#include <Preferences.h>
#include <string.h>

namespace PFMount {

// In quarter turns clockwise, and stored as that number.
enum class Orientation : uint8_t { Portrait, Landscape, PortraitFlipped, LandscapeFlipped };

// The words of the API, in the same order.
inline constexpr const char* WORDS[] = {"portrait", "landscape", "portrait-flipped", "landscape-flipped"};

// What the person chose: stored, and what /api/display and /api/status report.
inline Orientation chosen = Orientation::Portrait;

// Raised when the choice changes. loop() answers it with the pattern's name.
inline volatile bool changed = false;

// What a feature holds, or -1 while none does.
inline volatile int8_t held = -1;

inline void load() {
  Preferences prefs;
  if (!prefs.begin("patternflow", true)) return;
  chosen = (Orientation)(prefs.getUChar("mount", 0) & 3);
  prefs.end();
}

inline void choose(Orientation o) {
  if (o == chosen) return;
  chosen = o;
  changed = true;
  Preferences prefs;
  if (!prefs.begin("patternflow", false)) return;
  prefs.putUChar("mount", (uint8_t)o);
  prefs.end();
}

// By its word in the API. Any other word changes nothing.
inline void chooseWord(const char* w) {
  for (uint8_t i = 0; i < 4; i++) {
    if (!strcmp(w, WORDS[i])) choose((Orientation)i);
  }
}

// For a feature that knows how the panel is mounted while it runs. A hold wins
// over the person's choice until it is released, and it is never stored, so
// what they chose is still there afterwards. One byte, so either core may call.
inline void hold(Orientation o) { held = (int8_t)o; }
inline void release() { held = -1; }

// How it is mounted now: what a feature holds, or what the person chose.
inline uint8_t quarterTurns() {
  const int8_t h = held;
  return h < 0 ? (uint8_t)chosen : (uint8_t)h;
}

inline bool landscape() { return quarterTurns() & 1; }

// loop() hands this to the display driver between two frames.
inline bool upsideDown() { return quarterTurns() & 2; }

// The GFX rotation words are read upright in. A feature that writes on the
// panel takes its rotation from here too.
inline uint8_t textRotation() { return landscape() ? 0 : 1; }

inline const char* word() { return WORDS[(uint8_t)chosen]; }

}  // namespace PFMount
