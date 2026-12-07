/** The time-lapse intervals people actually use: every frame, then up to one every 10 min during a long wait. */
export const FRAME_INTERVAL_PRESETS: { s: number; label: string }[] = [
  { s: 0, label: "All" },
  { s: 10, label: "10 s" },
  { s: 60, label: "1 min" },
  { s: 300, label: "5 min" },
  { s: 600, label: "10 min" },
];

/** The contract takes 0..3600 s. */
export const MAX_FRAME_INTERVAL_S = 3600;

export const validFrameInterval = (text: string) => {
  const n = Number(text);
  return text.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= MAX_FRAME_INTERVAL_S ? n : null;
};

export const describeFrameInterval = (s: number) =>
  s <= 0 ? "every frame" : s < 60 ? `one frame every ${s} s` : `one frame every ${+(s / 60).toFixed(1)} min`;
