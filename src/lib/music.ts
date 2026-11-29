export const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

/** Semitone offsets from root for common scales. */
export const SCALES: Record<string, number[]> = {
  Major: [0, 2, 4, 5, 7, 9, 11],
  Minor: [0, 2, 3, 5, 7, 8, 10],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Mixolydian: [0, 2, 4, 5, 7, 9, 10],
  Pentatonic: [0, 3, 5, 7, 10],
  Chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

export function hzToMidi(hz: number): number {
  return 69 + 12 * Math.log2(hz / 440);
}

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToName(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const oct = Math.floor(rounded / 12) - 1;
  return `${name}${oct}`;
}

/** Snap a MIDI pitch to the nearest scale degree (any octave). */
export function snapToScale(
  midi: number,
  rootPc: number,
  scaleIntervals: number[],
): number {
  const pcs = scaleIntervals.map((i) => (rootPc + i) % 12);
  let best = midi;
  let bestDist = Infinity;
  const base = Math.floor(midi) - 24;
  for (let m = base; m < base + 60; m++) {
    if (!pcs.includes(((m % 12) + 12) % 12)) continue;
    const d = Math.abs(m - midi);
    if (d < bestDist) {
      bestDist = d;
      best = m;
    }
  }
  return best;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** Relative semitone stacks, snapped to the active scale (auto-harmony, no MIDI). */
export const HARMONY_VOICINGS: Record<string, number[]> = {
  /**
   * A cappella Autotune character (715 spirit): tight doubles near the sung note,
   * not wide keyboard chords. Octave ghost + close 3rd/5th, kept quiet in the mix.
   */
  Acapella: [-12, -3, 3, 5],
  /** Slightly wider choir stack if you want more presence. */
  Choir: [-5, -3, 3, 7],
  /** Sparse: octave + fifth only. */
  Sparse: [-12, -7, 7, 12],
};

export type HarmonyVoicing = keyof typeof HARMONY_VOICINGS;

/** Build absolute MIDI targets from a sung (corrected) pitch + voicing offsets. */
export function autoHarmonyNotes(
  correctedMidi: number,
  rootPc: number,
  scaleIntervals: number[],
  voicing: number[],
): number[] {
  return voicing.map((offset) =>
    snapToScale(correctedMidi + offset, rootPc, scaleIntervals),
  );
}
