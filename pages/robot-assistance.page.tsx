import { ManufacturingSimulationViewer } from "lib/viewer/manufacturing-simulation-viewer"
/** The merged integrated-motor line, with a simple mobile robot loader. */
export default function RobotAssistancePage() {
  return (
    <ManufacturingSimulationViewer productLine="integrated" robotAssistance />
  )
}
