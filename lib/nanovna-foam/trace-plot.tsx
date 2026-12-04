import { useEffect, useRef, useState } from "react"
import { frequencies } from "./model"

export interface Trace {
  name: string
  color: string
  values: number[]
}
export function TracePlot({
  traces,
  marker,
  setMarker,
  quantity = "S11",
}: {
  quantity?: "S11" | "Conductance"
  traces: Trace[]
  marker: number
  setMarker: (f: number) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(690)
  useEffect(() => {
    if (!svg.current) return
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(160, entry.contentRect.width)),
    )
    observer.observe(svg.current)
    return () => observer.disconnect()
  }, [])
  const left = 50,
    right = width - 15,
    top = 10,
    bottom = 108
  const finite = traces.flatMap((t) => t.values.filter(Number.isFinite))
  const hasLoad = traces.some((t) => t.values.some((v) => !Number.isFinite(v)))
  const positive = quantity === "Conductance"
  const peak = positive ? Math.max(0, ...finite) : -Math.min(0, ...finite)
  const limit = hasLoad ? 60 : Math.max(0.01, peak * 1.12)
  const powerOfTen = 10 ** Math.floor(Math.log10(limit))
  const extent = (Math.ceil((limit / powerOfTen) * 2) / 2) * powerOfTen
  const x = (f: number) => left + ((right - left) * (f - 30)) / 120
  const y = (v: number) =>
    Number.isFinite(v)
      ? top +
        (bottom - top) * (positive ? 1 - v / extent : Math.min(1, -v / extent))
      : bottom
  return (
    <div className="nv-plot">
      <svg
        ref={svg}
        viewBox={`0 0 ${width} 131`}
        preserveAspectRatio="none"
        role="img"
        aria-label={
          positive
            ? "Modeled conductance in millisiemens across 30 to 150 MHz"
            : "Modeled S11 magnitude across 30 to 150 MHz"
        }
        onClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          setMarker(
            Math.max(
              30,
              Math.min(
                150,
                Math.round(
                  30 +
                    ((((e.clientX - b.left) / b.width) * width - left) /
                      (right - left)) *
                      120,
                ),
              ),
            ),
          )
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1={left}
              x2={right}
              y1={top + ((bottom - top) * i) / 4}
              y2={top + ((bottom - top) * i) / 4}
            />
            <text
              x={left - 8}
              y={top + ((bottom - top) * i) / 4 + 4}
              textAnchor="end"
            >
              {Number(
                ((positive ? 1 - i / 4 : -i / 4) * extent).toFixed(
                  extent < 0.1 ? 3 : extent < 2 ? 2 : 1,
                ),
              )}
            </text>
          </g>
        ))}
        {[30, 60, 90, 120, 150].map((f) => (
          <g key={f}>
            <line x1={x(f)} x2={x(f)} y1={top} y2={bottom} />
            <text x={x(f)} y="126" textAnchor="middle">
              {f}
            </text>
          </g>
        ))}
        {traces.map((t) => (
          <path
            key={t.name}
            d={t.values
              .map(
                (v, i) =>
                  (i ? "L" : "M") +
                  x(frequencies[i]).toFixed(2) +
                  " " +
                  y(v).toFixed(2),
              )
              .join(" ")}
            fill="none"
            stroke={t.color}
            strokeWidth="2.6"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <line
          className="nv-cursor"
          x1={x(marker)}
          x2={x(marker)}
          y1={top}
          y2={bottom}
        />
        {traces.map((t) => (
          <circle
            key={t.name}
            cx={x(marker)}
            cy={y(t.values[marker - 30])}
            r="3.8"
            fill={t.color}
            stroke="#fff"
            strokeWidth="1.5"
          />
        ))}
      </svg>
      <div className="nv-plot-bottom">
        <div className="nv-legends">
          {traces.map((t) => (
            <span key={t.name}>
              <i style={{ background: t.color }} />
              {t.name}
            </span>
          ))}
        </div>
        <span>MHz</span>
      </div>
      {hasLoad && (
        <small>
          The ideal matched load reads −∞ dB and is clipped to the plot floor.
        </small>
      )}
    </div>
  )
}
