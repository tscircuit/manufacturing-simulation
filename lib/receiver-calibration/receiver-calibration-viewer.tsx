import { emissionsPageLink } from "lib/office-emissions/page-link"
import { useEffect, useRef, useState } from "react"
import { createCalibrationBench } from "./bench"
import {
  equipment,
  logColumns,
  sources,
  stages,
  type StageId,
} from "./procedure"
import "./receiver-calibration.css"

const linkedStep = () =>
  Math.max(
    0,
    stages.findIndex((s) => "#" + s.id === window.location.hash),
  )
const linkedTab = () =>
  window.location.hash === "#equipment" ? "equipment" : "procedure"
const blankLog =
  "data:text/csv;charset=utf-8," +
  encodeURIComponent(logColumns.join(",") + "\r\n")

function LevelExample() {
  const [reference, setReference] = useState("-20.0")
  const [loss, setLoss] = useState("40.0")
  const [indication, setIndication] = useState("-61.0")
  const expected = Number(reference) - Number(loss)
  const error = Number(indication) - expected
  const valid =
    [reference, loss, indication].every(
      (s) => s.trim() !== "" && Number.isFinite(Number(s)),
    ) && Number(loss) >= 0
  return (
    <section className="rc-example" aria-label="Worked level example">
      <h3>
        Worked example <small>2.4 GHz</small>
      </h3>
      <div className="rc-values">
        <label>
          Cable end, dBm
          <input
            type="number"
            step="0.1"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        </label>
        <label>
          Pad loss, dB
          <input
            type="number"
            step="0.1"
            min="0"
            value={loss}
            onChange={(e) => setLoss(e.target.value)}
          />
        </label>
        <label>
          Receiver, dBm
          <input
            type="number"
            step="0.1"
            value={indication}
            onChange={(e) => setIndication(e.target.value)}
          />
        </label>
      </div>
      <output aria-live="polite">
        {valid
          ? "Expected " +
            expected.toFixed(1) +
            " dBm · Indication error " +
            (error > 0 ? "+" : "") +
            error.toFixed(1) +
            " dB"
          : "Enter three levels with a non-negative pad loss."}
      </output>
    </section>
  )
}

function BenchView({ step }: { step: (typeof stages)[number] }) {
  const host = useRef<HTMLDivElement>(null)
  const source = useRef<HTMLSpanElement>(null)
  const receiver = useRef<HTMLSpanElement>(null)
  const scene = useRef<ReturnType<typeof createCalibrationBench> | null>(null)
  const [close, setClose] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!host.current || !source.current || !receiver.current) return
    try {
      scene.current = createCalibrationBench(host.current, [
        source.current,
        receiver.current,
      ])
    } catch {
      setFailed(true)
    }
    return () => {
      scene.current?.dispose()
      scene.current = null
    }
  }, [])
  useEffect(() => {
    scene.current?.show(step.id, close)
  }, [step.id, close])
  return (
    <figure className="rc-figure">
      <div className="rc-stage">
        <div className="rc-canvas" ref={host} />
        {!failed && (
          <div className="rc-views" role="group" aria-label="Camera view">
            <button aria-pressed={!close} onClick={() => setClose(false)}>
              Whole bench
            </button>
            <button aria-pressed={close} onClick={() => setClose(true)}>
              Connections
            </button>
          </div>
        )}
        <span
          hidden={failed}
          aria-hidden="true"
          className="rc-tag"
          ref={source}
        />
        <span
          hidden={failed}
          aria-hidden="true"
          className="rc-tag"
          ref={receiver}
        />
        {failed && (
          <p className="rc-fallback">
            The 3D view needs WebGL. Follow the signal path below for this
            hookup.
          </p>
        )}
      </div>
      <figcaption>
        <h3>Signal path</h3>
        <ol aria-label="Signal path">
          {step.path.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </figcaption>
    </figure>
  )
}

export function ReceiverCalibrationViewer() {
  const [index, setIndex] = useState(linkedStep)
  const [tab, setTab] = useState<"procedure" | "equipment">(linkedTab)
  const page = useRef<HTMLElement>(null)
  const step = stages[index]
  useEffect(() => {
    function openHash() {
      setIndex(linkedStep())
      setTab(linkedTab())
      page.current?.scrollTo({ top: 0 })
    }
    window.addEventListener("hashchange", openHash)
    return () => window.removeEventListener("hashchange", openHash)
  }, [])
  function chooseStage(id: StageId) {
    setIndex(stages.findIndex((s) => s.id === id))
    setTab("procedure")
    window.history.replaceState(null, "", "#" + id)
    page.current?.scrollTo({ top: 0 })
  }
  function openEquipment() {
    setTab("equipment")
    window.history.replaceState(null, "", "#equipment")
    page.current?.scrollTo({ top: 0 })
  }
  return (
    <main ref={page} className="rc-page">
      <div className="rc-shell">
        <header className="rc-header">
          <div>
            <div className="rc-breadcrumb">
              <span aria-hidden="true" />
              Manufacturing simulation <i>/</i> NEMA17
            </div>
            <h1>Receiver calibration</h1>
          </div>
          <div className="rc-scope">
            <b>HAROGIC SAN-60 · EMI option 74</b>
            <span>30 MHz–5 GHz motor operating range</span>
          </div>
        </header>
        <nav className="rc-tabs" aria-label="Calibration bench pages">
          <button
            aria-pressed={tab === "procedure"}
            onClick={() => chooseStage(step.id)}
          >
            Procedure
          </button>
          <button aria-pressed={tab === "equipment"} onClick={openEquipment}>
            Equipment list
          </button>
          <a
            className="rc-office-link"
            href={emissionsPageLink("office-emissions")}
            target="_blank"
            rel="noreferrer"
          >
            Office radiated emissions ↗
          </a>
        </nav>
        {tab === "procedure" ? (
          <div className="rc-layout">
            <div className="rc-left">
              <BenchView step={step} />
              <nav className="rc-steps" aria-label="Calibration sequence">
                <h2>Bench sequence</h2>
                <ol>
                  {stages.map((s, i) => (
                    <li key={s.id}>
                      <button
                        onClick={() => chooseStage(s.id)}
                        aria-current={i === index ? "step" : undefined}
                      >
                        <span>{String(i + 1).padStart(2, "0")}</span>
                        {s.name}
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>
            </div>
            <section className="rc-instructions" aria-label="Current procedure">
              <label className="rc-jump">
                Jump to step
                <select
                  value={step.id}
                  onChange={(e) => chooseStage(e.target.value as StageId)}
                >
                  {stages.map((s, i) => (
                    <option key={s.id} value={s.id}>
                      {i + 1}. {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="rc-step-number">
                Step {index + 1} of {stages.length}
              </div>
              <h2>{step.title}</h2>
              <ol className="rc-actions">
                {step.actions.map((action) => (
                  <li key={action}>{action}</li>
                ))}
              </ol>
              {step.id === "level" && <LevelExample />}
              <div className="rc-record">
                <h3>What to record</h3>
                <p>{step.record}</p>
                {step.id === "record" && (
                  <a download="receiver-calibration-log.csv" href={blankLog}>
                    Download blank calibration log
                  </a>
                )}
              </div>
              <div className="rc-sources">
                {step.sources.map((key) => (
                  <a
                    key={key}
                    href={sources[key].url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {sources[key].label}
                  </a>
                ))}
              </div>
              <div className="rc-next">
                <button
                  disabled={index === 0}
                  onClick={() => chooseStage(stages[index - 1].id)}
                >
                  ← Previous
                </button>
                <button
                  onClick={() =>
                    index < stages.length - 1
                      ? chooseStage(stages[index + 1].id)
                      : openEquipment()
                  }
                >
                  {index < stages.length - 1
                    ? "Next step →"
                    : "Equipment list →"}
                </button>
              </div>
            </section>
          </div>
        ) : (
          <section className="rc-kit" aria-label="Bench equipment">
            <h2>Bench equipment</h2>
            <p>
              Gather the references for the stages you will run. The comb and
              shielded fixture are for repeat checks after calibration.
            </p>
            <div className="rc-kit-list">
              {equipment.map((item) => (
                <article key={item.name}>
                  <h3>{item.name}</h3>
                  <div>
                    <p>{item.use}</p>
                    {item.source && (
                      <a
                        href={sources[item.source].url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {sources[item.source].label}
                      </a>
                    )}
                  </div>
                  <button
                    aria-label={"Show hookup for " + item.name}
                    onClick={() => chooseStage(item.stage)}
                  >
                    View step <span aria-hidden="true">↗</span>
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
