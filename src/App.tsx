import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CreeksEngine, type CreeksStatus } from "./lib/engine";
import { NOTE_NAMES, SCALES, midiToName } from "./lib/music";
import { cn } from "./lib/cn";

const KEYBOARD_START = 48; // C3
const KEYBOARD_COUNT = 25; // two octaves + C

type MidiPort = { id: string; name: string };

export default function App() {
  const engineRef = useRef<CreeksEngine | null>(null);
  const [status, setStatus] = useState<CreeksStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [dry, setDry] = useState(0.35);
  const [tuned, setTuned] = useState(0.7);
  const [harmony, setHarmony] = useState(0.55);
  const [tonicAmount, setTonicAmount] = useState(0.35);
  const [retuneAmount, setRetuneAmount] = useState(0.85);
  const [retuneSpeed, setRetuneSpeed] = useState(0.22);
  const [rootPc, setRootPc] = useState(0);
  const [scaleName, setScaleName] =
    useState<keyof typeof SCALES>("Minor");
  const [midiPorts, setMidiPorts] = useState<MidiPort[]>([]);
  const [midiId, setMidiId] = useState("");
  const [midiMsg, setMidiMsg] = useState(
    "On-screen keys work everywhere. Web MIDI needs Chrome/Edge.",
  );
  const heldLocal = useRef(new Set<number>());
  const midiAccessRef = useRef<MIDIAccess | null>(null);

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
  ]);

  const syncHeld = () => {
    engineRef.current?.setHeldMidi(heldLocal.current);
  };

  const wireMidi = useCallback((access: MIDIAccess, id: string) => {
    for (const input of access.inputs.values()) {
      input.onmidimessage = null;
    }
    const input = [...access.inputs.values()].find((i) => i.id === id);
    if (!input) return;
    input.onmidimessage = (ev) => {
      const data = ev.data;
      if (!data || data.length < 2) return;
      const cmd = data[0]! & 0xf0;
      const note = data[1]!;
      const vel = data[2] ?? 0;
      if (cmd === 0x90 && vel > 0) {
        heldLocal.current.add(note);
        engineRef.current?.noteOn(note);
      } else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) {
        heldLocal.current.delete(note);
        engineRef.current?.noteOff(note);
      }
      syncHeld();
    };
  }, []);

  const connectMidi = async () => {
    if (!navigator.requestMIDIAccess) {
      setMidiMsg(
        "This browser has no Web MIDI — use the on-screen keyboard (or Chrome on Mac/Android).",
      );
      return;
    }
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      midiAccessRef.current = access;
      const inputs = [...access.inputs.values()];
      setMidiPorts(inputs.map((i) => ({ id: i.id, name: i.name || i.id })));
      const pick = inputs[0];
      setMidiId(pick?.id || "");
      wireMidi(access, pick?.id || "");
      setMidiMsg(
        inputs.length
          ? `MIDI ready — ${inputs.length} input(s). Hold chords while you sing.`
          : "No MIDI inputs. Plug a keyboard or use on-screen keys.",
      );
    } catch (err) {
      setMidiMsg(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    if (!midiAccessRef.current || !midiId) return;
    wireMidi(midiAccessRef.current, midiId);
  }, [midiId, wireMidi]);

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

  const keys = useMemo(
    () => Array.from({ length: KEYBOARD_COUNT }, (_, i) => KEYBOARD_START + i),
    [],
  );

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
            Pitch + MIDI harmony + dry blend for stage — inspired by the{" "}
            <em>715 – CRΣΣKS</em> path (Auto-Tune character + played harmonies),
            not a robot vocoder.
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
              label="MIDI harmonies"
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
              Key / scale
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
                Held:{" "}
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

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl text-[var(--ink)]">
              Harmony keyboard
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => void connectMidi()}
              >
                Connect MIDI
              </button>
              <select
                className="rounded-md border border-[var(--ink)]/20 bg-[var(--paper)] px-3 py-2 font-mono text-xs"
                value={midiId}
                onChange={(e) => setMidiId(e.target.value)}
                disabled={!midiPorts.length}
              >
                {!midiPorts.length && <option value="">No ports</option>}
                {midiPorts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="font-mono text-xs text-[var(--muted)]">{midiMsg}</p>
          <div className="flex flex-wrap gap-1">
            {keys.map((midi) => {
              const pc = midi % 12;
              const black = [1, 3, 6, 8, 10].includes(pc);
              const on = status?.heldMidi.includes(midi);
              return (
                <button
                  key={midi}
                  type="button"
                  className={cn(
                    "h-16 min-w-[2.1rem] flex-1 rounded-md border font-mono text-[10px] transition sm:min-w-[2.4rem]",
                    black
                      ? "border-[var(--ink)]/40 bg-[var(--ink)]/90 text-[var(--paper)]"
                      : "border-[var(--ink)]/20 bg-[var(--paper)] text-[var(--ink)]",
                    on && "ring-2 ring-[var(--signal)]",
                  )}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    (e.target as HTMLElement).setPointerCapture(e.pointerId);
                    heldLocal.current.add(midi);
                    engineRef.current?.noteOn(midi);
                    syncHeld();
                  }}
                  onPointerUp={(e) => {
                    heldLocal.current.delete(midi);
                    engineRef.current?.noteOff(midi);
                    syncHeld();
                    try {
                      (e.target as HTMLElement).releasePointerCapture(
                        e.pointerId,
                      );
                    } catch {
                      /* ignore */
                    }
                  }}
                  onPointerCancel={() => {
                    heldLocal.current.delete(midi);
                    engineRef.current?.noteOff(midi);
                    syncHeld();
                  }}
                >
                  {midiToName(midi)}
                </button>
              );
            })}
          </div>
        </section>

        <section className="border-t border-[var(--ink)]/10 pt-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="font-display text-xl text-[var(--ink)]">Stage notes</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              Best on <strong>Chrome/Edge</strong> — MacBook Pro M1 and OnePlus 9
              work well. iPhone / iPad Safari: mic works; Web MIDI usually does
              not — use the on-screen keys (or a laptop for MIDI).
            </li>
            <li>
              Use <strong>wired headphones</strong> or IEMs while monitoring to
              avoid feedback; send CREEKS stereo/mono out to FOH.
            </li>
            <li>
              Hold a chord on the keyboard while you sing — harmonies track your
              pitch onto those MIDI notes. Dry keeps your natural air; Tuned is
              the soft Autotune; Tonic is the hard Messina-style snap.
            </li>
            <li>
              Target &lt;45&nbsp;ms estimated round-trip. Close tabs, prefer USB
              audio interfaces over Bluetooth.
            </li>
          </ol>
          <p className="mt-3 text-xs">
            Pitch shift: SoundTouchJS (MPL-2.0). Detection: pitchy / McLeod.
            Architecture mirrors the public Messina description (soft tune +
            tonic + MIDI harmonies + dry blend) — not Antares/Eventide.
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
