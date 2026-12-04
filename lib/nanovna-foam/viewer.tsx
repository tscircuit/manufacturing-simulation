import { BenchLink } from "../nanovna-foam/bench-link"
import { useEffect, useMemo, useRef, useState } from "react"
import { createBench, type BenchView, type FixtureView } from "./bench"
import {
  formatDb,
  materials,
  sweep,
  type MaterialId,
  type Termination,
} from "./model"
import { TracePlot, type Trace } from "./trace-plot"
import "./viewer.css"

const stages = [
  "Inspect fixture",
  "Calibrate CH0",
  "Capture bare metal",
  "Compare foam",
]
const standards = ["open", "short", "load"] as const
const standardNotes = [
  "Remove the holder and leave the sample entrance open. Select CAL → CALIBRATE → OPEN. The full wave returns at 0° phase.",
  "Fit a flush short at the same plane. Select SHORT. The full wave returns at 180° phase.",
  "Fit the 50 Ω load at the same plane. Select LOAD, then DONE and save the calibration. An ideal match returns no power.",
]
const materialIds = Object.keys(materials) as MaterialId[]
function Bench({ view }: { view: BenchView }) {
  const host = useRef<HTMLDivElement>(null)
  const bench = useRef<ReturnType<typeof createBench> | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!host.current) return
    try {
      const labels = Array.from(
        host.current.querySelectorAll<HTMLSpanElement>(".nv-pin"),
      )
      bench.current = createBench(host.current, labels)
    } catch {
      setError(true)
    }
    return () => {
      bench.current?.dispose()
      bench.current = null
    }
  }, [])
  useEffect(() => {
    bench.current?.update(view)
  }, [view])
  return (
    <div className="nv-scene-tools">
      <div
        className="nv-scene"
        ref={host}
        aria-label="Interactive 3D NanoVNA, coaxial fixture, center conductor, metal backing, and annular foam specimen"
      >
        {error ? (
          <p className="nv-no-gl">
            The 3D view needs WebGL. The procedure and modeled sweeps are
            available below.
          </p>
        ) : (
          <>
            <span className="nv-pin nv-pin-port">CH0</span>
            <span className="nv-pin">Sample plane</span>
            <span className="nv-pin nv-pin-coupon">
              {view.mode === "Exploded" && view.termination in materials
                ? "Foam sample"
                : "Foam offcut"}
            </span>
            <span className="nv-pin" hidden={view.mode !== "Exploded"}>
              Backplate
            </span>
          </>
        )}
      </div>
      <div className="nv-scene-footer">
        <span>
          {view.mode === "Exploded"
            ? "Exploded assembly · Sweep assumes closed fixture"
            : "Drag to orbit · Scroll to zoom"}
        </span>
        <button
          onClick={() => bench.current?.reset()}
          aria-label="Reset 3D view"
        >
          ↺ Reset view
        </button>
      </div>
    </div>
  )
}

export function FoamViewer() {
  const [stage, setStage] = useState(0)
  const [standard, setStandard] = useState(0)
  const [thickness, setThickness] = useState(28)
  const [material, setMaterial] = useState<MaterialId>("graphiteA")
  const [marker, setMarker] = useState(90)
  const [mode, setMode] = useState<FixtureView>("Cutaway")
  const [captured, setCaptured] = useState<MaterialId[]>([])
  const termination: Termination =
    stage === 1 ? standards[standard] : stage === 2 ? "metal" : material
  const trace = useMemo(
    () => sweep(termination, thickness),
    [termination, thickness],
  )
  const view = useMemo(
    () => ({ termination, thickness, mode, marker, trace }),
    [termination, thickness, mode, marker, trace],
  )
  const db = trace[marker - 30]
  const traceName =
    stage === 1
      ? ["Open standard", "Short standard", "50 Ω load"][standard]
      : stage === 2
        ? "Bare metal"
        : materials[material].name
  const traces = useMemo(() => {
    const list: Trace[] = []
    if (stage === 3) {
      list.push({
        name: "Bare metal",
        color: "#656f75",
        values: sweep("metal", thickness),
      })
      for (const id of captured.filter((id) => id !== material))
        list.push({
          name: materials[id].name,
          color: materials[id].color,
          values: sweep(id, thickness),
        })
    }
    list.push({
      name: traceName,
      color: stage === 1 || stage === 2 ? "#387571" : materials[material].color,
      values: trace,
    })
    return list
  }, [stage, captured, material, thickness, traceName, trace])
  function restart() {
    setStage(0)
    setStandard(0)
    setCaptured([])
  }
  const descriptions = [
    "Connect CH0 to the coaxial fixture. Set START to 30 MHz, STOP to 150 MHz and display S11 in log magnitude. CH1 stays unused.",
    standardNotes[standard],
    "Leave the holder empty and fit the metal backplate. Save this air-filled sweep as the reference at the chosen depth.",
    "Fit a ring snugly around the rod, flush with the backplate. Keep its thickness and the backing position fixed between samples.",
  ]
  const action =
    stage === 0
      ? "Begin calibration"
      : stage === 1
        ? "Record " + ["open", "short", "load"][standard]
        : stage === 2
          ? "Save metal reference"
          : captured.includes(material)
            ? "Sweep saved"
            : "Save sample sweep"
  function advance() {
    if (stage === 0) {
      setMode("Cutaway")
      setStage(1)
    } else if (stage === 1 && standard < 2) setStandard(standard + 1)
    else if (stage === 1) setStage(2)
    else if (stage === 2) setStage(3)
    else if (!captured.includes(material)) {
      setCaptured([...captured, material])
    }
  }
  return (
    <main className="nv">
      <header className="nv-top">
        <div className="nv-top-inner">
          <div className="nv-brand">
            <span className="nv-brand-icon" aria-hidden="true">
              ∿
            </span>{" "}
            Manufacturing simulation
          </div>
          <span className="nv-top-divider">/</span>
          <span>RF workbench</span>
          <BenchLink page="nanovna-foam-plates">Flat sample bench</BenchLink>
        </div>
      </header>
      <div className="nv-content">
        <div className="nv-heading">
          <div>
            <p className="nv-kicker">RF MATERIALS LAB</p>
            <h1>Foam characterization</h1>
            <p className="nv-subtitle">
              Measure a metal-backed foam sample with a NanoVNA.
            </p>
          </div>
          <div className="nv-band">
            <span className="nv-dot" />
            30–150 MHz
          </div>
        </div>
        <div className="nv-layout">
          <div className="nv-left">
            <section className="nv-viewport">
              <div className="nv-viewport-bar">
                <h2>Test bench</h2>
                <div className="nv-segment" aria-label="Fixture view">
                  {(["Cutaway", "Exterior", "Exploded"] as const).map((c) => (
                    <button
                      key={c}
                      disabled={c === "Exploded" && stage === 1}
                      aria-pressed={mode === c}
                      onClick={() => setMode(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <Bench view={view} />
            </section>
            <section className="nv-card nv-response">
              <div className="nv-section-head">
                <div>
                  <p className="nv-kicker">S11 · LOG MAGNITUDE (dB)</p>
                  <h2>Reflection sweep</h2>
                </div>
                <span className="nv-mode">
                  {stage === 0 ? "Model preview" : "Simulated"}
                </span>
              </div>
              <TracePlot
                traces={traces}
                marker={marker}
                setMarker={setMarker}
              />
              <div className="nv-readout">
                <label className="nv-marker">
                  Frequency marker <strong>{marker} MHz</strong>
                  <input
                    type="range"
                    min="30"
                    max="150"
                    step="1"
                    value={marker}
                    onChange={(e) => setMarker(+e.target.value)}
                  />
                </label>
                <div>
                  <span>S11 at marker</span>
                  <strong>
                    {formatDb(db)} <small>dB</small>
                  </strong>
                </div>
                <div>
                  <span>Power reflected</span>
                  <strong>
                    {(100 * 10 ** (db / 10)).toFixed(2)}
                    <small>%</small>
                  </strong>
                </div>
              </div>
            </section>
          </div>
          <aside className="nv-card nv-procedure">
            <p className="nv-kicker">GUIDED PROCEDURE</p>
            <h2>One-port measurement</h2>
            <ol className="nv-steps">
              {stages.map((title, i) => (
                <li
                  key={title}
                  className={i === stage ? "active" : i < stage ? "done" : ""}
                  aria-current={i === stage ? "step" : undefined}
                >
                  <span className="nv-step-number">
                    {i < stage ? "✓" : String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="nv-step-content">
                    <h3>{title}</h3>
                    {i === stage && (
                      <>
                        <p>{descriptions[i]}</p>
                        {stage === 0 && (
                          <>
                            <label className="nv-control">
                              Sample thickness <strong>{thickness} mm</strong>
                              <input
                                type="range"
                                min="5"
                                max="60"
                                value={thickness}
                                onChange={(e) => setThickness(+e.target.value)}
                              />
                            </label>
                            <div className="nv-fixture-spec">
                              50 Ω air line · 39 mm bore · 17 mm rod
                            </div>
                          </>
                        )}
                        {stage === 1 && (
                          <div className="nv-standards">
                            {standards.map((s, j) => (
                              <span
                                key={s}
                                className={j === standard ? "selected" : ""}
                              >
                                {j < standard ? "✓ " : ""}
                                {s.toUpperCase()}
                              </span>
                            ))}
                          </div>
                        )}
                        {stage === 3 && (
                          <>
                            <label className="nv-select-label">
                              Installed sample
                              <select
                                value={material}
                                onChange={(e) =>
                                  setMaterial(e.target.value as MaterialId)
                                }
                              >
                                {materialIds.map((id) => (
                                  <option key={id} value={id}>
                                    {materials[id].name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <div className="nv-fixture-spec">
                              Assumed εr {materials[material].epsilonR} · σ{" "}
                              {materials[material].sigma} S/m
                            </div>
                            <p className="nv-saved" aria-live="polite">
                              {captured.length
                                ? captured.length + " of 3 sample sweeps saved"
                                : "Reference saved · " +
                                  thickness +
                                  " mm holder"}
                            </p>
                          </>
                        )}
                        <button
                          className="nv-action"
                          onClick={advance}
                          disabled={stage === 3 && captured.includes(material)}
                        >
                          {action}
                          <span aria-hidden="true">
                            {stage === 3 && captured.includes(material)
                              ? "✓"
                              : "→"}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            {stage > 0 && (
              <button className="nv-restart" onClick={restart}>
                ↺ Restart procedure
              </button>
            )}
            <details className="nv-notes">
              <summary>Model & measurement notes</summary>
              <p>
                Curves predict a uniform, nonmagnetic ring in an ideal shorted
                coaxial line. A and B use assumed electrical properties. Actual
                graphite loading, gaps and fixture losses require physical
                measurements.
              </p>
              <p>
                For a real setup, calibrate with characterized standards at the
                sample entrance, or de-embed the adapter to that plane. Repeat
                each seating and compare differences with the measured
                repeatability. With negligible fixture losses, −3 dB means about
                half the power returns and −10 dB means one tenth returns.
              </p>
              <p>
                <a
                  href="https://nanorfe.com/nanovna-v2-user-manual.html"
                  target="_blank"
                  rel="noreferrer"
                >
                  NanoVNA calibration
                </a>{" "}
                ·{" "}
                <a
                  href="https://www.emcfastpass.com/wp-content/uploads/2016/02/Fair-RiteTile-Absorber.pdf#page=3"
                  target="_blank"
                  rel="noreferrer"
                >
                  39 mm fixture reference
                </a>
              </p>
            </details>
          </aside>
        </div>
      </div>
    </main>
  )
}
