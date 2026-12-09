import { createBackfaceSpacer } from "lib/models/backface-spacer"
import {
  createControllerPcb,
  STATUS_LED_COLORS,
} from "lib/models/controller-pcb"
import {
  createNema17Motor,
  NEMA17,
  createM3Screw,
  LONG_SCREW_SHANK_M,
} from "lib/models/nema17-motor"
import { createQcCradle, QC_CRADLE } from "lib/models/qc-cradle"
import { createQcLaptop } from "lib/models/qc-laptop"
import { createUsbCPlug, createJstPlug, type CablePlug } from "lib/models/plugs"
import { createFlexCable, updateFlexCable } from "lib/models/flex-cable"
import type { Vec3Tuple } from "lib/scene/primitives"
import { createCoiledUsbCable } from "lib/models/coiled-usb-cable"
import {
  BLACK_PLASTIC_MATERIAL,
  STEEL_MATERIAL,
} from "lib/scene/shared-materials"
import { Group, Object3D, Quaternion, Vector3 } from "three"
import {
  createAntennaFeed,
  createCalibrationJumper,
  createLogPeriodicAntenna,
  createStowedCoax,
} from "./rf-equipment"
import { clamp, ease } from "./plan"
import { box, paint, rod, sign } from "./shapes"

const graphite = paint(0x343c3d)
const rubber = paint(0x242b2c)
const rim = paint(0x86918d)
const orange = paint(0xe37b39)
const birch = paint(0xd6ab70)
const metal = STEEL_MATERIAL

// Capture the plug and wire positions in the table's local frame before the
// whole table is folded or moved. The existing factory plug models define the mouths.
export function benchLead(
  table: Group,
  source: Object3D,
  destination: Object3D,
  start: CablePlug,
  end: CablePlug,
  slack: Vector3,
  color: number,
) {
  const group = new Group()
  table.add(group)
  source.add(start.group)
  destination.add(end.group)
  group.attach(start.group)
  group.attach(end.group)
  const flex = createFlexCable({
    startAnchor: start.wireAnchor,
    endAnchor: end.wireAnchor,
    radiusM: 0.0021,
    slackOffset: slack,
    minYM: 0.0022,
    leadLengthM: 0.012,
    color,
  })
  updateFlexCable(flex)
  group.add(flex.wire)
  return group
}

function tablePort(
  parent: Group,
  x: number,
  y: number,
  z: number,
  direction: Vector3,
) {
  const port = new Object3D()
  port.position.set(x, y, z)
  port.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction)
  parent.add(port)
  return port
}

export function createTapeHousing() {
  const group = new Group()
  box(group, orange, [0.083, 0.063, 0.033], [0, 0.032, 0])
  box(group, rubber, [0.087, 0.013, 0.037], [0, 0.009, 0])
  sign(group, "TAPE", 0.056, 0.021, [0, 0.036, 0.017])
  return group
}

// Uline H-2504BL: 45 × 25 × 33 in, with two deep trays and 5 in casters.
// Local +Z is the rolling direction and the push handle is at the rear.
export function createSurveyCart() {
  const group = new Group()
  const wheels: Group[] = []
  for (const y of [0.23, 0.77]) {
    box(group, graphite, [0.63, 0.032, 0.91], [0, y, 0.045])
    for (const x of [-0.308, 0.308]) {
      box(group, graphite, [0.024, 0.074, 0.92], [x, y + 0.028, 0.045])
      box(group, rubber, [0.03, 0.01, 0.925], [x, y + 0.064, 0.045])
    }
    for (const z of [-0.407, 0.497])
      box(group, graphite, [0.63, 0.071, 0.025], [0, y + 0.028, z])
  }
  for (const x of [-0.265, 0.265]) {
    for (const z of [-0.35, 0.43]) {
      box(group, graphite, [0.06, 0.52, 0.06], [x, 0.51, z])
      box(group, metal, [0.072, 0.017, 0.096], [x, 0.201, z])
      for (const dx of [-0.035, 0.035])
        box(group, rim, [0.011, 0.132, 0.039], [x + dx, 0.127, z])
      const wheel = new Group()
      wheel.position.set(x, 0.0635, z)
      rod(wheel, rubber, [-0.03, 0, 0], [0.03, 0, 0], 0.0635, 20)
      for (const side of [-1, 1]) {
        rod(wheel, rim, [side * 0.03, 0, 0], [side * 0.033, 0, 0], 0.039, 16)
        box(wheel, graphite, [0.003, 0.009, 0.029], [side * 0.034, 0, 0.013])
      }
      wheels.push(wheel)
      group.add(wheel)
    }
    rod(group, graphite, [x, 0.785, -0.4], [x, 0.817, -0.608], 0.027)
  }
  rod(group, rubber, [-0.271, 0.816, -0.608], [0.271, 0.816, -0.608], 0.026, 14)
  for (const side of [-1, 1])
    sign(group, "ULINE", 0.19, 0.05, [side * 0.324, 0.803, 0.06], {
      yaw: (side * Math.PI) / 2,
      background: "#f2eee2",
      color: "#182a36",
    })
  // The supplied aluminum antenna case and the field log travel on the cart.
  const alloy = paint(0xb4bbb3)
  box(group, alloy, [0.28, 0.155, 0.52], [-0.14, 0.324, 0.056])
  box(group, rim, [0.286, 0.012, 0.525], [-0.14, 0.368, 0.056])
  for (const z of [-0.12, 0.22])
    box(group, metal, [0.019, 0.053, 0.037], [-0.286, 0.362, z])
  rod(group, rubber, [-0.293, 0.324, -0.005], [-0.293, 0.324, 0.1], 0.01)
  sign(group, "TEKBOX", 0.15, 0.041, [-0.14, 0.329, 0.318], {
    color: "#344941",
  })
  box(group, birch, [0.15, 0.012, 0.19], [-0.16, 0.795, -0.295])
  box(group, paint(0xf2ead4), [0.137, 0.005, 0.172], [-0.16, 0.804, -0.291])
  for (const [label, z] of [
    ["FIELD LOG", -0.344],
    ["Ambient   H / V", -0.306],
    ["Hold        H / V", -0.282],
    ["Step        H / V", -0.258],
  ] as const) {
    sign(group, label, 0.12, 0.016, [-0.16, 0.808, z], {
      color: "#29473c",
    }).rotation.x = -Math.PI / 2
  }
  rod(group, orange, [-0.056, 0.803, -0.364], [-0.056, 0.803, -0.23], 0.003)
  const jumper = createCalibrationJumper()
  jumper.position.set(0.18, 0.79, 0.378)
  group.add(jumper)
  return { group, wheels }
}

export function createMountedMotor() {
  const motor = createNema17Motor()
  const board = createControllerPcb()
  const spacer = createBackfaceSpacer()
  spacer.position.y = NEMA17.backfaceHeightM
  board.group.position.y = NEMA17.backfaceHeightM + 0.004
  motor.group.add(spacer, board.group)
  for (const screw of motor.stockScrews) {
    screw.group.visible = false
    const long = createM3Screw({ shankLengthM: LONG_SCREW_SHANK_M })
    long.position.copy(screw.group.position)
    long.position.y = board.group.position.y + 0.0016
    motor.group.add(long)
  }
  return { motor, board }
}

// The motor origin projects onto the centre of the wooden table.
export function createMotorTable({ keepLeadsConnectedWhenOff = false } = {}) {
  const group = new Group()
  const top = new Group()
  group.add(top)
  const surface = box(top, birch, [0.78, 0.024, 0.49], [0, -0.012, 0])
  const legs = new Group()
  for (const x of [-0.235, 0.235]) {
    for (const z of [-0.15, 0.15])
      rod(legs, birch, [x, -0.02, z], [x * 1.32, -0.79, z * 1.35], 0.015)
    rod(legs, birch, [x * 1.24, -0.56, -0.185], [x * 1.24, -0.56, 0.185], 0.01)
  }
  top.add(legs, createQcCradle())
  const { motor, board } = createMountedMotor()
  motor.group.rotation.x = -Math.PI / 2
  motor.group.position.set(0, QC_CRADLE.motorAxisHeightM, 0.016)
  box(motor.rotor, orange, [0.024, 0.0025, 0.003], [0.01, -0.018, 0])
  top.add(motor.group)
  const laptop = createQcLaptop()
  laptop.group.position.set(0.21, 0, -0.015)
  top.add(laptop.group)
  const lid = laptop.display.parent!
  const laptopTitle = sign(
    lid,
    "NEMA17 MOTOR CONTROL",
    0.242,
    0.027,
    [0, 0.154, 0.0014],
  )
  const modes = [
    keepLeadsConnectedWhenOff ? "Controller off" : "USB disconnected",
    "Holding",
    "Stepping",
  ].map((label) =>
    sign(lid, label, 0.225, 0.042, [0, 0.097, 0.0014], {
      color: "#e0d7ad",
    }),
  )
  box(top, graphite, [0.082, 0.034, 0.145], [-0.18, 0.017, 0.025])
  sign(top, "PD", 0.048, 0.019, [-0.18, 0.018, 0.099], {
    background: "#273b39",
  })
  const bankPort = tablePort(top, -0.165, 0.018, 0.098, new Vector3(0, 0, 1))
  const loosePower = tablePort(top, -0.078, 0.006, 0.078, new Vector3(-1, 0, 0))
  const looseData = tablePort(top, -0.067, 0.006, -0.071, new Vector3(0, 0, -1))
  function usbLeads(connected: boolean) {
    const group = new Group()
    top.add(group)
    const powerColor = 0x263b37,
      dataColor = 0x658497
    group.add(
      benchLead(
        top,
        bankPort,
        connected ? board.powerPort : loosePower,
        createUsbCPlug({ overmoldColor: powerColor }),
        createUsbCPlug({ overmoldColor: powerColor }),
        new Vector3(-0.035, 0, 0.064),
        powerColor,
      ),
    )
    group.add(
      benchLead(
        top,
        laptop.usbPortAnchor,
        connected ? board.dataPort : looseData,
        createUsbCPlug({ overmoldColor: dataColor }),
        createUsbCPlug({ overmoldColor: dataColor }),
        new Vector3(-0.028, 0, -0.105),
        dataColor,
      ),
    )
    return group
  }
  const plugged = usbLeads(true),
    unplugged = usbLeads(false)
  const stowed = new Group()
  top.add(stowed)
  for (const z of [-0.083, 0.1]) {
    const coil = createCoiledUsbCable()
    coil.position.set(-0.08, 0.009, z)
    stowed.add(coil)
  }
  benchLead(
    top,
    motor.cableSocket,
    board.motorHeader,
    createJstPlug({ pinCount: 6 }),
    createJstPlug({ pinCount: 4 }),
    new Vector3(0.035, 0.05, 0),
    0x343e3e,
  )
  return {
    group,
    update(open: number, on: boolean, spinning: boolean, phaseTime: number) {
      legs.scale.y = Math.max(0.015, open)
      surface.scale.x = 0.79 + 0.21 * open
      lid.rotation.x = 1.53 - 1.88 * open
      board.statusLed.material.color.setHex(
        !on
          ? STATUS_LED_COLORS.off
          : spinning
            ? STATUS_LED_COLORS.running
            : STATUS_LED_COLORS.idle,
      )
      motor.rotor.rotation.y = spinning ? phaseTime * 13 : 0
      laptopTitle.visible = open > 0.95
      for (const [i, label] of modes.entries())
        label.visible = open > 0.95 && i === (!on ? 0 : spinning ? 2 : 1)
      plugged.visible = open > 0.75 && (on || keepLeadsConnectedWhenOff)
      unplugged.visible = open > 0.75 && !on && !keepLeadsConnectedWhenOff
      stowed.visible = open <= 0.75
      laptop.display.material.color.setHex(on ? 0x276b70 : 0x203337)
    },
  }
}

export function createBiconicalAntenna() {
  const antenna = new Group()
  for (const side of [-1, 1]) {
    const rimPoints: Vec3Tuple[] = []
    for (let i = 0; i < 8; i++) {
      const phi = (Math.PI * i) / 4
      const end: Vec3Tuple = [
        0.08 * Math.cos(phi),
        0.08 * Math.sin(phi),
        side * 0.205,
      ]
      rod(antenna, metal, [0, 0, side * 0.014], end, 0.003)
      rimPoints.push(end)
    }
    for (let j = 0; j < 8; j++)
      rod(antenna, metal, rimPoints[j], rimPoints[(j + 1) % 8], 0.0023)
  }
  rod(antenna, BLACK_PLASTIC_MATERIAL, [0, 0, -0.035], [0, 0, 0.035], 0.017)
  const feed = createAntennaFeed(antenna)
  return { antenna, feed }
}

export function createSurveyAntenna() {
  const group = new Group()
  const mast = new Group()
  group.add(mast)
  rod(mast, metal, [0, 0.24, 0], [0, 0.96, 0], 0.016)
  rod(mast, graphite, [0, 0.82, 0], [0, 1.18, 0], 0.011)
  rod(mast, orange, [0, 0.8, 0], [0, 0.84, 0], 0.024)
  const legs: Group[] = []
  for (let i = 0; i < 3; i++) {
    const joint = new Group()
    joint.position.y = 0.52
    joint.rotation.y = (i * Math.PI * 2) / 3
    const leg = new Group()
    rod(leg, graphite, [0, 0, 0], [0, -0.6, 0], 0.01)
    rod(leg, rubber, [0, -0.565, 0], [0, -0.6, 0], 0.017)
    joint.add(leg)
    group.add(joint)
    legs.push(leg)
  }
  // Roll the mounted antenna about the line of sight to the motor (+X).
  const head = new Group()
  head.position.y = 1.18
  mast.add(head)
  const { antenna, feed: lowerFeed } = createBiconicalAntenna()
  const upper = createLogPeriodicAntenna()
  const feed = new Object3D()
  head.add(antenna, upper.group, feed)
  const tray = new Vector3()
  const trayRotation = new Quaternion()
  const mounted = new Quaternion()
  const coil = createStowedCoax()
  coil.position.set(0, 0.55, 0.097)
  group.add(coil)
  return {
    group,
    feed,
    update(
      open: number,
      vertical: number,
      paidOut: number,
      swap: number,
      trayWorld: Vector3,
      cartRotation: Quaternion,
    ) {
      coil.visible = paidOut < 1
      const remaining = Math.min(1, (1 - paidOut) * 2.4)
      coil.scale.set(remaining, 1 - paidOut, remaining)
      for (const leg of legs) leg.rotation.x = -0.07 - 0.46 * open
      head.rotation.x = (-vertical * Math.PI) / 2
      head.worldToLocal(tray.copy(trayWorld))
      head.getWorldQuaternion(trayRotation).invert().multiply(cartRotation)

      // Bring the spare from the cart, then return the biconical to its case.
      const upperTravel = ease(swap / 0.56)
      const lowerTravel = ease((swap - 0.44) / 0.56)
      upper.group.position.copy(tray).multiplyScalar(1 - upperTravel)
      upper.group.position.y += 0.34 * Math.sin(Math.PI * upperTravel)
      upper.group.quaternion.copy(trayRotation).slerp(mounted, upperTravel)
      antenna.visible = lowerTravel < 1
      antenna.position.copy(tray).multiplyScalar(lowerTravel)
      antenna.position.z -= 0.19 * Math.sin(Math.PI * lowerTravel)
      antenna.quaternion.copy(mounted).slerp(trayRotation, lowerTravel)

      // Only the antenna end is unplugged. Leave the SMA on the cart seated.
      const change = clamp((swap - 0.25) / 0.5)
      const lift = Math.sin(Math.PI * change)
      feed.position
        .copy(lowerFeed.position)
        .lerp(upper.feed.position, ease(change))
      feed.position.x -= 0.16 * lift
      feed.position.y += 0.07 * lift
    },
  }
}
