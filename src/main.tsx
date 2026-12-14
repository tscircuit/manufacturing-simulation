import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import ManufacturingSimulationPage from "../pages/manufacturing-simulation.page"
import BareUnitBaggingPage from "../pages/manufacturing-simulation-bare-unit.page"
import BldcControllerPage from "../pages/manufacturing-simulation-bldc-controller.page"
import IntegratedMotorPage from "../pages/manufacturing-simulation-integrated-motor.page"

const root = document.getElementById("root")
if (!root) throw new Error("Missing root element")

// `?line=bagged`, `?line=integrated` or `?line=bldc` (or <meta
// name="manufacturing-line" content="...">) opens the bare-unit bagging line,
// the integrated-motor Shopify line or the double-sided BLDC controller line;
// the full kit line is the default. A single-file preview can't
// carry a query string, so it can say so in a meta tag instead.
const line =
  new URLSearchParams(window.location.search).get("line") ??
  document
    .querySelector('meta[name="manufacturing-line"]')
    ?.getAttribute("content")

function Page() {
  if (line === "bagged") return <BareUnitBaggingPage />
  if (line === "integrated") return <IntegratedMotorPage />
  if (line === "bldc") return <BldcControllerPage />
  return <ManufacturingSimulationPage />
}

createRoot(root).render(
  <StrictMode>
    <div style={{ height: "100vh" }}>
      <Page />
    </div>
  </StrictMode>,
)
