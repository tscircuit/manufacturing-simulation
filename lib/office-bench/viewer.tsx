import { useEffect, useRef, useState } from "react"
import {
  bands,
  blankLog,
  cameras,
  initialGeometry,
  stageFromHash,
  stages,
  type BenchView,
  type Geometry,
  type Stage,
} from "./plan"
import { createBenchScene } from "./scene"
import "./viewer.css"

const pins = [
  ["bench", "NEMA17 fixture"],
  ["antenna", "Tekbox TBMA1B"],
  ["receiver", "tinySA RF input"],
  ["measure", "3.00 m · edge to center"],
  ["edge", "System boundary"],
  ["charger", "PD adapter"],
  ["laptop", "Laptop · DATA"],
  ["meter", "FNB58 · IN / OUT"],
  ["input", "IN · from charger"],
  ["output", "OUT · to PWR"],
  ["data", "DATA"],
  ["power", "PWR"],
  ["window", "West windows"],
  ["entry", "Office entry"],
] as const

function SceneView({
  stage,
  geometry,
  view,
  onView,
}: {
  stage: Stage
  geometry: Geometry
  view: BenchView
  onView: (v: BenchView) => void
}) {
  const host = useRef<HTMLDivElement>(null),
    labels = useRef<HTMLDivElement>(null)
  const api = useRef<ReturnType<typeof createBenchScene> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!host.current || !labels.current) return
    try {
      api.current = createBenchScene(host.current, labels.current)
    } catch (e) {
      console.error(e)
      setFailed(true)
    }
    return () => {
      api.current?.dispose()
      api.current = null
    }
  }, [])
  useEffect(() => {
    api.current?.set(stage, geometry)
  }, [stage, geometry])
  useEffect(() => {
    api.current?.frame(view)
  }, [view])
  return (
    <figure className="nb-figure">
      <div className="nb-view-header">
        <span>Inspect</span>
        <div role="group" aria-label="Camera views">
          {cameras
            .filter((v) => v !== "PD meter" || stage.wiring === "meter")
            .map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={v === view}
                onClick={() => {
                  onView(v)
                  api.current?.frame(v)
                }}
              >
                {v}
              </button>
            ))}
        </div>
      </div>
      <div className="nb-world">
        <div
          className="nb-canvas"
          ref={host}
          role="img"
          aria-label={
            "Interactive office model. " + stage.title + ". Camera: " + view
          }
        />
        <div className="nb-label-layer" ref={labels} aria-hidden="true">
          {pins.map(([id, text]) => (
            <span className="nb-pin" key={id} data-pin={id} hidden>
              <i />
              <b>
                {stage.wiring === "unplugged" &&
                (id === "data" || id === "power")
                  ? text + " unplugged"
                  : text}
              </b>
            </span>
          ))}
        </div>
        <div className="nb-world-id">
          Unit 322 <span> / </span> {view}
        </div>
        {failed && (
          <p className="nb-webgl">
            Enable WebGL to inspect the model. The equipment list, connections
            and procedure are available on this page.
          </p>
        )}
      </div>
      <figcaption>
        <span>
          <i className="nb-data" />
          USB data
        </span>
        <span>
          <i className="nb-power" />
          USB-PD power
        </span>
        <span>
          <i className="nb-coax" />
          50 Ω coax
        </span>
        <small>Drag to orbit · Scroll or pinch to zoom</small>
      </figcaption>
    </figure>
  )
}

export function OfficeBenchViewer() {
  const first = () => stageFromHash(window.location.hash)
  const [stage, setStage] = useState<Stage>(first)
  const [view, setView] = useState<BenchView>(() => first().view)
  const [geometry, setGeometry] = useState<Geometry>({ ...initialGeometry })
  const index = stages.indexOf(stage)
  function navigate(next: Stage) {
    setStage(next)
    setView(next.view)
    if (window.location.hash !== "#" + next.id) window.location.hash = next.id
  }
  useEffect(() => {
    const sync = () => {
      const next = stageFromHash(window.location.hash)
      setStage(next)
      setView(next.view)
    }
    window.addEventListener("hashchange", sync)
    return () => window.removeEventListener("hashchange", sync)
  }, [])
  const patch = (part: Partial<Geometry>) =>
    setGeometry((x) => ({ ...x, ...part }))
  return (
    <main className="nb-page">
      <div className="nb-shell">
        <header className="nb-header">
          <div>
            <p className="nb-crumb">
              Manufacturing simulation <span>/</span> Unit 322
            </p>
            <h1>NEMA17 emissions bench</h1>
          </div>
          <p>
            Office setup for the integrated USB-PD motor
            <br />
            <span>Tekbox TBMA1B · tinySA Ultra+ ZS407 · FNIRSI FNB58</span>
          </p>
        </header>
        <nav className="nb-stages" aria-label="Bench procedure">
          {stages.map((s, i) => (
            <a
              key={s.id}
              href={"#" + s.id}
              aria-current={s.id === stage.id ? "step" : undefined}
              onClick={(e) => {
                e.preventDefault()
                navigate(s)
              }}
            >
              <small>{String(i + 1).padStart(2, "0")}</small>
              {s.label}
            </a>
          ))}
        </nav>
        <div className="nb-grid">
          <SceneView
            stage={stage}
            geometry={geometry}
            view={view}
            onView={setView}
          />
          <aside className="nb-step" aria-label="Current setup step">
            <div aria-live="polite">
              <span className="nb-step-kicker">
                Step {index + 1} of {stages.length}
              </span>
              <h2>{stage.title}</h2>
              {stage.actions.map((a) => (
                <p key={a}>{a}</p>
              ))}
              <div className="nb-note">
                <strong>Record</strong>
                <p>{stage.record}</p>
              </div>
            </div>
            {stage.id === "record" && (
              <a
                className="nb-download"
                href={blankLog}
                download="nema17-office-observations.csv"
              >
                Download blank measurement log ↓
              </a>
            )}
            <div className="nb-pages">
              <button
                disabled={index === 0}
                onClick={() => navigate(stages[index - 1])}
              >
                ← Previous
              </button>
              <button
                onClick={() =>
                  navigate(
                    index === stages.length - 1 ? stages[0] : stages[index + 1],
                  )
                }
              >
                {index === stages.length - 1 ? "Back to layout" : "Next step"} →
              </button>
            </div>
          </aside>
          <section className="nb-controls" aria-label="Measurement geometry">
            <div>
              <h2>Measurement geometry</h2>
              <p>
                Modeled wall height 2.74 m. Measure the actual overhead
                clearance and limit mast travel accordingly.
              </p>
            </div>
            <div className="nb-controls-row">
              <fieldset>
                <legend>Polarization</legend>
                <div className="nb-toggle">
                  {["Horizontal", "Vertical"].map((p, i) => (
                    <button
                      key={p}
                      aria-pressed={geometry.vertical === Boolean(i)}
                      onClick={() => patch({ vertical: Boolean(i) })}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend>System azimuth</legend>
                <div className="nb-toggle">
                  {[0, 90, 180, 270].map((a) => (
                    <button
                      key={a}
                      aria-pressed={geometry.azimuth === a}
                      onClick={() => patch({ azimuth: a })}
                    >
                      {a}°
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="nb-height">
                Antenna center <output>{geometry.height.toFixed(1)} m</output>
                <input
                  type="range"
                  aria-label="Antenna center height"
                  min="1"
                  max="2.4"
                  step=".1"
                  value={geometry.height}
                  onChange={(e) => patch({ height: Number(e.target.value) })}
                />
              </label>
            </div>
          </section>
          <section className="nb-rx" aria-label="Sweep settings">
            <label>
              tinySA sweep band
              <select
                aria-label="Sweep band"
                value={geometry.band}
                onChange={(e) =>
                  patch({ band: e.target.value as Geometry["band"] })
                }
              >
                {bands.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </label>
            <p>
              Peak / max hold.{" "}
              {bands.indexOf(geometry.band) < 2
                ? "Aim for 100–120 kHz RBW."
                : "Select the widest suitable available RBW near 1 MHz."}{" "}
              Log the actual bandwidth. Match settings and frequency grids for
              off/on comparisons.
            </p>
          </section>
        </div>
        <details className="nb-details">
          <summary>Equipment, wiring and measurement coverage</summary>
          <div className="nb-detail-grid">
            <section>
              <h3>Bring to the lane</h3>
              <p>
                Black integrated motor, nonconductive support and fixture, host
                laptop, data-capable USB lead, intended PD adapter and leads,
                FNB58, measuring tape, nonconductive antenna support, TBMA1B, 50
                Ω N-to-SMA receive coax, charged tinySA and microSD.
              </p>
            </section>
            <section>
              <h3>Trace the connections</h3>
              <p>
                Host → DATA. For DC readings, adapter → IN → FNB58 → OUT → PWR.
                For RF scans, adapter → PWR. For background, disconnect both
                leads at the motor. Antenna N → coax → tinySA RF. Keep the
                tinySA on battery.
              </p>
            </section>
            <section>
              <h3>Scope of the office run</h3>
              <p>
                Proposed positions use the repository’s office floor plan. The
                model illustrates setup and motion. Save actual RF data on the
                bench. Store out-of-band radiated coverage and AC-line conducted
                measurements as open until supported by appropriate test data.
              </p>
              <div className="nb-sources">
                <a href="https://www.tekbox.com/product/TBMA1B_Manual.pdf">
                  Antenna manual
                </a>{" "}
                ·{" "}
                <a href="https://www.ecfr.gov/current/title-47/section-15.33">
                  Radiated range
                </a>{" "}
                ·{" "}
                <a href="https://www.ecfr.gov/current/title-47/section-15.107">
                  AC-line method
                </a>
              </div>
            </section>
          </div>
        </details>
      </div>
    </main>
  )
}
