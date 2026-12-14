/**
 * Both faces of MustafaMulla29/rp2040-bldc-double-sided v0.1.6 (the 72 x 60 mm USB-PD BLDC
 * controller) and its snap-off AS5047P encoder board, from the joined circuit.json and placement
 * list that were sent to JLCPCB (266 placed parts: 84 on top, 182 underneath).
 * Millimetres. Main board: origin at the board centre, +X right, +Y toward the rear edge
 * (motor sockets), seen from the top. Encoder board: origin at its own centre, same axes.
 * Width and height are each part's BODY along X and Y. Heights are package estimates, not
 * measurements. The panel numbers are from JLCPCB's production file for this order.
 */

export type BldcPartLook =
  | "button"
  | "buzzer"
  | "can"
  | "capacitor"
  | "chip"
  | "crystal"
  | "diode"
  | "fpc"
  | "fuse"
  | "inductor"
  | "jst"
  | "led"
  | "mosfet"
  | "pot"
  | "resistor"
  | "service_button"
  | "slide"
  | "socket"
  | "tantalum"
  | "usb"

export interface BldcBoardPart {
  name: string
  side: "top" | "bottom"
  look: BldcPartLook
  xMm: number
  yMm: number
  widthMm: number
  heightMm: number
  tallMm: number
}

type PartRow = [
  name: string,
  side: "t" | "b",
  look: BldcPartLook,
  xMm: number,
  yMm: number,
  widthMm: number,
  heightMm: number,
  tallMm: number,
]

function toParts(rows: PartRow[]): BldcBoardPart[] {
  return rows.map(
    ([name, side, look, xMm, yMm, widthMm, heightMm, tallMm]) => ({
      name,
      side: side === "t" ? "top" : "bottom",
      look,
      xMm,
      yMm,
      widthMm,
      heightMm,
      tallMm,
    }),
  )
}

export const BLDC_BOARD = {
  version: "0.1.6",
  widthMm: 72,
  heightMm: 60,
  thicknessMm: 1.6,
  /** Four M3 holes, 3.5 mm in from each corner. */
  mountingHoleOffsetMm: { xMm: 32.5, yMm: 26.5 },
  mountingHoleDiameterMm: 3.2,
  /** USB-C sockets on the left edge: PWR (USB-PD) in front, DATA behind it. */
  powerUsbCenterMm: { xMm: -32.6, yMm: 5.4 },
  dataUsbCenterMm: { xMm: -32.6, yMm: 17.9 },
  usbBodyMm: { widthMm: 8.94, depthMm: 7.35, heightMm: 3.16 },
  usbMouthXMm: -36.3,
  /** 4 mm motor sockets U, V, W: mouths at the rear edge. */
  motorSocketXMm: [-0.2, 11.8, 23.8],
  motorSocketMouthYMm: 31.9,
  motorSocketAxisHeightMm: 4.5,
  /** J20, the 5-pin JST PH for the encoder: its mouth faces the rear edge. */
  encoderHeaderMm: { xMm: -20.86, yMm: 27.8, heightMm: 5 },
  /** J21, the 24-way 0.5 mm ribbon socket for the OLED: the ribbon enters from the front. */
  screenSocketMm: { xMm: 0, yMm: -1.65 },
  /** SPEED knob shaft (Alps RK09D, 6 mm D-shaft): tip 25 mm above the board. */
  knobShaftMm: { xMm: 29.5, yMm: 2.2, diameterMm: 6, tipHeightMm: 25 },
  /** ARM and the four navigation buttons: stems 9.5 mm above the board. */
  armButtonMm: { xMm: 29.5, yMm: -9.9 },
  navButtonsMm: { xMm: [-16.5, -5.5, 5.5, 16.5], yMm: -25.4 },
  buttonStemHeightMm: 9.5,
  /** POWER slide switch: its lever reaches 8.7 mm past the right edge. */
  powerSwitchMm: { xMm: 33.3, yMm: -18.4, leverReachMm: 8.7 },
  statusLedMm: { xMm: -25.55, yMm: -0.62 },
} as const

export const BLDC_BOARD_PARTS: BldcBoardPart[] = toParts([
  ["BZ1", "t", "buzzer", -20, -17, 9, 9, 5.5],
  ["C1", "b", "capacitor", -24.5, 4.6, 2, 1.25, 1.25],
  ["C2", "b", "capacitor", -21, 9.6, 0.8, 1.6, 0.8],
  ["C3", "b", "capacitor", -21, 6, 0.8, 1.6, 0.8],
  ["C4", "b", "capacitor", -6, 28.8, 1.6, 0.8, 0.8],
  ["C5", "b", "capacitor", -17.4, 7, 1.6, 0.8, 0.8],
  ["C6", "b", "capacitor", -5.8, 27.1, 1.6, 0.8, 0.8],
  ["C10", "b", "capacitor", -26.4, -2.5, 1.6, 3.2, 1.6],
  ["C11", "b", "capacitor", -28.2, -1.3, 0.5, 1, 0.5],
  ["C12", "t", "capacitor", -22.3, -2.62, 2, 1.25, 1.25],
  ["C13", "t", "capacitor", -22.3, -0.58, 2, 1.25, 1.25],
  ["C20", "b", "capacitor", -9, 15.6, 2, 1.25, 1.25],
  ["C21", "b", "capacitor", -5.2, 15.6, 2, 1.25, 1.25],
  ["C22", "b", "capacitor", -12.8, 15.8, 1.6, 0.8, 0.8],
  ["C39", "b", "capacitor", 9.15, 12.75, 0.8, 1.6, 0.8],
  ["C40", "b", "capacitor", 19.4, 15.31, 1, 0.5, 0.5],
  ["C41", "b", "capacitor", 16.2, 15.31, 1, 0.5, 0.5],
  ["C42", "b", "capacitor", 12.63, 22.14, 1, 0.5, 0.5],
  ["C43", "b", "capacitor", 19.1, 28.68, 1, 0.5, 0.5],
  ["C44", "b", "capacitor", 21.1, 28.61, 1, 0.5, 0.5],
  ["C45", "b", "capacitor", 14.54, 25.42, 1, 0.5, 0.5],
  ["C46", "b", "capacitor", 12.64, 21.06, 1, 0.5, 0.5],
  ["C47", "b", "capacitor", 16.54, 25.45, 1, 0.5, 0.5],
  ["C48", "b", "capacitor", 18.55, 25.38, 1, 0.5, 0.5],
  ["C49", "b", "capacitor", 20.55, 25.41, 1, 0.5, 0.5],
  ["C50", "b", "capacitor", 19.9, 27.2, 1, 0.5, 0.5],
  ["C51", "b", "capacitor", 16.9, 28.7, 1, 0.5, 0.5],
  ["C52", "b", "capacitor", 11.79, 25.35, 2, 1.25, 1.25],
  ["C53", "b", "capacitor", 28.9, 11.3, 1, 0.5, 0.5],
  ["C54", "b", "capacitor", 14.6, 12, 0.5, 1, 0.5],
  ["C55", "b", "capacitor", 21.1, 12, 0.5, 1, 0.5],
  ["C60", "b", "capacitor", 8.09, 19.57, 1.6, 0.8, 0.8],
  ["C70", "b", "capacitor", -11.4, -10.98, 0.5, 1, 0.5],
  ["C71", "b", "capacitor", -15.81, -9.5, 3.2, 2.5, 2],
  ["C72", "b", "capacitor", -9.3, -8.88, 2, 1.25, 1.25],
  ["C73", "b", "capacitor", -9.88, -6.14, 3.2, 2.5, 2],
  ["C74", "b", "capacitor", -7.9, -10.92, 2, 1.25, 1.25],
  ["C75", "b", "capacitor", -4.2, -11.9, 2, 1.25, 1.25],
  ["C76", "b", "capacitor", -5.6, -20.1, 2, 1.25, 1.25],
  ["C77", "b", "capacitor", -12.05, -19.49, 0.8, 1.6, 0.8],
  ["C78", "b", "capacitor", -15.46, -12.14, 1, 0.5, 0.5],
  ["C79", "b", "capacitor", -17.08, -17.44, 2, 1.25, 1.25],
  ["C80", "b", "capacitor", -12.6, -11.06, 0.5, 1, 0.5],
  ["C81", "b", "capacitor", -3.93, -2.17, 1.6, 0.8, 0.8],
  ["C82", "b", "capacitor", 27.34, -0.47, 0.8, 1.6, 0.8],
  ["C90", "b", "capacitor", 7.3, -20.3, 2, 1.25, 1.25],
  ["C91", "b", "capacitor", 3.6, -20.32, 2, 1.25, 1.25],
  ["C92", "b", "capacitor", 3.6, -10.75, 2, 1.25, 1.25],
  ["C93", "t", "can", -22.95, 13.1, 8, 8, 11.5],
  ["C94", "t", "can", -11.9, 13.1, 8, 8, 11.5],
  ["C95", "t", "can", -30.5, -18.1, 8, 8, 11.5],
  ["C96", "t", "can", -30.5, -6, 8, 8, 11.5],
  ["C130", "b", "capacitor", -17.13, 23, 1.6, 0.8, 0.8],
  ["C140", "b", "capacitor", -6.1, 7, 0.5, 1, 0.5],
  ["C141", "b", "capacitor", 8.9, 5, 2, 1.25, 1.25],
  ["C145", "b", "capacitor", -1.4, 15.2, 2, 1.25, 1.25],
  ["C146", "b", "capacitor", 0.82, 24, 1.6, 0.8, 0.8],
  ["C150", "b", "capacitor", 31.31, -0.74, 0.5, 1, 0.5],
  ["C151", "b", "capacitor", 28.9, 8, 2, 1.25, 1.25],
  ["C152", "b", "capacitor", 25.9, 9.4, 1, 0.5, 0.5],
  ["C153", "b", "capacitor", -17.6, -20, 1.6, 0.8, 0.8],
  ["C154", "t", "capacitor", -13.47, -17.51, 1, 0.5, 0.5],
  ["C155", "t", "capacitor", -11.46, -16.98, 1, 0.5, 0.5],
  ["C156", "t", "capacitor", -9.46, -17, 1, 0.5, 0.5],
  ["C157", "t", "capacitor", -13.49, -16.37, 1, 0.5, 0.5],
  ["C160", "b", "capacitor", -30.5, -19.1, 1, 0.5, 0.5],
  ["C161", "b", "capacitor", -30.5, -17.9, 1, 0.5, 0.5],
  ["C162", "b", "capacitor", -30.5, -16.7, 1, 0.5, 0.5],
  ["C163", "b", "capacitor", -24.7, -26.8, 0.5, 1, 0.5],
  ["C164", "b", "capacitor", -27.8, -16, 1.6, 0.8, 0.8],
  ["C170", "b", "capacitor", 26.1, -9.6, 1, 0.5, 0.5],
  ["C171", "b", "capacitor", 25.75, -20.51, 1, 0.5, 0.5],
  ["C172", "b", "capacitor", 25.4, -7.6, 1, 0.5, 0.5],
  ["C173", "b", "capacitor", 25.49, -11.08, 1, 0.5, 0.5],
  ["C180", "t", "capacitor", -0.5, 1.5, 1.6, 0.8, 0.8],
  ["C181", "t", "capacitor", 4.5, 1.5, 1.6, 0.8, 0.8],
  ["C182", "t", "tantalum", 7.5, 4, 1.6, 3.2, 1.6],
  ["C183", "t", "capacitor", -8.5, -1.7, 1.6, 3.2, 1.6],
  ["C184", "t", "capacitor", 11.08, -0.1, 1.25, 2, 1.25],
  ["C185", "t", "capacitor", -18.47, 3.22, 1.6, 0.8, 0.8],
  ["C186", "t", "capacitor", -18.5, 1.3, 2, 1.25, 1.25],
  ["C187", "t", "capacitor", -13.27, 1.16, 3.2, 1.6, 1.6],
  ["C188", "t", "capacitor", 11.3, -3.43, 0.8, 1.6, 0.8],
  ["C189", "t", "capacitor", -9.9, 3.4, 0.8, 1.6, 0.8],
  ["C190", "t", "capacitor", -4.3, 1.7, 1.6, 0.8, 0.8],
  ["C191", "t", "can", 14.15, -13, 12.5, 12.5, 13.5],
  ["C192", "t", "capacitor", 21.7, 0.6, 1.6, 0.8, 0.8],
  ["C193", "t", "capacitor", -16.15, -8.01, 0.8, 1.6, 0.8],
  ["C194", "t", "capacitor", -16.07, -11.11, 0.8, 1.6, 0.8],
  ["C195", "t", "capacitor", -4.9, 4.1, 0.8, 1.6, 0.8],
  ["C196", "t", "capacitor", 12.98, 3.43, 1.6, 0.8, 0.8],
  ["D1", "b", "diode", -27.5, 19.2, 1.6, 2.7, 1.1],
  ["D2", "b", "diode", -29.4, -11.5, 7, 6, 2.3],
  ["D4", "b", "diode", 4.6, 7.6, 3.6, 4.3, 2.3],
  ["D5", "b", "diode", -24.4, -17.7, 1.6, 2.6, 1.1],
  ["D6", "b", "diode", -3.7, 7.6, 2.6, 4.3, 2.2],
  ["D7", "b", "diode", 29.3, -20.2, 1.6, 2.7, 1.1],
  ["D8", "b", "diode", -16.6, -27.4, 4.3, 2.6, 2.2],
  ["D9", "b", "chip", -22.25, 23, 2.5, 1, 0.55],
  ["D10", "b", "diode", -32.9, -21.3, 2.6, 1.6, 1.1],
  ["F1", "b", "fuse", -5, 19, 6.1, 2.7, 2.7],
  ["F2", "b", "fuse", -24.7, -24.4, 3.2, 1.6, 0.9],
  ["J1", "t", "usb", -32.6, 17.9, 7.35, 8.94, 3.16],
  ["J10", "t", "socket", -0.2, 21.4, 9, 21, 9],
  ["J11", "t", "socket", 11.8, 21.4, 9, 21, 9],
  ["J12", "t", "socket", 23.8, 21.4, 9, 21, 9],
  ["J19", "t", "usb", -32.6, 5.4, 7.35, 8.94, 3.16],
  ["J20", "t", "jst", -20.86, 24.76, 11.9, 6, 5],
  ["J21", "t", "fpc", 0, -1.65, 13.9, 3.3, 1],
  ["L1", "t", "inductor", -24.67, 3.86, 6, 6, 4.5],
  ["L2", "t", "inductor", -18.52, -1.89, 3, 3, 1.5],
  ["LED1", "t", "led", -25.55, -0.62, 1.6, 1.5, 0.6],
  ["Q1", "b", "chip", -23.8, 19.5, 3.3, 3.3, 1],
  ["Q2", "b", "chip", -19.4, 19.5, 3.3, 3.3, 1],
  ["Q5", "b", "chip", -10.4, 0.51, 2.9, 1.3, 1],
  ["Q6", "b", "chip", -15.4, 1, 2.9, 1.3, 1],
  ["Q7", "b", "chip", 3.9, 19.36, 3.3, 3.3, 0.8],
  ["Q8", "b", "chip", -15.4, -23.4, 2.9, 1.3, 1],
  ["Q9", "b", "chip", 33.73, -1.58, 1.3, 2.9, 1],
  ["Q10", "b", "mosfet", 3.6, -25, 6.6, 6.1, 2.3],
  ["Q11", "b", "mosfet", 17.6, -25, 6.6, 6.1, 2.3],
  ["Q12", "b", "mosfet", 3.6, -15.6, 6.6, 6.1, 2.3],
  ["Q13", "b", "mosfet", 17.6, -15.6, 6.6, 6.1, 2.3],
  ["Q14", "b", "mosfet", 3.6, -6, 6.6, 6.1, 2.3],
  ["Q15", "b", "mosfet", 17.6, -6, 6.6, 6.1, 2.3],
  ["Q16", "t", "chip", 12.98, 6.03, 2.9, 1.3, 1],
  ["R1", "b", "resistor", -17.4, 4.4, 1.6, 0.8, 0.45],
  ["R2", "b", "resistor", -16.16, 26.92, 3.2, 1.6, 0.55],
  ["R3", "b", "resistor", -23.8, 15.8, 1.6, 0.8, 0.45],
  ["R4", "b", "resistor", -19.3, 15.8, 1.6, 0.8, 0.45],
  ["R5", "b", "resistor", -23.6, 27, 1.6, 0.8, 0.45],
  ["R6", "b", "resistor", -23.6, 28.8, 1.6, 0.8, 0.45],
  ["R7", "b", "resistor", -20.4, 28.8, 1.6, 0.8, 0.45],
  ["R8", "b", "resistor", -20.4, 27, 1.6, 0.8, 0.45],
  ["R9", "b", "resistor", -26.8, 28.8, 1.6, 0.8, 0.45],
  ["R10", "b", "resistor", -12.58, 28.96, 1.6, 0.8, 0.45],
  ["R11", "b", "resistor", -12.25, 26.97, 1.6, 0.8, 0.45],
  ["R12", "b", "resistor", -9.2, 28.8, 1.6, 0.8, 0.45],
  ["R13", "b", "resistor", -13.4, 19, 6.3, 3.2, 0.6],
  ["R14", "b", "resistor", -9.1, 27, 1.6, 0.8, 0.45],
  ["R30", "b", "resistor", 3.2, 12.75, 1.6, 0.8, 0.45],
  ["R31", "b", "resistor", 6.5, 12.75, 1.6, 0.8, 0.45],
  ["R40", "b", "resistor", 12.6, 17.6, 0.8, 1.6, 0.45],
  ["R41", "b", "resistor", 15.3, 27.2, 1, 0.5, 0.35],
  ["R42", "b", "resistor", 17.6, 27.2, 1, 0.5, 0.35],
  ["R43", "b", "resistor", 10.83, 21.46, 0.8, 1.6, 0.45],
  ["R44", "b", "resistor", 33.6, 13.5, 0.8, 1.6, 0.45],
  ["R45", "b", "resistor", 33.6, 17, 0.8, 1.6, 0.45],
  ["R46", "b", "resistor", 10.65, 19.36, 1, 0.5, 0.35],
  ["R47", "t", "resistor", -13.59, -13.4, 1.6, 0.8, 0.45],
  ["R48", "t", "resistor", -10.2, -13.6, 1.6, 0.8, 0.45],
  ["R49", "t", "resistor", -13.58, -15.01, 1.6, 0.8, 0.45],
  ["R70", "b", "resistor", -16.64, -13.49, 1.6, 0.8, 0.45],
  ["R71", "b", "resistor", -13.81, -5.77, 1.6, 0.8, 0.45],
  ["R72", "b", "resistor", -16.14, -4.14, 1.6, 0.8, 0.45],
  ["R73", "b", "resistor", -21.28, -7.78, 1.6, 0.8, 0.45],
  ["R74", "b", "resistor", -16.81, -15.6, 1, 0.5, 0.35],
  ["R75", "b", "resistor", -12.46, -9.44, 1, 0.5, 0.35],
  ["R76", "b", "resistor", 8.57, 10.38, 1.6, 0.8, 0.45],
  ["R77", "b", "resistor", -5.98, -4.46, 1.6, 0.8, 0.45],
  ["R78", "b", "resistor", -16.2, -2.54, 1.6, 0.8, 0.45],
  ["R79", "b", "resistor", 8.65, 7.18, 1.6, 0.8, 0.45],
  ["R80", "b", "resistor", -6.76, -0.51, 1.6, 0.8, 0.45],
  ["R81", "b", "resistor", -6.6, -23.3, 6.3, 3.2, 0.6],
  ["R82", "b", "resistor", 8.62, 8.78, 1.6, 0.8, 0.45],
  ["R83", "b", "resistor", -20.16, -6.15, 1.6, 0.8, 0.45],
  ["R84", "b", "resistor", -12.2, -3.5, 1.6, 0.8, 0.45],
  ["R85", "b", "resistor", -3.43, -0.57, 1.6, 0.8, 0.45],
  ["R86", "b", "resistor", 25, -1.03, 0.8, 1.6, 0.45],
  ["R90", "b", "resistor", -3.25, -27, 0.8, 1.6, 0.45],
  ["R91", "b", "resistor", -6.6, -27.6, 1.6, 0.8, 0.45],
  ["R92", "b", "resistor", 10.8, -26.4, 0.8, 1.6, 0.45],
  ["R93", "b", "resistor", 10.6, -22.75, 0.8, 1.6, 0.45],
  ["R94", "b", "resistor", -3.25, -17, 0.8, 1.6, 0.45],
  ["R95", "b", "resistor", -0.2, -20.4, 1.6, 0.8, 0.45],
  ["R96", "b", "resistor", 10.8, -17, 0.8, 1.6, 0.45],
  ["R97", "b", "resistor", 13.8, -11, 1.6, 0.8, 0.45],
  ["R98", "b", "resistor", -3.25, -7.4, 0.8, 1.6, 0.45],
  ["R99", "b", "resistor", -3.44, 1.04, 1.6, 0.8, 0.45],
  ["R100", "b", "resistor", 10.8, -7.4, 0.8, 1.6, 0.45],
  ["R101", "b", "resistor", 10.6, -4, 0.8, 1.6, 0.45],
  ["R130", "b", "resistor", -28.4, 11.6, 0.8, 1.6, 0.45],
  ["R131", "b", "resistor", -27, 26.2, 1.6, 0.8, 0.45],
  ["R133", "b", "resistor", -6.39, 22.96, 1.6, 0.8, 0.45],
  ["R134", "b", "resistor", -9.5, 22.18, 1.6, 0.8, 0.45],
  ["R140", "b", "resistor", 0, 6.6, 1.6, 0.8, 0.45],
  ["R141", "b", "resistor", 28.08, -12.08, 1.6, 0.8, 0.45],
  ["R142", "b", "resistor", -7.47, 9.9, 0.8, 1.6, 0.45],
  ["R143", "b", "resistor", -0.1, 4.6, 1.6, 0.8, 0.45],
  ["R144", "b", "resistor", 25.07, -22, 1.6, 0.8, 0.45],
  ["R150", "b", "resistor", 28.5, 4.4, 1.6, 0.8, 0.45],
  ["R151", "b", "resistor", 28.5, 6.1, 1.6, 0.8, 0.45],
  ["R152", "b", "resistor", -14.41, -20.03, 1.6, 0.8, 0.45],
  ["R153", "b", "resistor", -18.6, -23.6, 0.8, 1.6, 0.45],
  ["R154", "b", "resistor", 29.71, 1.07, 1.6, 0.8, 0.45],
  ["R155", "t", "resistor", -13.5, -19.8, 0.8, 1.6, 0.45],
  ["R156", "t", "resistor", -11.7, -19.8, 0.8, 1.6, 0.45],
  ["R157", "t", "resistor", -9.9, -19.8, 0.8, 1.6, 0.45],
  ["R158", "t", "resistor", -8.1, -19.8, 0.8, 1.6, 0.45],
  ["R160", "b", "resistor", -34.6, -16.1, 1, 0.5, 0.35],
  ["R161", "b", "resistor", -32.5, -15.6, 1, 0.5, 0.35],
  ["R162", "b", "resistor", -30.4, -15.6, 1, 0.5, 0.35],
  ["R163", "b", "resistor", -27.7, -24.4, 0.5, 1, 0.35],
  ["R164", "b", "resistor", -27, -26.2, 1, 0.5, 0.35],
  ["R165", "b", "resistor", -22.6, -26.2, 1, 0.5, 0.35],
  ["R170", "b", "resistor", 28.61, 2.44, 1, 0.5, 0.35],
  ["R171", "b", "resistor", 30.88, 2.45, 1, 0.5, 0.35],
  ["R172", "b", "resistor", 25.4, -6.37, 1, 0.5, 0.35],
  ["R173", "b", "resistor", 28.7, -16, 0.5, 1, 0.35],
  ["R180", "t", "resistor", 9.48, -3.43, 0.8, 1.6, 0.45],
  ["R181", "t", "resistor", -13.44, -5.25, 3.2, 1.6, 0.55],
  ["R182", "t", "resistor", -13.31, 6.73, 1.6, 0.8, 0.45],
  ["R183", "t", "resistor", -7.3, 4.1, 1.6, 0.8, 0.45],
  ["R184", "t", "resistor", -7.5, 1.5, 1.6, 0.8, 0.45],
  ["R185", "t", "resistor", 16, -2.8, 6.3, 3.2, 0.6],
  ["R186", "t", "resistor", -6.97, 7.85, 0.8, 1.6, 0.45],
  ["R187", "t", "resistor", -17.45, 8.41, 1.6, 0.8, 0.45],
  ["R188", "t", "resistor", -13.02, -7.25, 1.6, 0.8, 0.45],
  ["R189", "t", "resistor", -9.43, -5.8, 1.6, 0.8, 0.45],
  ["R190", "t", "resistor", 8.12, -0.33, 0.8, 1.6, 0.45],
  ["R191", "t", "resistor", 9.5, 5.1, 0.8, 1.6, 0.45],
  ["R192", "t", "resistor", -18.52, -7.74, 1.6, 0.8, 0.45],
  ["R193", "t", "resistor", -18.52, -9.38, 1.6, 0.8, 0.45],
  ["R194", "b", "resistor", -24.6, -3, 0.5, 1, 0.35],
  ["R195", "b", "resistor", -25.7, -5.4, 1, 0.5, 0.35],
  ["RV1", "t", "pot", 29.51, -0.98, 9.8, 11, 6.8],
  ["SW1", "b", "service_button", 17.75, 7.4, 5.1, 5.1, 1.5],
  ["SW2", "b", "service_button", 17.75, 1.6, 5.1, 5.1, 1.5],
  ["SW3", "t", "button", 29.5, -9.9, 6, 6, 3.5],
  ["SW4", "t", "slide", 33.3, -18.4, 3.6, 8.6, 3.5],
  ["SW5", "t", "button", -16.5, -25.4, 6, 6, 3.5],
  ["SW6", "t", "button", -5.5, -25.4, 6, 6, 3.5],
  ["SW7", "t", "button", 5.5, -25.4, 6, 6, 3.5],
  ["SW8", "t", "button", 16.5, -25.4, 6, 6, 3.5],
  ["U1", "b", "chip", -24.5, 8.6, 4, 4, 0.8],
  ["U2", "b", "chip", -17.4, 10, 3.1, 1.9, 1],
  ["U3", "b", "chip", -31.6, -2.4, 1.85, 2.9, 1],
  ["U5", "b", "chip", 17.8, 20.3, 7, 7, 0.9],
  ["U6", "b", "chip", 28.9, 17, 5.3, 5.3, 1.9],
  ["U7", "b", "chip", -11.2, -15, 5, 4, 0.8],
  ["U10", "b", "chip", 8.2, 16.4, 1.83, 2.77, 1],
  ["U11", "b", "chip", -11.4, 7.7, 4.4, 5, 1.1],
  ["U12", "b", "chip", -3, 24.3, 1.83, 2.77, 1],
  ["U13", "b", "chip", 29.52, -1.1, 0.7, 1.55, 1],
  ["U14", "b", "chip", -26.4, -21.7, 3.25, 1.15, 1],
  ["U15", "b", "chip", 28.92, -8.56, 1.76, 4.08, 1],
  ["U16", "b", "chip", 25.67, -18.2, 2.4, 1.95, 1],
  ["U17", "b", "chip", 25.98, -14.66, 3.1, 1.9, 1],
  ["U18", "t", "chip", -13.15, -2.05, 1.83, 2.77, 1],
  ["U19", "t", "chip", -18.38, 5.83, 3.1, 1.9, 1],
  ["U20", "t", "chip", -13.13, 4.15, 3.2, 1.9, 1],
  ["U21", "t", "chip", 1, 5.68, 5, 4.4, 1.1],
  ["U22", "t", "chip", 21.6, -2.4, 1.05, 2.45, 1],
  ["U23", "t", "chip", -11, -9.88, 3, 3, 1],
  ["U24", "t", "chip", -18.41, -5.41, 1.1, 1.8, 1],
  ["Y1", "b", "crystal", 17.8, 12.7, 3.2, 2.5, 0.8],
])

export const BLDC_ENCODER_BOARD = {
  widthMm: 24,
  heightMm: 38,
  thicknessMm: 1.6,
  /** AS5047P centre, which must sit on the motor shaft's axis. */
  sensorMm: { xMm: 0, yMm: 6.5 },
  /** Four 2.7 mm holes on a 17 mm square around the sensor. */
  mountingHolesMm: [
    [-8.5, 15],
    [8.5, 15],
    [-8.5, -2],
    [8.5, -2],
  ],
  mountingHoleDiameterMm: 2.7,
  /** J30, the same 5-pin JST PH as J20: its mouth faces this board's front edge. */
  headerMm: { xMm: 0, yMm: -13.5, heightMm: 5 },
} as const

export const BLDC_ENCODER_PARTS: BldcBoardPart[] = toParts([
  ["C300", "t", "capacitor", 0.65, 1.7, 1, 0.5, 0.5],
  ["C301", "t", "capacitor", 0.65, 0.4, 1, 0.5, 0.5],
  ["J30", "t", "jst", 0, -13.5, 11.9, 6, 5],
  ["R300", "t", "resistor", 6.3, 12.7, 0.5, 1, 0.35],
  ["R301", "t", "resistor", 4.2, 11.7, 1, 0.5, 0.35],
  ["R302", "t", "resistor", -2.6, 13.7, 1, 0.5, 0.35],
  ["R303", "t", "resistor", -5.6, 0, 0.5, 1, 0.35],
  ["R304", "t", "resistor", -4.2, 0, 0.5, 1, 0.35],
  ["R305", "t", "resistor", 3.4, -3, 0.5, 1, 0.35],
  ["U30", "t", "chip", 0, 6.5, 4.4, 5, 1.1],
])

/**
 * The panel as JLCPCB makes it (82 x 100 mm), in main-board coordinates: a 5 mm rail on each
 * side joined by a V-score, a blank filler piece on each side of the encoder board, and the
 * encoder hanging under the main board on two 5 mm bridges with five 0.6 mm holes a row.
 * JLCPCB added one more tab from each filler to the encoder.
 */
export const BLDC_PANEL = {
  railWidthMm: 5,
  /** Y of the panel's front edge (the encoder's far end). */
  frontYMm: -70,
  /** The encoder board hangs 2 mm under the main board. */
  encoderCenterMm: { xMm: 16.5, yMm: -51 },
  slotMm: { x0Mm: 9.5, x1Mm: 23.5, depthMm: 2 },
  bridgesMm: [
    { x0Mm: 4.5, x1Mm: 9.5 },
    { x0Mm: 23.5, x1Mm: 28.5 },
  ],
  /** Blank fillers: 1.6 mm routed gaps to the main board and to the encoder. */
  leftFillerMm: { x0Mm: -36, x1Mm: 2.9, y0Mm: -70, y1Mm: -31.6 },
  rightFillerMm: { x0Mm: 30.1, x1Mm: 36, y0Mm: -70, y1Mm: -31.6 },
  fillerTabsMm: [
    { xMm: 3.7, yMm: -63.56 },
    { xMm: 29.3, yMm: -62.82 },
  ],
} as const
