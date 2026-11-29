import { SoundTouchNode } from "@soundtouchjs/audio-worklet";
import { PitchDetector } from "pitchy";
import {
  HARMONY_VOICINGS,
  SCALES,
  autoHarmonyNotes,
  clamp,
  hzToMidi,
  midiToName,
  snapToScale,
  type HarmonyVoicing,
} from "./music";

type SoundTouchNodeType = {
  pitchSemitones: AudioParam;
  connect: (dest: AudioNode) => AudioNode;
  disconnect: () => void;
};

export type CreeksSettings = {
  /** Soft Autotune strength 0..1 (fraction of correction applied). */
  retuneAmount: number;
  /** Correction smoothing 0.05..0.5 (higher = snappier). */
  retuneSpeed: number;
  dry: number;
  tuned: number;
  /** Shared level for auto-harmony voices. */
  harmony: number;
  /** Scale root pitch class 0=C .. 11=B. */
  rootPc: number;
  scaleName: keyof typeof SCALES;
  /** Hard-snap a “tonic” path like Messina’s second Auto-Tune (0 = off). */
  tonicAmount: number;
  /** Build harmonies from sung pitch + scale (no keyboard). */
  autoHarmony: boolean;
  /** Which relative stack to use when autoHarmony is on. */
  voicing: HarmonyVoicing;
};

export type CreeksStatus = {
  running: boolean;
  pitchHz: number | null;
  pitchMidi: number | null;
  pitchName: string;
  clarity: number;
  correctedMidi: number | null;
  tonicMidi: number | null;
  heldMidi: number[];
  baseLatencyMs: number;
  outputLatencyMs: number;
  estimatedRoundTripMs: number;
  error: string | null;
};

const HARMONY_VOICES = 4;
const DETECT_SIZE = 2048;

const defaultSettings = (): CreeksSettings => ({
  retuneAmount: 0.85,
  retuneSpeed: 0.22,
  dry: 0.35,
  tuned: 0.7,
  harmony: 0.22,
  rootPc: 1,
  scaleName: "Major",
  tonicAmount: 0.4,
  autoHarmony: true,
  voicing: "Acapella",
});

function processorUrl(): string {
  const base = import.meta.env.BASE_URL || "/";
  return new URL("soundtouch-processor.js", window.location.origin + base).href;
}

export class CreeksEngine {
  settings: CreeksSettings = defaultSettings();
  status: CreeksStatus = {
    running: false,
    pitchHz: null,
    pitchMidi: null,
    pitchName: "—",
    clarity: 0,
    correctedMidi: null,
    tonicMidi: null,
    heldMidi: [],
    baseLatencyMs: 0,
    outputLatencyMs: 0,
    estimatedRoundTripMs: 0,
    error: null,
  };

  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private input: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private tunedGain: GainNode | null = null;
  private tonicGain: GainNode | null = null;
  private master: GainNode | null = null;
  private tunedNode: SoundTouchNodeType | null = null;
  private tonicNode: SoundTouchNodeType | null = null;
  private harmNodes: SoundTouchNodeType[] = [];
  private harmGains: GainNode[] = [];
  private analyser: AnalyserNode | null = null;
  private detectBuf: Float32Array | null = null;
  private detector: PitchDetector<Float32Array> | null = null;
  private smoothTuned = 0;
  private smoothTonic = 0;
  private smoothHarm: number[] = [0, 0, 0, 0];
  private raf = 0;
  private onStatus: ((s: CreeksStatus) => void) | null = null;

  onUpdate(cb: (s: CreeksStatus) => void) {
    this.onStatus = cb;
  }

  async start(): Promise<void> {
    if (this.status.running) return;
    this.status.error = null;
    try {
      const ctx = new AudioContext({ latencyHint: "interactive" });
      this.ctx = ctx;
      if (ctx.state === "suspended") await ctx.resume();

      // Static import — avoids a Vite chunk named `.dist-*.js`, which GitHub Pages 404s.
      await SoundTouchNode.register(ctx, processorUrl());

      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      });

      this.source = ctx.createMediaStreamSource(this.stream);
      this.input = ctx.createGain();
      this.input.gain.value = 1;
      this.source.connect(this.input);

      this.master = ctx.createGain();
      this.master.gain.value = 1;
      this.master.connect(ctx.destination);

      this.dryGain = ctx.createGain();
      this.tunedGain = ctx.createGain();
      this.tonicGain = ctx.createGain();
      this.input.connect(this.dryGain);
      this.dryGain.connect(this.master);

      this.tunedNode = new SoundTouchNode({
        context: ctx,
        outputChannelCount: 1,
      }) as unknown as SoundTouchNodeType;
      this.tonicNode = new SoundTouchNode({
        context: ctx,
        outputChannelCount: 1,
      }) as unknown as SoundTouchNodeType;
      this.input.connect(this.tunedNode as unknown as AudioNode);
      this.tunedNode.connect(this.tunedGain);
      this.tunedGain.connect(this.master);
      this.input.connect(this.tonicNode as unknown as AudioNode);
      this.tonicNode.connect(this.tonicGain);
      this.tonicGain.connect(this.master);

      this.harmNodes = [];
      this.harmGains = [];
      for (let i = 0; i < HARMONY_VOICES; i++) {
        const node = new SoundTouchNode({
          context: ctx,
          outputChannelCount: 1,
        }) as unknown as SoundTouchNodeType;
        const g = ctx.createGain();
        g.gain.value = 0;
        this.input.connect(node as unknown as AudioNode);
        node.connect(g);
        g.connect(this.master);
        this.harmNodes.push(node);
        this.harmGains.push(g);
      }

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = DETECT_SIZE;
      this.input.connect(this.analyser);
      this.detectBuf = new Float32Array(this.analyser.fftSize);
      this.detector = PitchDetector.forFloat32Array(this.analyser.fftSize);
      this.detector.clarityThreshold = 0.85;
      this.detector.minVolumeDecibels = -45;

      this.applyMix();
      this.status.running = true;
      this.tick();
      this.emit();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.status.error = message;
      await this.stop();
      this.emit();
      throw err;
    }
  }

  async stop(): Promise<void> {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
    }
    try {
      this.tunedNode?.disconnect();
      this.tonicNode?.disconnect();
      for (const n of this.harmNodes) n.disconnect();
      for (const g of this.harmGains) g.disconnect();
      this.source?.disconnect();
      this.input?.disconnect();
      this.dryGain?.disconnect();
      this.tunedGain?.disconnect();
      this.tonicGain?.disconnect();
      this.analyser?.disconnect();
      this.master?.disconnect();
    } catch {
      /* already torn down */
    }
    this.tunedNode = null;
    this.tonicNode = null;
    this.harmNodes = [];
    this.harmGains = [];
    this.source = null;
    this.input = null;
    this.dryGain = null;
    this.tunedGain = null;
    this.tonicGain = null;
    this.analyser = null;
    this.master = null;
    this.detector = null;
    this.detectBuf = null;
    if (this.ctx) {
      await this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.status.running = false;
    this.status.pitchHz = null;
    this.status.pitchMidi = null;
    this.status.pitchName = "—";
    this.status.heldMidi = [];
    this.emit();
  }

  updateSettings(partial: Partial<CreeksSettings>) {
    this.settings = { ...this.settings, ...partial };
    this.applyMix();
  }

  private applyMix() {
    const s = this.settings;
    if (this.dryGain) this.dryGain.gain.value = s.dry;
    if (this.tunedGain) this.tunedGain.gain.value = s.tuned;
    if (this.tonicGain) this.tonicGain.gain.value = s.tonicAmount;
  }

  private tick = () => {
    this.raf = requestAnimationFrame(this.tick);
    if (!this.ctx || !this.analyser || !this.detector || !this.detectBuf) return;

    this.analyser.getFloatTimeDomainData(
      this.detectBuf as unknown as Float32Array<ArrayBuffer>,
    );
    const [hz, clarity] = this.detector.findPitch(
      this.detectBuf,
      this.ctx.sampleRate,
    );

    this.status.clarity = clarity;

    const baseMs = (this.ctx.baseLatency || 0) * 1000;
    const outMs =
      "outputLatency" in this.ctx && typeof this.ctx.outputLatency === "number"
        ? this.ctx.outputLatency * 1000
        : 0;
    this.status.baseLatencyMs = baseMs;
    this.status.outputLatencyMs = outMs;
    this.status.estimatedRoundTripMs = baseMs + outMs + 35;

    const scale = SCALES[this.settings.scaleName] || SCALES.Minor;
    let pitchMidi: number | null = null;

    if (clarity > 0.85 && hz > 60 && hz < 1200) {
      pitchMidi = hzToMidi(hz);
      this.status.pitchHz = hz;
      this.status.pitchMidi = pitchMidi;
      this.status.pitchName = midiToName(pitchMidi);
    } else {
      this.status.pitchHz = null;
      this.status.pitchMidi = null;
      this.status.pitchName = "—";
    }

    // Soft scale correction (Messina Auto-Tune #1)
    let tunedTarget = 0;
    let corrected: number | null = null;
    if (pitchMidi != null) {
      const snapped = snapToScale(pitchMidi, this.settings.rootPc, scale);
      corrected = snapped;
      tunedTarget =
        (snapped - pitchMidi) * clamp(this.settings.retuneAmount, 0, 1);
    }
    this.status.correctedMidi = corrected;

    // Tonic path: hard snap toward scale root near pitch (Messina Auto-Tune #2)
    let tonicMidi: number | null = null;
    if (pitchMidi != null) {
      const pc = this.settings.rootPc;
      let best = pitchMidi;
      let bestD = Infinity;
      for (let o = -2; o <= 2; o++) {
        const m = Math.round(pitchMidi / 12) * 12 + pc + o * 12;
        const d = Math.abs(m - pitchMidi);
        if (d < bestD) {
          bestD = d;
          best = m;
        }
      }
      tonicMidi = best;
    }
    this.status.tonicMidi = tonicMidi;

    let tonicTarget = 0;
    if (pitchMidi != null && tonicMidi != null) {
      tonicTarget = tonicMidi - pitchMidi;
    }

    const speed = clamp(this.settings.retuneSpeed, 0.05, 0.6);
    this.smoothTuned += (tunedTarget - this.smoothTuned) * speed;
    this.smoothTonic += (tonicTarget - this.smoothTonic) * speed;

    if (this.tunedNode) {
      this.tunedNode.pitchSemitones.value = clamp(this.smoothTuned, -12, 12);
    }
    if (this.tonicNode) {
      this.tonicNode.pitchSemitones.value = clamp(this.smoothTonic, -12, 12);
    }

    // Auto-harmony: build chord targets from the sung (corrected) note — no keyboard
    let held: number[] = [];
    if (
      this.settings.autoHarmony &&
      corrected != null &&
      pitchMidi != null &&
      clarity >= 0.8
    ) {
      const offsets =
        HARMONY_VOICINGS[this.settings.voicing] || HARMONY_VOICINGS.Acapella;
      held = autoHarmonyNotes(
        corrected,
        this.settings.rootPc,
        scale,
        offsets,
      );
    }
    this.status.heldMidi = held;

    const voiceLevel = this.settings.harmony;
    for (let i = 0; i < HARMONY_VOICES; i++) {
      const note = held[i];
      const node = this.harmNodes[i];
      const gain = this.harmGains[i];
      if (!node || !gain) continue;
      if (note == null || pitchMidi == null || clarity < 0.8) {
        this.smoothHarm[i]! += (0 - this.smoothHarm[i]!) * 0.3;
        gain.gain.value = 0;
        node.pitchSemitones.value = 0;
        continue;
      }
      const target = clamp(note - pitchMidi, -12, 12);
      this.smoothHarm[i]! += (target - this.smoothHarm[i]!) * speed;
      node.pitchSemitones.value = this.smoothHarm[i]!;
      // Keep stacks ghosted under the lead (a cappella Autotune, not a pad).
      gain.gain.value = voiceLevel * (0.55 - i * 0.1);
    }

    this.emit();
  };

  private emit() {
    this.onStatus?.({ ...this.status, heldMidi: [...this.status.heldMidi] });
  }
}
