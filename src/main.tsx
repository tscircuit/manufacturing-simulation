import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import BareUnitBaggingPage from "../pages/manufacturing-simulation-bare-unit.page"
import ManufacturingSimulationPage from "../pages/manufacturing-simulation.page"
import ReceiverCalibrationPage from "../pages/manufacturing-simulation-receiver-calibration.page"

import OfficeBenchPage from "../pages/manufacturing-simulation-office-bench.page"
import OfficeEmissionsPage from "../pages/manufacturing-simulation-office-emissions.page"

const root = document.getElementById("root")
if (!root) throw new Error("Missing root element")

// `?line=bagged` (or <meta name="manufacturing-line" content="bagged">) opens the
// bare-unit bagging line; the full kit line is the default.
// A single-file preview can't carry a query string, so it can say so in a meta tag instead.
const selectedLine = new URLSearchParams(window.location.search).get("line")
const isBaggedLine =
  selectedLine === "bagged" ||
  document
    .querySelector('meta[name="manufacturing-line"]')
    ?.getAttribute("content") === "bagged"

createRoot(root).render(
  <StrictMode>
    <div style={{ height: "100vh" }}>
      {selectedLine === "office-bench" ? (
        <OfficeBenchPage />
      ) : selectedLine === "office-emissions" ? (
        <OfficeEmissionsPage />
      ) : selectedLine === "calibration" ? (
        <ReceiverCalibrationPage />
      ) : isBaggedLine ? (
        <BareUnitBaggingPage />
      ) : (
        <ManufacturingSimulationPage />
      )}
    </div>
  </StrictMode>,
)
