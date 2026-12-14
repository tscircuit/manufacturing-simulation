import { ManufacturingSimulationViewer } from "lib/viewer/manufacturing-simulation-viewer"

/**
 * Fourth line on the same unit 322 floor: the double-sided RP2040 USB-PD BLDC
 * controller (72 x 60 mm). An assembled JLCPCB panel is snapped apart, the
 * board goes into its printed case with the OLED, five button caps and the
 * SPEED knob, and the panel's encoder board goes on a 2212 motor with a
 * magnet glued to its shaft. The firmware is loaded and the controller spins
 * that motor before both are boxed.
 */
export default () => <ManufacturingSimulationViewer productLine="bldc" />
