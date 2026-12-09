import { emissionsPageLink } from "./page-link"
import { useEffect, useRef, useState } from "react"
import { FLOOR_PLAN } from "lib/layout/floor-plan"
import { createOfficeScene } from "./scene"
import {
  defaultSetup,
  operatingStages,
  recordColumns,
  stagesByBand,
  whipReadings,
  type Setup,
  type View,
} from "./plan"
import "./viewer.css"

const recordUrl =
  "data:text/csv;charset=utf-8," +
  encodeURIComponent(recordColumns.join(",") + "\r\n")
function linkedStage() {
  return (
    operatingStages.find((s) => "#" + s.id === window.location.hash)?.id ??
    "layout"
  )
}

function OfficeSurvey() {
  return (
    <section className="oe-survey">
      <h3>Measured office background</h3>
      <p>
        December 1 · Six stock-whip sweeps with the product absent. Each bar
        spans the lowest to highest receiver reading. The Tekbox run needs its
        own baseline.
      </p>
      <div
        className="oe-spectrum"
        aria-label="Range of receiver levels in six office sweeps"
      >
        <div className="oe-axis">
          <span>MHz</span>
          <span>−120</span>
          <span>−40 dBm</span>
        </div>
        {whipReadings.map(({ mhz, dbm }) => {
          const low = Math.min(...dbm),
            high = Math.max(...dbm)
          return (
            <div className="oe-reading" key={mhz}>
              <b>{mhz.toLocaleString("en-US")}</b>
              <div className="oe-track">
                <i
                  style={{
                    left: ((low + 120) / 80) * 100 + "%",
                    width: ((high - low) / 80) * 100 + "%",
                  }}
                />
              </div>
              <span>
                {Math.round(low)}…{Math.round(high)}
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function SceneView({
  setup,
  view,
  setView,
}: {
  setup: Setup
  view: View
  setView: (view: View) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const labels = useRef<HTMLDivElement>(null)
  const scene = useRef<ReturnType<typeof createOfficeScene> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!host.current || !labels.current) return
    try {
      scene.current = createOfficeScene(
        host.current,
        Array.from(labels.current.children) as HTMLElement[],
      )
    } catch (e) {
      console.error(e)
      setFailed(true)
    }
    return () => {
      scene.current?.dispose()
      scene.current = null
    }
  }, [])
  useEffect(() => {
    scene.current?.update(setup)
  }, [setup])
  useEffect(() => {
    scene.current?.frameCamera(view)
  }, [view, view === "Antenna" ? setup.height : null])
  return (
    <figure className="oe-figure">
      <div className="oe-viewport">
        <div
          className="oe-canvas"
          ref={host}
          role="img"
          aria-label="3D office arrangement with rotating motor table, 3 metre measurement path, antenna mast and cabled EMI receiver"
        />
        <div ref={labels} className="oe-tags" aria-hidden="true">
          <span className="oe-tag oe-dut">Motor assembly</span>
          <span className="oe-tag oe-ant">
            {setup.stage === "floor"
              ? "50 Ω load"
              : stagesByBand[setup.band].antenna}
          </span>
          <span className="oe-tag oe-rx">EMI receiver</span>
        </div>
        {failed && (
          <div className="oe-failed">
            The 3D view requires WebGL. The setup, controls and procedure are
            available below.
          </div>
        )}
        <div className="oe-location">
          <i />
          Unit 322
        </div>
        <div className="oe-views" role="group" aria-label="Camera">
          <span>View</span>
          {(["Layout", "Motor", "Antenna", "Receiver"] as const).map((v) => (
            <button
              key={v}
              aria-pressed={v === view}
              onClick={() => setView(v)}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <figcaption>
        <span>
          <i className="oe-cable-key" />
          Receive coax
        </span>
        <span>
          <i className="oe-distance-key" />3 m measurement path
        </span>
        <small>Drag to orbit · Scroll to zoom</small>
      </figcaption>
    </figure>
  )
}

export function OfficeEmissionsViewer() {
  const [setup, setSetup] = useState<Setup>(() => ({
    ...defaultSetup,
    stage: linkedStage(),
  }))
  const [view, setView] = useState<View>("Layout")
  const stage = operatingStages.find((s) => s.id === setup.stage)!
  const band = stagesByBand[setup.band]
  const patch = (change: Partial<Setup>) =>
    setSetup((previous) => ({ ...previous, ...change }))
  useEffect(() => {
    const sync = () => patch({ stage: linkedStage() })
    window.addEventListener("hashchange", sync)
    return () => window.removeEventListener("hashchange", sync)
  }, [])
  const nextStage = (next: Setup["stage"]) => {
    patch({ stage: next })
    window.history.replaceState(null, "", "#" + next)
  }
  return (
    <main className="oe-page">
      <div className="oe-shell">
        <header className="oe-heading">
          <div>
            <div className="oe-crumb">
              Manufacturing simulation <span>/</span> Unit 322
            </div>
            <h1>Office radiated emissions</h1>
          </div>
          <div className="oe-profile">
            <b>NEMA17 motor controller</b>
            <span>Proposed measurement site · Lab comparison at ~50 units</span>
            <a href={emissionsPageLink("office-bench")} target="_top">
              Set up the office bench with the tinySA ↗
            </a>
          </div>
        </header>
        <nav className="oe-stages" aria-label="Test sequence">
          {operatingStages.map((s, i) => (
            <button
              key={s.id}
              onClick={() => nextStage(s.id)}
              aria-current={s.id === stage.id ? "step" : undefined}
            >
              <small>{String(i + 1).padStart(2, "0")}</small>
              {s.label}
            </button>
          ))}
        </nav>
        <div className="oe-grid">
          <section className="oe-main">
            <SceneView setup={setup} view={view} setView={setView} />
            <section className="oe-instructions" aria-live="polite">
              <div className="oe-step-label">
                Step {operatingStages.indexOf(stage) + 1} of{" "}
                {operatingStages.length}
              </div>
              <h2>{stage.title}</h2>
              <p>{stage.instruction}</p>
              <div className="oe-note">
                <strong>Record</strong>
                <span>{stage.record}</span>
              </div>
              {stage.id === "ambient" && <OfficeSurvey />}
              {stage.id === "record" && (
                <div className="oe-record">
                  <p>
                    For each maximum, add antenna factor and cable loss to the
                    receiver level in dBµV, then subtract preamplifier gain.
                    Compare the field strength in dBµV/m with the applicable
                    detector limit. An unresolved or masked reading stays open.
                  </p>
                  <a
                    className="oe-download"
                    href={recordUrl}
                    download="office-radiated-test-record.csv"
                  >
                    Download blank test record ↓
                  </a>
                </div>
              )}
            </section>
          </section>
          <aside className="oe-sidebar" aria-label="Test setup">
            <h2>Test setup</h2>
            <fieldset>
              <legend>Measurement band</legend>
              <div className="oe-toggle">
                {(["lower", "upper"] as const).map((b) => (
                  <button
                    key={b}
                    aria-pressed={setup.band === b}
                    onClick={() => patch({ band: b })}
                  >
                    {stagesByBand[b].range}
                  </button>
                ))}
              </div>
            </fieldset>
            <dl className="oe-chain">
              <div>
                <dt>Antenna</dt>
                <dd>{band.antenna}</dd>
              </div>
              <div>
                <dt>Receiver</dt>
                <dd>Calibrated EMI receiver</dd>
              </div>
              <div>
                <dt>Detection</dt>
                <dd>{band.detector}</dd>
              </div>
              <div>
                <dt>Floor</dt>
                <dd>{band.support}</dd>
              </div>
            </dl>
            <fieldset>
              <legend>Polarization</legend>
              <div className="oe-toggle">
                {["Horizontal", "Vertical"].map((p, i) => (
                  <button
                    key={p}
                    aria-pressed={setup.vertical === !!i}
                    onClick={() => patch({ vertical: !!i })}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="oe-slider">
              Antenna height <output>{setup.height.toFixed(1)} m</output>
              <input
                aria-label="Antenna height"
                type="range"
                min="1"
                max="4"
                step=".1"
                value={setup.height}
                onChange={(e) => patch({ height: Number(e.target.value) })}
              />
            </label>
            <p
              className="oe-clearance"
              data-exceeds={setup.height >= FLOOR_PLAN.wallHeightM}
            >
              {setup.height >= FLOOR_PLAN.wallHeightM
                ? "Antenna center exceeds the modeled wall height. Verify overhead clearance."
                : "Model wall height 2.74 m. Measure overhead clearance for the 1–4 m scan."}
            </p>
            <label className="oe-slider">
              Turntable azimuth <output>{setup.azimuth}°</output>
              <input
                aria-label="Turntable azimuth"
                type="range"
                min="0"
                max="360"
                step="5"
                value={setup.azimuth}
                onChange={(e) => patch({ azimuth: Number(e.target.value) })}
              />
            </label>
            <label className="oe-check">
              <input
                type="checkbox"
                checked={setup.shield}
                onChange={(e) => patch({ shield: e.target.checked })}
              />
              Model window shielding
            </label>
            {setup.shield && (
              <p className="oe-clearance">
                Conductive panels cover one window section. Measure the change
                in ambient and site response before adopting them.
              </p>
            )}
          </aside>
        </div>
        <details className="oe-method">
          <summary>Scope and measurement method</summary>
          <div>
            <section>
              <h3>Production profile</h3>
              <p>
                BOOTSEL is excluded. The 5 GHz endpoint assumes the highest
                active oscillator in production is in the 500–1,000 MHz range.
                Record both PLLs for the shipped 150 MHz CPU configuration. The
                earlier low-VCO build uses 750/768 MHz PLLs with a 125 MHz CPU.
              </p>
            </section>
            <section>
              <h3>Office site and instruments</h3>
              <p>
                The room shell comes from the Unit 322 floor plan. Placement,
                mast travel, ground plane, absorber and optional shielding are
                proposed. Retain site attenuation below 1 GHz and site
                validation above 1 GHz, receiver calibration, antenna factors
                and cable losses. Use the tinySA for scouting; above 1 GHz its
                850 kHz filter falls short of the 1 MHz measurement bandwidth.
              </p>
            </section>
            <section>
              <h3>Evidence for each unit type</h3>
              <p>
                The simulation models geometry and switching. Product emissions,
                site validation and lab correlation require physical
                measurements. A blank trace alone cannot establish the product’s
                margin.
              </p>
              <a href={emissionsPageLink("calibration")} target="_top">
                Receiver calibration bench ↗
              </a>
            </section>
          </div>
          <footer>
            <a
              href="https://www.ecfr.gov/current/title-47/section-15.31"
              target="_blank"
              rel="noreferrer"
            >
              Test method
            </a>
            <a
              href="https://www.ecfr.gov/current/title-47/section-15.33"
              target="_blank"
              rel="noreferrer"
            >
              Frequency range
            </a>
            <a
              href="https://www.ecfr.gov/current/title-47/section-15.35"
              target="_blank"
              rel="noreferrer"
            >
              Detectors
            </a>
            <a
              href="https://www.ecfr.gov/current/title-47/section-2.948"
              target="_blank"
              rel="noreferrer"
            >
              Site validation
            </a>
            <a
              href="https://www.ecfr.gov/current/title-47/section-15.109"
              target="_blank"
              rel="noreferrer"
            >
              Field limits
            </a>
          </footer>
        </details>
      </div>
    </main>
  )
}
