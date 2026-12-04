import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import BareUnitBaggingPage from "../pages/manufacturing-simulation-bare-unit.page"
import NanoVnaFoamPlatesPage from "../pages/nanovna-foam-plates.page"
import NanoVnaFoamPage from "../pages/nanovna-foam.page"
import ManufacturingSimulationPage from "../pages/manufacturing-simulation.page"

const root = document.getElementById("root")
if (!root) throw new Error("Missing root element")

// `?line=bagged` (or <meta name="manufacturing-line" content="bagged">) opens the
// bare-unit bagging line; the full kit line is the default.
// A single-file preview can't carry a query string, so it can say so in a meta tag instead.
const line = new URLSearchParams(window.location.search).get("line")
const isBaggedLine =
  line === "bagged" ||
  document
    .querySelector('meta[name="manufacturing-line"]')
    ?.getAttribute("content") === "bagged"

const Page =
  line === "nanovna-foam-plates"
    ? NanoVnaFoamPlatesPage
    : line === "nanovna-foam"
      ? NanoVnaFoamPage
      : isBaggedLine
        ? BareUnitBaggingPage
        : ManufacturingSimulationPage

createRoot(root).render(
  <StrictMode>
    <div style={{ height: "100vh" }}>
      <Page />
    </div>
  </StrictMode>,
)
