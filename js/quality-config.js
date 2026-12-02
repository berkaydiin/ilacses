// tools/kalibre_kalite.mjs tarafından üretildi (2026-12-02). Elle değiştirme; aracı yeniden çalıştır.
// Ayrıntı ve ölçümler: docs/kalite-kalibrasyon.md
export const QUALITY = {
  "enterFrames": 5,
  "exitFrames": 8,
  "minGapMs": 4000,
  "repeatMs": 10000,
  "startDelayMs": 1500,
  "blur": {
    "enter": 0.447,
    "exit": 0.581,
    "minStd": 12
  },
  "dark": {
    "enter": 0.18,
    "exit": 0.23
  },
  "glare": {
    "enter": 0.014,
    "exit": 0.009
  }
};
