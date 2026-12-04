import { BenchLink } from "../nanovna-foam/bench-link"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  frequencies,
  materials,
  formatDb,
  type MaterialId,
} from "../nanovna-foam/model"
import { TracePlot, type Trace } from "../nanovna-foam/trace-plot"
import { createPlateBench, type PlateBenchState, type PlateView } from "./bench"
import { plateResponse } from "./model"
import "../nanovna-foam/viewer.css"
import "./viewer.css"

const labels = {
  Layers: ["Upper copper face", "3 mm foam slice", "Lower copper face"],
  Assembled: ["NanoVNA CH0", "Screw terminals", "Closed plates"],
  Wiring: ["Center → upper foil", "Shield → lower foil", "SMA cable end"],
}
const sampleIds = Object.keys(materials) as MaterialId[]
type Capture = { material: MaterialId; gap: number }
function displayMs(value: number) {
  return value.toFixed(value < 1 ? 3 : 2)
}

function Bench({
  state,
  setView,
}: {
  state: PlateBenchState
  setView: (view: PlateView) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const bench = useRef<ReturnType<typeof createPlateBench> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!host.current) return
    try {
      const pins = Array.from(
        host.current.querySelectorAll<HTMLElement>(".plate-pin"),
      )
      bench.current = createPlateBench(host.current, pins)
    } catch {
      setFailed(true)
    }
    return () => {
      bench.current?.dispose()
      bench.current = null
    }
  }, [])
  useEffect(() => {
    bench.current?.update(state)
  }, [state])
  const parts = labels[state.view]
  return (
    <section className="nv-viewport plate-viewport">
      <div className="nv-viewport-bar">
        <h2>Test bench</h2>
        <div className="nv-segment" role="group" aria-label="Bench view">
          {(["Layers", "Assembled", "Wiring"] as const).map((view) => (
            <button
              key={view}
              aria-pressed={state.view === view}
              onClick={() => setView(view)}
            >
              {view}
            </button>
          ))}
        </div>
      </div>
      <div
        className="nv-scene plate-scene"
        data-view={state.view}
        ref={host}
        aria-label="3D NanoVNA and square copper electrodes on a tabletop"
      >
        {failed ? (
          <p className="nv-no-gl">
            WebGL is unavailable. The connections and layer order are listed
            below.
          </p>
        ) : (
          parts.map((part, i) => (
            <span className="plate-pin" key={i} aria-hidden="true">
              <i />
              <b>{i + 1}</b>
            </span>
          ))
        )}
      </div>
      <ol className="plate-key" aria-label="Parts shown">
        {parts.map((part, i) => (
          <li key={part}>
            <span>{i + 1}</span>
            {part}
          </li>
        ))}
      </ol>
      <div className="nv-scene-footer">
        <span>
          {state.view === "Layers"
            ? "Exploded view · Sweeps use closed plates"
            : "Drag to orbit · Scroll to zoom"}
        </span>
        <button onClick={() => bench.current?.reset()}>Reset view</button>
      </div>
    </section>
  )
}

export function PlateViewer() {
  const [view, setView] = useState<PlateView>("Layers")
  const [material, setMaterial] = useState<MaterialId>("plain")
  const [gap, setGap] = useState(0)
  const [marker, setMarker] = useState(90)
  const [quantity, setQuantity] = useState<"S11" | "Conductance">("Conductance")
  const [captures, setCaptures] = useState<Capture[]>([])
  const points = useMemo(
    () => frequencies.map((f) => plateResponse(material, f, gap)),
    [material, gap],
  )
  const baseline = useMemo(
    () => frequencies.map((f) => plateResponse("plain", f)),
    [],
  )
  const dbTrace = useMemo(() => points.map((p) => p.db), [points])
  const state = useMemo(
    () => ({ view, material, marker, trace: dbTrace }),
    [view, material, marker, dbTrace],
  )
  const at = points[marker - 30]
  const field = quantity === "Conductance" ? "conductanceMs" : "db"
  const traces: Trace[] = [
    {
      name: materials[material].name,
      color: material === "plain" ? "#236c68" : materials[material].color,
      values: points.map((p) => p[field]),
    },
  ]
  if (material !== "plain" || gap !== 0)
    traces.unshift({
      name: "Plain · full contact",
      color: "#78827e",
      values: baseline.map((p) => p[field]),
    })
  const count = captures.filter((c) => c.material === material).length
  function record() {
    if (count >= 3) return
    setCaptures([...captures, { material, gap }])
    setView("Assembled")
  }
  return (
    <main className="nv plate-page">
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
          <BenchLink page="nanovna-foam">Coaxial bench</BenchLink>
        </div>
      </header>
      <div className="nv-content">
        <div className="nv-heading">
          <div>
            <h1>Parallel-plate foam test</h1>
            <p className="nv-subtitle">
              Compare flat foam samples between two copper electrodes on your
              desk.
            </p>
          </div>
          <span className="nv-band">
            <span className="nv-dot" />
            30–150 MHz
          </span>
        </div>
        <div className="nv-layout">
          <div className="nv-left">
            <Bench state={state} setView={setView} />
            <section className="nv-card nv-response">
              <div className="nv-section-head">
                <div>
                  <p className="nv-kicker">
                    MODELED SWEEP · {quantity === "S11" ? "dB" : "mS"}
                  </p>
                  <h2>
                    {quantity === "S11"
                      ? "CH0 reflection"
                      : "Through-thickness conductance"}
                  </h2>
                </div>
                <div
                  className="nv-segment"
                  role="group"
                  aria-label="Plot quantity"
                >
                  {(["Conductance", "S11"] as const).map((q) => (
                    <button
                      key={q}
                      aria-pressed={quantity === q}
                      onClick={() => setQuantity(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
              <TracePlot
                traces={traces}
                marker={marker}
                setMarker={setMarker}
                quantity={quantity}
              />
              <div className="nv-readout">
                <label className="nv-marker">
                  Frequency marker<strong>{marker} MHz</strong>
                  <input
                    aria-label="Frequency marker"
                    type="range"
                    min="30"
                    max="150"
                    value={marker}
                    onChange={(e) => setMarker(+e.target.value)}
                  />
                </label>
                <div>
                  <span>Conductance</span>
                  <strong>
                    {displayMs(at.conductanceMs)} <small>mS</small>
                  </strong>
                </div>
                <div>
                  <span>S11 magnitude</span>
                  <strong>
                    {formatDb(at.db)} <small>dB</small>
                  </strong>
                </div>
              </div>
              <p className="plate-result-note">
                A larger conductance means more power dissipates at the same
                plate voltage. Predicting wall reflectivity requires a separate
                measurement.
              </p>
            </section>
          </div>
          <aside className="nv-card plate-controls">
            <h2>Sample setup</h2>
            <label className="nv-select-label">
              Installed sample
              <select
                value={material}
                onChange={(e) => {
                  setMaterial(e.target.value as MaterialId)
                  setGap(0)
                }}
              >
                {sampleIds.map((id) => (
                  <option key={id} value={id}>
                    {materials[id].name}
                  </option>
                ))}
              </select>
            </label>
            <p className="plate-properties">
              Assumed εᵣ {materials[material].epsilonR} · σ{" "}
              {materials[material].sigma} S/m
            </p>
            <label className="nv-control">
              Contact air gap<strong>{gap} µm</strong>
              <input
                aria-label="Contact air gap"
                type="range"
                min="0"
                max="100"
                step="5"
                value={gap}
                onChange={(e) => setGap(+e.target.value)}
              />
            </label>
            <p className="plate-help">
              Vary the gap to explore imperfect contact when you reseat a slice.
              The spacers hold the plates 3 mm apart.
            </p>
            <button
              className="nv-action"
              disabled={count === 3}
              onClick={record}
            >
              {count === 3
                ? "Three seatings saved"
                : "Save seating " + (count + 1) + " of 3"}{" "}
              <span aria-hidden="true">→</span>
            </button>
            <h3>At the bench</h3>
            <ol className="plate-instructions">
              <li>
                <strong>Calibrate at the cable end.</strong> Set CH0 to 30–150
                MHz. Record open, short and 50 Ω load before attaching the
                screw-terminal adapter.
              </li>
              <li>
                <strong>Make the sandwich.</strong> Put 3-inch copper squares on
                rigid plastic, foil facing inward. Connect one short tab per
                terminal. Place the foam between the faces and plastic spacers
                just outside the foil.
              </li>
              <li>
                <strong>Swap equal-size slices.</strong> Start with plain foam.
                Save complex S11, remove and reseat each slice three times, then
                compare the spread at the same frequency.
              </li>
            </ol>
            <details className="nv-notes">
              <summary>Model and parts</summary>
              <p>
                The ideal parallel-plate model uses Y = (σ + jωε)A/d and a 50 Ω
                port. Conductance is the real part of (1 − S11) / [50(1 + S11)].
                With constant σ and full contact the conductance curve is flat.
                An optional series air layer displaces the same thickness of
                foam.
              </p>
              <p>
                Every sweep assumes closed plates. Conductivity and permittivity
                are examples. Cable-end calibration leaves the adapter and tabs
                in the real reading. The model omits their impedance, edge
                fields and contact resistance. Identical settings reproduce the
                same ideal sweep.
              </p>
              <p>
                This test screens bulk-mixed foam through its thickness. Surface
                coatings can conduct along the sheet.
              </p>
              <p>
                <a href="https://atlas-scientific.com/connectors/sma-screw-terminal/">
                  SMA screw-terminal adapter
                </a>{" "}
                ·{" "}
                <a href="https://www.keysight.com/content/dam/keysight/en/doc/ungate/technical-overviews/5992-0263.pdf#page=19">
                  Parallel-plate method
                </a>
              </p>
            </details>
          </aside>
        </div>
        {captures.length > 0 && (
          <section className="nv-card plate-log">
            <div className="nv-section-head">
              <div>
                <p className="nv-kicker">AT {marker} MHz</p>
                <h2>Saved seatings</h2>
              </div>
              <button className="nv-restart" onClick={() => setCaptures([])}>
                Clear readings
              </button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Sample</th>
                  <th>Seating</th>
                  <th>Air gap</th>
                  <th>Conductance</th>
                  <th>Complex S11</th>
                </tr>
              </thead>
              <tbody>
                {sampleIds.flatMap((id) =>
                  captures
                    .filter((c) => c.material === id)
                    .map((c, i) => {
                      const reading = plateResponse(id, marker, c.gap)
                      return (
                        <tr key={id + i}>
                          <td>{materials[id].name}</td>
                          <td>{i + 1}</td>
                          <td>{c.gap} µm</td>
                          <td>{displayMs(reading.conductanceMs)} mS</td>
                          <td>
                            {reading.real.toFixed(3)}{" "}
                            {reading.imag < 0 ? "−" : "+"} j
                            {Math.abs(reading.imag).toFixed(3)}
                          </td>
                        </tr>
                      )
                    }),
                )}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </main>
  )
}
