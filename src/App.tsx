import { useEffect, useRef, useState } from "react";
import { CreeksEngine, type CreeksStatus } from "./lib/engine";
import {
  HARMONY_VOICINGS,
  NOTE_NAMES,
  SCALES,
  midiToName,
  type HarmonyVoicing,
} from "./lib/music";
import { cn } from "./lib/cn";

export default function App() {
  const engineRef = useRef<CreeksEngine | null>(null);
  const [status, setStatus] = useState<CreeksStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [dry, setDry] = useState(0.4);
  const [tuned, setTuned] = useState(0.85);
  const [harmony, setHarmony] = useState(0.28);
  const [tonicAmount, setTonicAmount] = useState(0.4);
  const [retuneAmount, setRetuneAmount] = useState(0.95);
  const [retuneSpeed, setRetuneSpeed] = useState(0.38);
  const [rootPc, setRootPc] = useState(1); // C# — 715 CRΣΣKS
  const [scaleName, setScaleName] =
    useState<keyof typeof SCALES>("Major");
  const [autoHarmony, setAutoHarmony] = useState(true);
  const [voicing, setVoicing] = useState<HarmonyVoicing>("Acapella");

  useEffect(() => {
    const engine = new CreeksEngine();
    engineRef.current = engine;
    engine.onUpdate(setStatus);
    return () => {
      void engine.stop();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.updateSettings({
      dry,
      tuned,
      harmony,
      tonicAmount,
      retuneAmount,
      retuneSpeed,
      rootPc,
      scaleName,
      autoHarmony,
      voicing,
    });
  }, [
    dry,
    tuned,
    harmony,
    tonicAmount,
    retuneAmount,
    retuneSpeed,
    rootPc,
    scaleName,
    autoHarmony,
    voicing,
  ]);

  const applyCreeksPreset = () => {
    // 715 spirit: hard a cappella Autotune. Harmonies stay ghosted under the lead —
    // you shouldn't hear “keyboard chords,” just tuned vocal layers.
    setRootPc(1);
    setScaleName("Major");
    setDry(0.32);
    setTuned(0.9);
    setTonicAmount(0.45);
    setHarmony(0.22);
    setRetuneAmount(1);
    setRetuneSpeed(0.48);
    setAutoHarmony(true);
    setVoicing("Acapella");
  };

  const start = async () => {
    setBusy(true);
    try {
      await engineRef.current?.start();
    } catch (err) {
      console.error(err);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    await engineRef.current?.stop();
    setBusy(false);
  };

  const running = status?.running ?? false;
  const latencyOk =
    (status?.estimatedRoundTripMs ?? 99) < 45
      ? "good"
      : (status?.estimatedRoundTripMs ?? 99) < 70
        ? "ok"
        : "high";

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" />
      <div className="pointer-events-none absolute -right-20 top-10 h-72 w-72 rounded-full bg-[var(--signal)]/20 blur-3xl" />

      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-8 px-5 pb-20 pt-10 sm:px-8">
        <header>
          <p className="font-mono text-xs uppercase tracking-[0.35em] text-[var(--signal)]">
            Open Messina stack
          </p>
          <h1 className="font-display text-5xl tracking-tight text-[var(--ink)] sm:text-7xl">
            CREEKS
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[var(--muted)] sm:text-base">
            Sing into the mic — hard a cappella Autotune with quiet ghosted
            doubles in key. No keyboard. Inspired by <em>715 – CRΣΣKS</em>: it
            should sound like one tuned voice, not chords being played.
          </p>
        </header>

        <section className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() => (running ? void stop() : void start())}
          >
            {running ? "Stop mic" : "Enable mic & start"}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={applyCreeksPreset}
          >
            715 CRΣΣKS preset
          </button>
          <span
            className={cn(
              "font-mono text-xs uppercase tracking-wider",
              latencyOk === "good" && "text-[var(--signal)]",
              latencyOk === "ok" && "text-[var(--amber)]",
              latencyOk === "high" && "text-[var(--warn)]",
            )}
          >
            Latency budget ≈{" "}
            {status?.estimatedRoundTripMs?.toFixed(0) ?? "—"} ms
            {latencyOk === "high"
              ? " (close other tabs / use wired headphones)"
              : ""}
          </span>
        </section>

        {status?.error && (
          <p className="font-mono text-sm text-[var(--warn)]">{status.error}</p>
        )}

        <section className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-3">
            <h2 className="font-display text-2xl text-[var(--ink)]">Voice</h2>
            <Meter label="Dry" value={dry} onChange={setDry} />
            <Meter
              label="Tuned (soft Autotune)"
              value={tuned}
              onChange={setTuned}
            />
            <Meter
              label="Tonic snap"
              value={tonicAmount}
              onChange={setTonicAmount}
            />
            <Meter
              label="Auto-harmonies"
              value={harmony}
              onChange={setHarmony}
            />
            <Meter
              label="Retune amount"
              value={retuneAmount}
              onChange={setRetuneAmount}
            />
            <Meter
              label="Retune speed"
              value={retuneSpeed}
              onChange={setRetuneSpeed}
              min={0.05}
              max={0.55}
            />
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-2xl text-[var(--ink)]">
              Key / auto-harmony
            </h2>
            <label className="block font-mono text-xs uppercase tracking-wider text-[var(--muted)]">
              Root
              <select
                className="mt-1 w-full rounded-md border border-[var(--ink)]/20 bg-[var(--paper)] px-3 py-2 font-mono text-sm text-[var(--ink)]"
                value={rootPc}
                onChange={(e) => setRootPc(Number(e.target.value))}
              >
                {NOTE_NAMES.map((n, i) => (
                  <option key={n} value={i}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-mono text-xs uppercase tracking-wider text-[var(--muted)]">
              Scale
              <select
                className="mt-1 w-full rounded-md border border-[var(--ink)]/20 bg-[var(--paper)] px-3 py-2 font-mono text-sm text-[var(--ink)]"
                value={scaleName}
                onChange={(e) =>
                  setScaleName(e.target.value as keyof typeof SCALES)
                }
              >
                {Object.keys(SCALES).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-mono text-xs uppercase tracking-wider text-[var(--muted)]">
              Harmony stack
              <select
                className="mt-1 w-full rounded-md border border-[var(--ink)]/20 bg-[var(--paper)] px-3 py-2 font-mono text-sm text-[var(--ink)]"
                value={voicing}
                onChange={(e) =>
                  setVoicing(e.target.value as HarmonyVoicing)
                }
                disabled={!autoHarmony}
              >
                {Object.keys(HARMONY_VOICINGS).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-3 font-mono text-xs uppercase tracking-wider text-[var(--muted)]">
              <input
                type="checkbox"
                className="size-4 accent-[var(--signal)]"
                checked={autoHarmony}
                onChange={(e) => setAutoHarmony(e.target.checked)}
              />
              Auto-harmony (follows your sung note)
            </label>

            <div className="rounded-md border border-[var(--ink)]/15 bg-[var(--paper)]/70 p-4 font-mono text-sm text-[var(--ink)]">
              <div>
                Detected: <strong>{status?.pitchName ?? "—"}</strong>
                {status?.pitchHz ? ` · ${status.pitchHz.toFixed(1)} Hz` : ""}
              </div>
              <div>
                Corrected →{" "}
                {status?.correctedMidi != null
                  ? midiToName(status.correctedMidi)
                  : "—"}
              </div>
              <div>
                Tonic →{" "}
                {status?.tonicMidi != null
                  ? midiToName(status.tonicMidi)
                  : "—"}
              </div>
              <div>
                Auto stack →{" "}
                {status?.heldMidi?.length
                  ? status.heldMidi.map(midiToName).join(" ")
                  : "—"}
              </div>
              <div className="mt-2 text-xs text-[var(--muted)]">
                base {status?.baseLatencyMs.toFixed(1) ?? "—"} ms · output{" "}
                {status?.outputLatencyMs.toFixed(1) ?? "—"} ms · clarity{" "}
                {((status?.clarity ?? 0) * 100).toFixed(0)}%
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-[var(--ink)]/10 pt-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="font-display text-xl text-[var(--ink)]">How to use</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              Hit <strong>715 CRΣΣKS preset</strong> (or set key/scale for your
              own song), then <strong>Enable mic &amp; start</strong>.
            </li>
            <li>
              Sing — Tuned + Tonic do the hard Autotune character; Auto-harmonies
              stay low and tight so it still reads as a cappella, not a keyboard
              pad.
            </li>
            <li>
              Use <strong>wired headphones</strong> to avoid feedback. Best in
              Chrome/Edge.
            </li>
            <li>
              On the record, Vernon’s MIDI into the Eventide is buried under the
              vocal — you hear Autotune air, not chords. Keep{" "}
              <strong>Auto-harmonies</strong> low for that feel; raise Choir /
              Sparse only if you want more stack.
            </li>
          </ol>
          <p className="mt-3 text-xs">
            Pitch shift: SoundTouchJS (MPL-2.0). Detection: pitchy / McLeod. For
            DAW Autotune/harmony plugins (AU/VST), see SnapTune, Flayr Tune,
            OpenVoxTuner, or ReMastered — separate from this browser stack and
            from KEYCHAIN.
          </p>
        </section>
      </div>
    </main>
  );
}

function Meter({
  label,
  value,
  onChange,
  min = 0,
  max = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label className="block">
      <div className="mb-1 flex justify-between font-mono text-xs uppercase tracking-wider text-[var(--muted)]">
        <span>{label}</span>
        <span>{value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={0.01}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--signal)]"
      />
    </label>
  );
}
