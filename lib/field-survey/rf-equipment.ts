import { createStandardMaterial } from "lib/scene/primitives"
import {
  CanvasTexture,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  Shape,
  TubeGeometry,
  Vector3,
} from "three"
import { Line2 } from "three/examples/jsm/lines/Line2.js"
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js"
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js"
import { box, paint, rod, sign } from "./shapes"

const nickel = createStandardMaterial({
  color: 0xc3cbd0,
  metalness: 0.45,
  roughness: 0.34,
})
const brass = createStandardMaterial({
  color: 0xd4aa52,
  metalness: 0.36,
  roughness: 0.32,
})
const rubber = paint(0x273332)
const blue = paint(0x096f9b)
const ivory = paint(0xeee4c4)
const coilRadius = 0.078
const cableRadius = 0.0035
const nTail = 0.065
const smaTail = 0.037
const segments = 120

// The socket mating face is the origin; the cable leaves every plug along -X.
function connector(
  section: Group,
  metal: typeof nickel,
  from: number,
  to: number,
  radius: number,
  sides = 16,
) {
  return rod(section, metal, [from, 0, 0], [to, 0, 0], radius, sides)
}
export function createPlug(type: "N" | "SMA") {
  const plug = new Group()
  plug.name = type + "-male cable plug"
  if (type === "N") {
    connector(plug, nickel, 0.003, -0.023, 0.0115, 16)
    for (const x of [-0.003, -0.008, -0.013, -0.018])
      connector(plug, nickel, x, x - 0.0015, 0.0122, 20)
    connector(plug, nickel, -0.023, -0.032, 0.008, 6)
    connector(plug, rubber, -0.032, -0.054, 0.0064)
    connector(plug, blue, -0.054, -nTail, 0.0051)
  } else {
    connector(plug, brass, 0.001, -0.009, 0.006, 6)
    connector(plug, nickel, -0.009, -0.017, 0.0048)
    connector(plug, rubber, -0.017, -0.03, 0.0049)
    connector(plug, blue, -0.03, -smaTail, 0.0043)
  }
  return plug
}

export function createAntennaFeed(antenna: Group) {
  box(antenna, rubber, [0.13, 0.038, 0.041], [-0.07, 0, 0])
  sign(antenna, "TBMA1B", 0.087, 0.018, [-0.065, 0, 0.021])
  const socket = new Group()
  socket.position.x = -0.151
  antenna.add(socket)
  connector(socket, nickel, 0.017, 0.01, 0.0106, 6)
  connector(socket, nickel, 0.01, 0, 0.008)
  connector(socket, ivory, 0, -0.0003, 0.0058)
  connector(socket, rubber, -0.0004, -0.0006, 0.0018)
  return socket
}

// The printed ZA-048 points along +X, with its right-angle SMA at the narrow tip.
export function createLogPeriodicAntenna() {
  const group = new Group()
  const profile = new Shape()
  profile.moveTo(-0.115, -0.122)
  profile.lineTo(-0.105, -0.135)
  profile.lineTo(-0.067, -0.135)
  profile.lineTo(0.115, -0.012)
  profile.lineTo(0.115, 0.012)
  profile.lineTo(-0.067, 0.135)
  profile.lineTo(-0.105, 0.135)
  profile.lineTo(-0.115, 0.122)
  profile.closePath()
  const board = new Mesh(
    new ExtrudeGeometry(profile, { depth: 0.002, bevelEnabled: false }),
    paint(0x35383a),
  )
  board.rotation.x = -Math.PI / 2
  group.add(board)
  const traces = paint(0x1c2021)
  box(group, traces, [0.211, 0.0005, 0.003], [0, 0.0023, 0])
  let x = -0.087
  let length = 0.212
  for (let i = 0; i < 13; i++) {
    box(group, traces, [length * 0.035, 0.0005, length], [x, 0.0024, 0])
    x += length * 0.155
    length *= 0.85
  }
  sign(group, "ZA-048", 0.052, 0.012, [-0.078, 0.003, 0.095]).rotation.x =
    -Math.PI / 2
  const adapter = new Group()
  adapter.position.set(0.11, 0.016, 0)
  group.add(adapter)
  box(adapter, brass, [0.009, 0.016, 0.008], [-0.003, -0.006, 0])
  connector(adapter, brass, 0, -0.012, 0.0035)
  connector(adapter, brass, -0.012, -0.021, 0.006, 6)
  connector(adapter, nickel, -0.021, -0.034, 0.008, 6)
  connector(adapter, nickel, -0.034, -0.042, 0.008)
  const feed = new Object3D()
  feed.position.copy(adapter.position).x -= 0.042
  group.add(feed)
  return { group, feed }
}

function screenDisplay(heading: string) {
  const canvas = document.createElement("canvas")
  canvas.width = 640
  canvas.height = 340
  const ctx = canvas.getContext("2d")!
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  const display = new Mesh(
    new PlaneGeometry(0.085, 0.046),
    new MeshBasicMaterial({ map: texture }),
  )
  let last = ""
  function update(mode: string, vertical: boolean, range: string) {
    const key = mode + (vertical ? "V" : "H") + range
    if (key === last) return
    last = key
    ctx.fillStyle = "#11252b"
    ctx.fillRect(0, 0, 640, 340)
    ctx.fillStyle = "#9fd6bf"
    ctx.font = "600 35px sans-serif"
    ctx.fillText(heading, 23, 54)
    ctx.fillStyle = "#e1eddf"
    ctx.font = "bold 48px sans-serif"
    ctx.fillText(mode, 23, 149)
    ctx.font = "34px sans-serif"
    ctx.fillText(range, 23, 214)
    ctx.strokeStyle = "#446269"
    ctx.beginPath()
    ctx.moveTo(23, 248)
    ctx.lineTo(618, 248)
    ctx.stroke()
    ctx.font = "28px sans-serif"
    ctx.fillStyle = "#a3c5c1"
    ctx.fillText("microSD", 23, 302)
    ctx.fillText(vertical ? "VERTICAL" : "HORIZONTAL", 400, 302)
    texture.needsUpdate = true
  }
  return { display, update }
}

export function createSurveyReceiver(heading = "ULTRA MODE") {
  const group = new Group()
  const body = new Group()
  body.rotation.x = -0.48
  group.add(body)
  const housing = paint(0x272d2f)
  box(body, housing, [0.124, 0.081, 0.025], [0, 0, 0])
  box(body, rubber, [0.126, 0.008, 0.027], [0, -0.036, 0])
  box(body, rubber, [0.126, 0.008, 0.027], [0, 0.036, 0])
  const screen = screenDisplay(heading)
  screen.display.position.set(0.008, 0.004, 0.0132)
  body.add(screen.display)
  sign(body, "tinySA ULTRA+", 0.064, 0.008, [0.024, -0.027, 0.0135], {
    color: "#ecece2",
  })
  sign(body, "ZS407", 0.024, 0.005, [-0.038, -0.028, 0.0135], {
    color: "#a2b6ad",
  })
  function jack(y: number, name: string) {
    const port = new Group()
    port.position.set(-0.069, y, 0)
    body.add(port)
    connector(port, brass, 0.009, 0.005, 0.005, 6)
    connector(port, brass, 0.005, 0, 0.00345)
    connector(port, ivory, 0, -0.0003, 0.00255)
    connector(port, rubber, -0.0004, -0.0006, 0.00085)
    sign(body, name, 0.018, 0.008, [-0.048, y, 0.0135])
    return port
  }
  jack(0.023, "CAL")
  const rfInput = jack(-0.017, "RF")
  box(body, brass, [0.011, 0.0032, 0.008], [0.035, 0.0415, 0])
  box(body, paint(0x844537), [0.0025, 0.012, 0.0016], [0.063, 0.013, 0.0008])
  box(group, rubber, [0.126, 0.009, 0.056], [0, -0.04, 0.002])
  box(group, rubber, [0.096, 0.033, 0.011], [0, -0.019, -0.014])
  return { group, rfInput, screen: screen.display, update: screen.update }
}

// A single receive cable. Keep the run behind the antenna and bring it up the
// outside of the cart, with straight strain-relief sections at both connectors.
export function surveyCoaxPath(nExit: Vector3, smaExit: Vector3) {
  const waypoint = (dx: number, y: number, dz: number) =>
    new Vector3(nExit.x + dx, y, nExit.z + dz)
  return new CatmullRomCurve3(
    [
      nExit.clone(),
      nExit.clone().add(new Vector3(-0.083, 0, 0)),
      waypoint(-0.18, nExit.y, 0),
      waypoint(-0.26, nExit.y - 0.095, 0.02),
      waypoint(-0.29, 0.36, 0.1),
      waypoint(-0.31, 0.081, 0.14),
      waypoint(-0.39, 0.032, 0.2),
      waypoint(-0.48, 0.029, 0.28),
      waypoint(-0.71, 0.031, 0.48),
      waypoint(-1.14, 0.031, 1.09),
      waypoint(-1.58, 0.032, 2.19),
      new Vector3(smaExit.x - 0.31, 0.03, smaExit.z - 0.7),
      new Vector3(smaExit.x - 0.58, 0.03, smaExit.z - 0.37),
      new Vector3(smaExit.x - 0.62, 0.03, smaExit.z - 0.18),
      new Vector3(smaExit.x - 0.63, 0.043, smaExit.z - 0.095),
      new Vector3(smaExit.x - 0.62, 0.115, smaExit.z - 0.04),
      new Vector3(smaExit.x - 0.56, 0.36, smaExit.z + 0.03),
      new Vector3(smaExit.x - 0.29, smaExit.y - 0.07, smaExit.z + 0.03),
      smaExit.clone().add(new Vector3(-0.081, 0, 0)),
      smaExit.clone(),
    ],
    false,
    "centripetal",
  )
}

export function createCalibrationJumper() {
  const group = new Group()
  // A separate, short SMA–SMA lead for the tinySA's self-test at HQ.
  const path = new CatmullRomCurve3([
    new Vector3(-0.044, 0.006, 0),
    new Vector3(-0.052, 0.006, 0.035),
    new Vector3(0, 0.006, 0.058),
    new Vector3(0.052, 0.006, 0.035),
    new Vector3(0.044, 0.006, 0),
  ])
  group.add(new Mesh(new TubeGeometry(path, 30, 0.0021, 6, false), rubber))
  for (const x of [-0.044, 0.044]) {
    const plug = createPlug("SMA")
    plug.rotation.y = Math.PI / 2
    plug.position.set(x, 0.006, -smaTail)
    group.add(plug)
  }
  return group
}

export function createStowedCoax() {
  const group = new Group()
  const turns = 13
  const path: Vector3[] = []
  for (let i = 0; i <= turns * 24; i++) {
    const phi = (i * Math.PI) / 12
    path.push(
      new Vector3(
        Math.cos(phi) * coilRadius,
        (i / (turns * 24) - 0.5) * 0.08,
        Math.sin(phi) * coilRadius,
      ),
    )
  }
  group.add(
    new Mesh(
      new TubeGeometry(
        new CatmullRomCurve3(path),
        turns * 32,
        cableRadius,
        6,
        false,
      ),
      blue,
    ),
  )
  box(group, rubber, [0.025, 0.087, 0.018], [0, 0, coilRadius])
  const n = createPlug("N"),
    sma = createPlug("SMA")
  n.position.copy(path[0]).add(new Vector3(nTail, 0, 0))
  sma.position.copy(path[path.length - 1]).add(new Vector3(smaTail, 0, 0))
  group.add(n, sma)
  return group
}

export function createSurveyCoax(nSocket: Object3D, rfInput: Object3D) {
  const group = new Group()
  const nPlug = createPlug("N")
  nSocket.add(nPlug)
  nPlug.visible = false
  const sma = createPlug("SMA")
  const cable = new Mesh(undefined, blue)
  cable.name = "RF coax jacket"
  group.add(cable, sma)
  const stroke = new LineMaterial({
    color: 0x1385bd,
    linewidth: 3.2,
    alphaToCoverage: true,
  })
  const outline = new Line2(new LineGeometry(), stroke)
  outline.frustumCulled = false
  group.add(outline)
  let curve: CatmullRomCurve3 | undefined
  const nExit = new Vector3(),
    smaExit = new Vector3(),
    direction = new Vector3()
  const nEnd = new Vector3(),
    smaEnd = new Vector3()
  const midpoint = new Vector3()
  function update(paidOut: number, wide: boolean) {
    group.visible = nPlug.visible = paidOut > 0
    if (!group.visible) return
    nSocket.localToWorld(nExit.set(-nTail, 0, 0))
    rfInput.localToWorld(smaExit.set(-smaTail, 0, 0))
    if (
      !curve ||
      nExit.distanceToSquared(nEnd) > 1e-10 ||
      smaExit.distanceToSquared(smaEnd) > 1e-10
    ) {
      nEnd.copy(nExit)
      smaEnd.copy(smaExit)
      curve = surveyCoaxPath(nExit, smaExit)
      cable.geometry.dispose()
      cable.geometry = new TubeGeometry(curve, segments, cableRadius, 8, false)
      const points = curve.getSpacedPoints(segments)
      outline.geometry.dispose()
      outline.geometry = new LineGeometry().setPositions(
        points.flatMap((p) => p.toArray()),
      )
      midpoint.copy(curve.getPointAt(0.54))
    }
    const visibleSegments = Math.round(paidOut * segments)
    cable.geometry.setDrawRange(0, visibleSegments * 8 * 6)
    outline.geometry.instanceCount = visibleSegments
    cable.visible = !wide
    outline.visible = wide
    const progress = visibleSegments / segments
    if (progress >= 1) {
      rfInput.getWorldPosition(sma.position)
      rfInput.getWorldQuaternion(sma.quaternion)
    } else {
      curve.getTangentAt(progress, direction)
      sma.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), direction)
      sma.position
        .copy(curve.getPointAt(progress))
        .addScaledVector(direction, smaTail)
    }
  }
  return { group, midpoint, update }
}
