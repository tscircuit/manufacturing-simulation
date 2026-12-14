import { ManufacturingSimulationViewer } from "lib/viewer/manufacturing-simulation-viewer"

/**
 * Fourth line on the same unit 322 floor: the double-sided RP2040 USB-PD BLDC
 * controller (72 x 60 mm). An assembled JLCPCB panel is snapped apart, the
 * board goes into its printed case with the OLED, five button caps and the
 * SPEED knob, the firmware is loaded, and the controller spins an A2212
 * through its magnetic encoder before it is boxed.
 */
export default () => <ManufacturingSimulationViewer productLine="bldc" />
