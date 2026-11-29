import { useEffect, useRef, useState } from "react"
import { bands, duration, phases, surveyOperation, upperStart } from "./plan"
import { createSurveyScene, isRfView, type SurveyView } from "./scene"
import "./field-survey.css"

const timeLabel = (seconds: number) =>
  Math.floor(seconds / 60) +
  ":" +
  String(Math.floor(seconds % 60)).padStart(2, "0")

const ambientStart = phases.find((phase) => phase.id === "ambient")!.start
const linkedStart = () =>
  window.location.hash === "#upper-band" ? upperStart : ambientStart
function linkedView(): SurveyView {
  switch (window.location.hash) {
    case "#receiver":
      return "rf"
    case "#antenna-feed":
    case "#upper-band":
      return "feed"
    case "#rf-input":
      return "input"
    default:
      return "follow"
  }
}

export function FieldSurveyViewer() {
  const host = useRef<HTMLDivElement>(null)
  const feedLabel = useRef<HTMLButtonElement>(null)
  const cableLabel = useRef<HTMLSpanElement>(null)
  const inputLabel = useRef<HTMLButtonElement>(null)
  const [view, setView] = useState<SurveyView>(linkedView)
  const [time, setTime] = useState(() => (isRfView(view) ? linkedStart() : 0))
  const [playing, setPlaying] = useState(
    () =>
      !isRfView(view) &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  )
  const playback = useRef({ time, playing, speed: 1, view })
  const [speed, setSpeed] = useState(1)
  const [sceneError, setSceneError] = useState(false)
  const { phase, mode, band, vertical } = surveyOperation(time)
  const scanning = !!mode
  const inspectable = scanning || phase.id === "connect" || phase.id === "swap"

  useEffect(() => {
    if (
      !host.current ||
      !feedLabel.current ||
      !cableLabel.current ||
      !inputLabel.current
    )
      return
    let scene: ReturnType<typeof createSurveyScene> | undefined
    try {
      scene = createSurveyScene(host.current, {
        feed: feedLabel.current,
        cable: cableLabel.current,
        input: inputLabel.current,
      })
    } catch (error) {
      console.error("Unable to initialize the survey view", error)
      setSceneError(true)
    }
    let request = 0
    let last = performance.now()
    let reported = -1
    const frame = (now: number) => {
      const state = playback.current
      if (state.playing && !document.hidden) {
        state.time = Math.min(
          duration,
          state.time + Math.min((now - last) / 1000, 0.5) * state.speed,
        )
        if (state.time === duration) {
          state.playing = false
          setPlaying(false)
        }
      }
      last = now
      scene?.draw(state.time, state.view)
      if (Math.floor(state.time * 8) !== reported) {
        reported = Math.floor(state.time * 8)
        setTime(state.time)
      }
      request = requestAnimationFrame(frame)
    }
    request = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(request)
      scene?.dispose()
    }
  }, [])

  const seek = (next: number) => {
    playback.current.time = next
    setTime(next)
  }
  const inspectRf = (next: SurveyView) => {
    if (!inspectable) seek(ambientStart)
    playback.current.playing = false
    setPlaying(false)
    playback.current.view = next
    setView(next)
  }
  useEffect(() => {
    const openLink = () => {
      const next = linkedView()
      if (!isRfView(next)) return
      Object.assign(playback.current, {
        time: linkedStart(),
        playing: false,
        view: next,
      })
      setTime(linkedStart())
      setPlaying(false)
      setView(next)
    }
    window.addEventListener("hashchange", openLink)
    return () => window.removeEventListener("hashchange", openLink)
  }, [])
  const selectView = (next: SurveyView) => {
    if (isRfView(next)) {
      inspectRf(next)
      return
    }
    playback.current.view = next
    setView(next)
  }
  const toggle = () => {
    if (playback.current.time >= duration) seek(0)
    playback.current.playing = !playback.current.playing
    setPlaying(playback.current.playing)
  }
  const chooseSpeed = () => {
    const next = speed === 1 ? 2 : speed === 2 ? 0.5 : 1
    playback.current.speed = next
    setSpeed(next)
  }
  const inspecting = isRfView(view) && inspectable
  const routeView = inspecting
    ? "rf"
    : isRfView(view) || (view === "bench" && !scanning)
      ? "follow"
      : view
  return (
    <main className="fs-page">
      <header className="fs-heading">
        <div className="fs-heading-text">
          <div className="fs-context">
            <span className="fs-mark" aria-hidden="true" />
            Manufacturing simulation <span className="fs-slash">/</span> NEMA17
          </div>
          <h1>Outdoor emissions survey</h1>
        </div>
        <div className="fs-route">
          <b>
            2325 Third Street <span aria-hidden="true">→</span> Esprit Park
          </b>
          <span>Dogpatch, San Francisco</span>
        </div>
      </header>
      <div className="fs-workspace">
        <section className="fs-viewport" aria-label="Scenario playback">
          <div className="fs-stage">
            <div className="fs-canvas" ref={host} />
            {sceneError && (
              <p className="fs-error" role="status">
                The 3D scene needs WebGL. The sequence and playback controls are
                available below.
              </p>
            )}
            <div className="fs-camera-controls">
              <div className="fs-views" role="group" aria-label="Camera">
                {(
                  [
                    ["follow", "Follow"],
                    ["plan", "Route view"],
                    ["rf", "RF hookup"],
                    ["bench", "Motor close-up"],
                  ] as const
                ).map(
                  ([mode, title]) =>
                    (mode !== "bench" || scanning) && (
                      <button
                        key={mode}
                        aria-pressed={routeView === mode}
                        onClick={() => selectView(mode)}
                      >
                        {title}
                      </button>
                    ),
                )}
              </div>
              {inspecting && (
                <div
                  className="fs-views fs-rf-views"
                  role="group"
                  aria-label="Inspect RF connection"
                >
                  {(
                    [
                      ["rf", "Whole cable"],
                      ["feed", "Antenna plug"],
                      ["input", "Analyzer input"],
                    ] as const
                  ).map(([mode, title]) => (
                    <button
                      key={mode}
                      aria-pressed={view === mode}
                      onClick={() => inspectRf(mode)}
                    >
                      {title}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              hidden
              ref={feedLabel}
              className="fs-callout fs-feed"
              onClick={() => inspectRf("feed")}
              aria-label="Inspect antenna feed connector"
            >
              {band.antenna} antenna
            </button>
            <span hidden ref={cableLabel} className="fs-callout fs-coax">
              50 Ω coax
            </span>
            <button
              hidden
              ref={inputLabel}
              className="fs-callout fs-input"
              onClick={() => inspectRf("input")}
              aria-label="Inspect tinySA RF input"
            >
              tinySA RF input
            </button>
            <div className="fs-location">
              <span className="fs-pin" aria-hidden="true" />
              {time >= duration - 1 ? "2325 Third Street" : phase.location}
              {scanning && (
                <span>
                  {" "}
                  · {band.antenna} · {band.range}
                </span>
              )}
            </div>
          </div>
          <div className="fs-transport">
            <button
              className="fs-play"
              onClick={toggle}
              aria-label={
                playing
                  ? "Pause simulation"
                  : time >= duration
                    ? "Replay simulation"
                    : "Play simulation"
              }
            >
              <span
                aria-hidden="true"
                className={playing ? "fs-pause-icon" : "fs-play-icon"}
              />
              <span>
                {playing ? "Pause" : time >= duration ? "Replay" : "Play"}
              </span>
            </button>
            <span className="fs-time">
              {timeLabel(time)} <i>/</i> {timeLabel(duration)}
            </span>
            <input
              aria-label="Simulation timeline"
              type="range"
              min={0}
              max={duration}
              step={0.1}
              value={time}
              onChange={(e) => seek(Number(e.currentTarget.value))}
              style={{
                background:
                  "linear-gradient(to right, #e5aa6d " +
                  (time / duration) * 100 +
                  "%, #5c6960 " +
                  (time / duration) * 100 +
                  "%)",
              }}
            />
            <button
              className="fs-speed"
              aria-label={"Playback speed " + speed + "×. Change speed"}
              onClick={chooseSpeed}
            >
              {speed}×
            </button>
          </div>
        </section>
        <aside className="fs-sequence">
          <div className="fs-sequence-heading">
            <h2>Field sequence</h2>
            <span>{timeLabel(duration)}</span>
          </div>
          <details className="fs-kit">
            <summary>Field equipment</summary>
            <dl>
              <dt>Receive and save</dt>
              <dd>
                Tekbox TBMA1B for 30 MHz–3 GHz and AURSINC ZA-048 for 2.5–5 GHz.
                Use a ¼″ tripod mount, a 50 Ω N-male to SMA-male cable and an
                N-female to SMA-male adapter rated through 5 GHz for the ZA-048.
                Save traces on the tinySA Ultra+ ZS407 microSD.
              </dd>
              <dt>Power and exercise the motor</dt>
              <dd>
                NEMA17, RP2040/DRV8825 controller and JST motor harness. A
                USB-PD bank feeds PWR. A battery laptop commands DATA over a
                second USB-C lead.
              </dd>
              <dt>Set out and document the run</dt>
              <dd>
                Wooden table and motor cradle, fiberglass tape, field log,
                pencil and Uline cart. Save each H/V trace and note the cable
                loss and antenna-factor data used.
              </dd>
              <dt>Check the receiver at HQ</dt>
              <dd>
                Use the short SMA jumper between CAL and RF for the analyzer
                self-test and level check. Stow it for the antenna sweeps.
              </dd>
              <dt>Motor-operation test range</dt>
              <dd>
                The 5 GHz plan assumes the 750 MHz system PLL and 768 MHz USB
                PLL. BOOTSEL updates use a 1.2 GHz PLL and call for 6 GHz if
                included. Formal SDoC measurements also need a validated site
                and at least 1 MHz receiver bandwidth above 1 GHz. The tinySA
                reaches 850 kHz.{" "}
                <a
                  href={
                    "./renderer.html?fixtureId=" +
                    encodeURIComponent(
                      JSON.stringify({
                        path: "pages/manufacturing-simulation-receiver-calibration.page.tsx",
                      }),
                    ) +
                    "&locked=true"
                  }
                  target="_top"
                >
                  Open the SAN-60 calibration bench.
                </a>
              </dd>
            </dl>
          </details>
          <nav className="fs-chapters" aria-label="Field sequence">
            {phases.map((item) => (
              <button
                className="fs-chapter"
                key={item.id}
                aria-current={phase.id === item.id ? "step" : undefined}
                data-done={item.start < phase.start}
                onClick={() => seek(item.start)}
              >
                <span aria-hidden="true" className="fs-dot" />
                <span>{item.title}</span>
                <time>{timeLabel(item.start)}</time>
              </button>
            ))}
          </nav>
          <label className="fs-mobile-select">
            Field sequence
            <select
              aria-label="Jump to a field phase"
              value={phase.id}
              onChange={(e) =>
                seek(
                  phases.find((item) => item.id === e.currentTarget.value)!
                    .start,
                )
              }
            >
              {phases.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          <section className="fs-notes" aria-label="Current operation">
            <div className="fs-band">
              <span aria-hidden="true" className="fs-signal">
                ▂▅▇
              </span>
              {scanning
                ? band.range + " · " + band.antenna
                : "30 MHz–5 GHz motor survey"}
            </div>
            <p>
              {time >= duration - 1
                ? "The equipment is back at HQ. Replay the trip or choose a field phase to inspect the setup."
                : phase.detail}
            </p>
            {inspecting && (
              <p className="fs-patch-note">
                {view === "feed"
                  ? band === bands.upper
                    ? "The ZA-048 points its narrow end at the motor. The adapter joins the antenna’s SMA feed to the N-male cable and the line runs back along the panel."
                    : "The silver N-male collar threads onto the antenna’s N-female feed. The blue jacket leaves behind the balun."
                  : view === "input"
                    ? "The gold SMA-male plug mates with the lower RF input. The upper CAL jack stays open during the survey."
                    : "Follow the blue coax from the antenna feed to the analyzer on the cart. Select either endpoint to inspect its plug."}
              </p>
            )}
            {scanning && (
              <div className="fs-readout">
                <span>Polarization</span>
                <b>{vertical >= 0.5 ? "Vertical" : "Horizontal"}</b>
                <span>Motor</span>
                <b>{mode === "Ambient" ? "Unpowered" : mode}</b>
              </div>
            )}
          </section>
        </aside>
      </div>
    </main>
  )
}
