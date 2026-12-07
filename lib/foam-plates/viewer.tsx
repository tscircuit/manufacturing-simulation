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
import { exampleOverlap, plateResponse, SAMPLE_SIDE_MM } from "./model"
import "../nanovna-foam/viewer.css"
import "./viewer.css"

const labels = {
  Layers: ["FR-1 · copper down", "8 mm foam", "FR-1 · copper up"],
  Assembled: ["NanoVNA Port 1", "Clip lead", "Closed plates"],
  Wiring: [
    "Center → upper copper",
    "Shield → lower copper",
    "Coax splits to clips",
  ],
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
        aria-label="3D NanoVNA and single-sided copper-clad FR-1 boards on a tabletop"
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
  const [overlap, setOverlap] = useState(exampleOverlap)
  const points = useMemo(
    () => frequencies.map((f) => plateResponse(material, f, gap, overlap)),
    [material, gap, overlap],
  )
  const baseline = useMemo(
    () => frequencies.map((f) => plateResponse("plain", f, 0, overlap)),
    [overlap],
  )
  const dbTrace = useMemo(() => points.map((p) => p.db), [points])
  const state = useMemo(
    () => ({ view, material, marker, trace: dbTrace, overlap }),
    [view, material, marker, dbTrace, overlap],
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
              Compare 8 mm foam samples between two single-sided FR-1 boards.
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
                      ? "Port 1 reflection"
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
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const data = new FormData(event.currentTarget)
                setOverlap({
                  width: Number(data.get("width")),
                  length: Number(data.get("length")),
                })
              }}
            >
              <fieldset
                className="plate-geometry"
                disabled={captures.length > 0}
              >
                <legend>Copper overlap</legend>
                <div>
                  <label>
                    Width (mm)
                    <input
                      type="number"
                      name="width"
                      required
                      min="1"
                      max="300"
                      step="any"
                      defaultValue={exampleOverlap.width}
                    />
                  </label>
                  <label>
                    Length (mm)
                    <input
                      type="number"
                      name="length"
                      required
                      min="1"
                      max="300"
                      step="any"
                      defaultValue={exampleOverlap.length}
                    />
                  </label>
                  <button type="submit">Apply</button>
                </div>
              </fieldset>
            </form>
            <p className="plate-help">
              Measuring {overlap.width} × {overlap.length} mm at 8 mm spacing.{" "}
              {captures.length
                ? "Clear the saved seatings to change the overlap."
                : "Enter the rectangle where copper faces copper. The starting size matches the mold."}
              {(overlap.width > SAMPLE_SIDE_MM ||
                overlap.length > SAMPLE_SIDE_MM) &&
                " The model fills the area around the centered 76.2 mm square with air."}
            </p>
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
              The modeled copper faces stay 8 mm apart.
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
                <strong>Set up Port 1.</strong> Sweep 30–150 MHz. Calibrate
                open, short and 50 Ω load at the SMA connection where the clip
                lead will attach. Connect the lead and keep its shape fixed for
                all readings.
              </li>
              <li>
                <strong>Face the copper inward.</strong> Offset the FR-1 boards
                to expose one copper lip on each. Clip the SMA center lead to
                the upper lip and the shield lead to the lower lip. Check the
                leads with a continuity meter. Measure the copper overlap.
              </li>
              <li>
                <strong>Compare at 8 mm.</strong> Center the cured square and
                bring both faces into light contact. Trim overhanging foam if it
                obstructs a clip. Mark the board positions. For an air
                reference, hold the same gap with insulating stops outside the
                overlap. Save complex S11 for air, plain foam and graphite foam.
                Reseat each foam three times to check the spread.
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
                are examples. Calibration at the SMA leaves the clip cable and
                jaws in the real reading. Lead inductance, stray capacitance,
                edge fields and contact resistance can shift the measured
                response. Identical settings reproduce the same ideal sweep.
              </p>
              <p>
                This test screens bulk-mixed foam through its thickness. Surface
                coatings can conduct along the sheet.
              </p>
              <p>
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
                      const reading = plateResponse(id, marker, c.gap, overlap)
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
