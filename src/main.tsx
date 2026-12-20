import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import ManufacturingSimulationPage from "../pages/manufacturing-simulation.page"
import BareUnitBaggingPage from "../pages/manufacturing-simulation-bare-unit.page"
import IntegratedMotorPage from "../pages/manufacturing-simulation-integrated-motor.page"
import DesktopRobotPage from "../pages/desktop-robot.page"

const root = document.getElementById("root")
if (!root) throw new Error("Missing root element")

// `?line=bagged` or `?line=integrated` (or <meta name="manufacturing-line"
// content="...">) opens the bare-unit bagging line or the integrated-motor
// Shopify line; the full kit line is the default. A single-file preview can't
// carry a query string, so it can say so in a meta tag instead.
const line =
  new URLSearchParams(window.location.search).get("line") ??
  document
    .querySelector('meta[name="manufacturing-line"]')
    ?.getAttribute("content")

function Page() {
  if (line === "desktop") return <DesktopRobotPage />
  if (line === "bagged") return <BareUnitBaggingPage />
  if (line === "integrated") return <IntegratedMotorPage />
  return <ManufacturingSimulationPage />
}

createRoot(root).render(
  <StrictMode>
    <div style={{ height: "100vh" }}>
      <Page />
    </div>
  </StrictMode>,
)
