import { benchLead, createMountedMotor } from "lib/field-survey/equipment"
import { box, paint, rod, sign } from "lib/field-survey/shapes"
import { STATUS_LED_COLORS } from "lib/models/controller-pcb"
import { NEMA17 } from "lib/models/nema17-motor"
import { createJstPlug, createUsbCPlug } from "lib/models/plugs"
import { createQcCradle, QC_CRADLE } from "lib/models/qc-cradle"
import { createQcLaptop } from "lib/models/qc-laptop"
import { createUsbCharger } from "lib/models/usb-charger"
import { Group, Object3D, Vector3 } from "three"
import type { Stage } from "./plan"

const wood = paint(0xc9a278)
const ink = paint(0x242d33)
const aluminum = paint(0xb6c1bf)
export const wireColors = { data: 0x007c78, power: 0xcd6b11, coax: 0x2563a1 }

function textOnTop(
  group: Group,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color: string,
  background?: string,
) {
  sign(group, text, w, h, [x, y, z], { color, background }).rotation.x =
    -Math.PI / 2
}

function socket(parent: Group, x: number, y: number, z: number, yaw: number) {
  const anchor = new Object3D()
  anchor.position.set(x, y, z)
  anchor.rotation.z = yaw
  parent.add(anchor)
  return anchor
}

export function makeWoodTable(width: number, depth: number, height: number) {
  const group = new Group()
  box(group, wood, [width, 0.028, depth], [0, height - 0.014, 0])
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      box(
        group,
        wood,
        [0.035, height - 0.028, 0.035],
        [
          x * (width / 2 - 0.055),
          (height - 0.028) / 2,
          z * (depth / 2 - 0.055),
        ],
      )
  for (const z of [-1, 1])
    box(
      group,
      wood,
      [width - 0.09, 0.055, 0.021],
      [0, height - 0.055, z * (depth / 2 - 0.055)],
    )
  return group
}

function makeMeter() {
  const group = new Group()
  const bronze = paint(0xb6914b)
  box(group, bronze, [0.075, 0.011, 0.043], [0, 0.006, 0])
  box(group, ink, [0.073, 0.013, 0.041], [0, 0.009, 0])
  box(group, paint(0x213d45), [0.047, 0.002, 0.029], [-0.004, 0.0165, 0])
  textOnTop(group, "FNB58", -0.004, 0.0176, -0.006, 0.035, 0.006, "#8de9cf")
  textOnTop(
    group,
    "V –   A –   W –",
    -0.004,
    0.0176,
    0.004,
    0.04,
    0.006,
    "#ffdc92",
  )
  for (const side of [-1, 1]) {
    box(group, aluminum, [0.006, 0.006, 0.012], [side * 0.037, 0.008, 0])
    textOnTop(
      group,
      side === 1 ? "IN" : "OUT",
      side * 0.03,
      0.016,
      -0.011,
      0.012,
      0.005,
      "#fff9da",
    )
    for (const z of [-0.017, 0.017])
      rod(
        group,
        bronze,
        [side * 0.033, 0.016, z],
        [side * 0.033, 0.017, z],
        0.0015,
      )
  }
  const input = socket(group, 0.04, 0.008, 0, -Math.PI / 2)
  const output = socket(group, -0.04, 0.008, 0, Math.PI / 2)
  return { group, input, output }
}

export function buildBench() {
  // All leads are constructed in this local tabletop frame before it moves into the room.
  const group = new Group()
  const holder = new Group()
  holder.rotation.y = Math.PI / 2
  holder.position.set(0.01, 0, 0.077)
  group.add(holder)
  holder.add(createQcCradle())
  const { motor, board } = createMountedMotor()
  motor.group.rotation.x = -Math.PI / 2
  motor.group.position.set(0, QC_CRADLE.motorAxisHeightM, 0.016)
  holder.add(motor.group)

  // Openings align with the shared PCB model. The cover is a schematic of the black retail envelope.
  const cap = paint(0x25282c)
  const rear = NEMA17.backfaceHeightM
  box(motor.group, cap, [0.0453, 0.002, 0.0453], [0, rear + 0.0113, 0])
  box(motor.group, cap, [0.0018, 0.01, 0.0453], [0.0217, rear + 0.005, 0])
  box(motor.group, cap, [0.044, 0.01, 0.0018], [0, rear + 0.005, 0.0217])
  box(motor.group, cap, [0.044, 0.003, 0.0018], [0, rear + 0.0094, -0.0217])
  for (const [z, width] of [
    [-0.0179, 0.009],
    [0.0176, 0.01],
    [0, 0.0025],
  ]) {
    box(motor.group, cap, [0.0016, 0.009, width], [-0.0218, rear + 0.005, z])
  }
  box(motor.group, cap, [0.0016, 0.0018, 0.0453], [-0.0218, rear + 0.0098, 0])
  const shaftFlag = box(
    motor.rotor,
    paint(0xe7a343),
    [0.01, 0.002, 0.002],
    [0.004, -0.018, 0],
  )
  shaftFlag.name = "Shaft witness mark"

  const jst = benchLead(
    group,
    motor.cableSocket,
    board.motorHeader,
    createJstPlug({ pinCount: 6 }),
    createJstPlug({ pinCount: 4 }),
    new Vector3(0.018, 0.036, -0.025),
    0x414142,
  )
  group.add(jst)
  const laptop = createQcLaptop()
  laptop.group.position.set(-0.205, 0, -0.095)
  group.add(laptop.group)
  const lid = laptop.display.parent!
  sign(lid, "MOTOR CONTROL", 0.182, 0.021, [0, 0.143, 0.0016], {
    color: "#9ae3cc",
  })
  const screenModes = [
    "Host ready",
    "PD check",
    "Idle",
    "Holding",
    "Moving",
  ].map((label) =>
    sign(lid, label, 0.15, 0.032, [0, 0.088, 0.0016], { color: "#eaf1e6" }),
  )

  const charger = createUsbCharger()
  charger.group.position.set(0.285, 0, -0.045)
  charger.group.rotation.y = Math.PI
  group.add(charger.group)
  const mains = paint(0xe7e1d5)
  box(group, mains, [0.068, 0.037, 0.066], [0.34, 0.019, -0.045])
  const mainsExit = socket(group, 0.374, 0.016, -0.045, -Math.PI / 2)
  textOnTop(group, "PD", 0.285, 0.0263, -0.045, 0.024, 0.012, "#435151")
  const meter = makeMeter()
  meter.group.position.set(0.145, 0, 0.055)
  group.add(meter.group)

  function usb(a: Object3D, b: Object3D, color: number, slack: Vector3) {
    return benchLead(
      group,
      a,
      b,
      createUsbCPlug({ overmoldColor: color }),
      createUsbCPlug({ overmoldColor: color }),
      slack,
      color,
    )
  }
  // Unplug along each socket axis, keeping the two leads near the actual port they belong to.
  const loose = (port: Object3D, distance: number, side: number) => {
    const a = new Object3D()
    port.getWorldPosition(a.position)
    port.getWorldQuaternion(a.quaternion)
    a.translateY(distance)
    a.position.x += side
    a.position.y = 0.0065
    group.add(a)
    return a
  }
  const looseData = loose(board.dataPort, 0.058, -0.016)
  const loosePower = loose(board.powerPort, 0.061, 0.019)
  const dataSlack = new Vector3(-0.031, 0, 0.17)
  const powerSlack = new Vector3(0.003, 0, 0.092)
  const data = usb(
    laptop.usbPortAnchor,
    board.dataPort,
    wireColors.data,
    dataSlack,
  )
  const freeData = usb(
    laptop.usbPortAnchor,
    looseData,
    wireColors.data,
    dataSlack,
  )
  const direct = usb(
    charger.portAnchor,
    board.powerPort,
    wireColors.power,
    powerSlack,
  )
  const freePower = usb(
    charger.portAnchor,
    loosePower,
    wireColors.power,
    powerSlack,
  )
  const input = usb(
    charger.portAnchor,
    meter.input,
    wireColors.power,
    new Vector3(0.006, 0, -0.025),
  )
  const output = usb(
    meter.output,
    board.powerPort,
    wireColors.power,
    new Vector3(-0.004, 0, 0.076),
  )
  function setStage(stage: Stage) {
    const plugged = stage.wiring !== "unplugged"
    data.visible = plugged
    direct.visible = stage.wiring === "direct"
    freeData.visible = freePower.visible = !plugged
    meter.group.visible =
      input.visible =
      output.visible =
        stage.wiring === "meter"
    const n = ["Off", "PD check", "Idle", "Holding", "Moving"].indexOf(
      stage.motor,
    )
    screenModes.forEach((s, i) => {
      s.visible = i === n
    })
    laptop.display.material.color.setHex(plugged ? 0x27565c : 0x24383b)
    board.statusLed.material.color.setHex(
      !plugged
        ? STATUS_LED_COLORS.off
        : stage.motor === "Moving"
          ? STATUS_LED_COLORS.running
          : STATUS_LED_COLORS.idle,
    )
    motor.rotor.rotation.y = 0
  }
  return {
    group,
    setStage,
    motor: holder,
    dataPort: board.dataPort,
    powerPort: board.powerPort,
    looseData,
    loosePower,
    meter: meter.group,
    meterInput: meter.input,
    meterOutput: meter.output,
    laptop: laptop.group,
    charger: charger.group,
    mainsExit,
    rotor: motor.rotor,
  }
}
