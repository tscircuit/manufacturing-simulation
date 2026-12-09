import { createBiconicalAntenna } from "lib/field-survey/equipment"
import { createPlug, createSurveyReceiver } from "lib/field-survey/rf-equipment"
import { box, paint, rod, sign } from "lib/field-survey/shapes"
import { FLOOR_PLAN } from "lib/layout/floor-plan"
import { TABLE_PLACEMENTS } from "lib/layout/station-layout"
import { createRoomShell } from "lib/models/room-shell"
import { createStandingDesk } from "lib/models/standing-desk"
import {
  AmbientLight,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  Texture,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { buildBench, makeWoodTable, wireColors } from "./bench"
import {
  dimensions,
  initialGeometry,
  stages,
  type BenchView,
  type Geometry,
  type Stage,
} from "./plan"

const centerX = dimensions.separation + dimensions.envelopeRadius
const tau = 2 * Math.PI

function marker(parent: Object3D, x: number, y: number, z: number) {
  const obj = new Object3D()
  obj.position.set(x, y, z)
  parent.add(obj)
  return obj
}

export function createBenchScene(host: HTMLDivElement, labels: HTMLDivElement) {
  const scene = new Scene()
  scene.background = new Color(0xe9eeea)
  const renderer = new WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  host.appendChild(renderer.domElement)
  const camera = new PerspectiveCamera(37, 1, 0.0015, 90)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.minDistance = 0.065
  controls.maxDistance = 35
  controls.maxPolarAngle = Math.PI * 0.493
  scene.add(
    new HemisphereLight(0xfffaf0, 0xb9c6c9, 1.7),
    new AmbientLight(0xffffff, 0.44),
  )
  const sun = new DirectionalLight(0xffefd9, 2.1)
  sun.position.set(-3.0, 8, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -6,
    right: 7,
    top: 6,
    bottom: -6,
    near: 0.1,
    far: 22,
  })
  sun.shadow.bias = -0.00016
  sun.shadow.normalBias = 0.0004
  scene.add(sun)
  const office = createRoomShell()
  office.group.rotation.y = Math.PI / 2
  office.group.position.set(-5.5, 0, FLOOR_PLAN.widthM / 2)
  office.floorMaterial.color.setHex(0xc0c4bb)
  office.wallMaterial.color.setHex(0xe1e5dc)
  office.group.traverse((o) => {
    o.castShadow = false
  })
  for (const placement of Object.values(TABLE_PLACEMENTS)) {
    const desk = createStandingDesk()
    desk.position.set(placement.centerXM, 0, placement.centerZM)
    desk.rotation.y = placement.ccwYawRadians
    office.group.add(desk)
  }
  scene.add(office.group)
  const windowMark = marker(office.group, 0, 1.5, 8)
  const entry = marker(
    office.group,
    FLOOR_PLAN.widthM,
    0.8,
    FLOOR_PLAN.entryDoorWidthM / 2,
  )
  const wood = paint(0xb88b59),
    tape = paint(0x0f7872),
    ticks = paint(0x6f817c)
  const bench = buildBench()
  const table = makeWoodTable(1.12, 1.06, dimensions.tableHeight)
  table.position.x = centerX
  scene.add(table)
  bench.group.position.set(centerX, dimensions.tableHeight, 0)
  scene.add(bench.group)
  for (let j = 0; j < 84; j++) {
    const a = (tau * j) / 84
    const dash = box(
      table,
      tape,
      [0.024, 0.001, 0.005],
      [
        Math.cos(a) * dimensions.envelopeRadius,
        dimensions.tableHeight + 0.0008,
        Math.sin(a) * dimensions.envelopeRadius,
      ],
    )
    dash.rotation.y = Math.PI / 2 - a
  }
  const edge = marker(
    table,
    -dimensions.envelopeRadius,
    dimensions.tableHeight,
    0,
  )
  const gaugeZ = 0.8
  box(
    scene,
    tape,
    [dimensions.separation, 0.002, 0.022],
    [dimensions.separation / 2, 0.008, gaugeZ],
  )
  for (const x of [0, dimensions.separation]) {
    box(scene, tape, [0.027, 0.003, 0.24], [x, 0.009, gaugeZ])
    for (let z = 0.03; z < gaugeZ - 0.09; z += 0.12)
      box(scene, ticks, [0.009, 0.002, 0.065], [x, 0.007, z])
  }
  for (let x = 0.5; x < dimensions.separation; x += 0.5)
    box(scene, tape, [0.008, 0.003, 0.075], [x, 0.009, gaugeZ])
  const length = sign(
    scene,
    "3.00 m",
    0.59,
    0.16,
    [1.5, 0.013, gaugeZ + 0.16],
    { color: "#14594f", background: "#e7eee2" },
  )
  length.rotation.x = -Math.PI / 2
  const measurement = marker(scene, 1.5, 0.012, gaugeZ)
  // A vertical ruler is next to the table, outside the rotating envelope.
  rod(
    scene,
    ticks,
    [centerX + 0.53, 0.012, 0.56],
    [centerX + 0.53, dimensions.tableHeight, 0.56],
    0.0036,
  )
  for (const y of [0.012, dimensions.tableHeight])
    rod(
      scene,
      ticks,
      [centerX + 0.5, y, 0.56],
      [centerX + 0.56, y, 0.56],
      0.0045,
    )

  const mastX = -0.36
  for (let j = 0; j < 3; j++) {
    const a = (tau * j) / 3
    rod(
      scene,
      wood,
      [mastX, 0.54, 0],
      [mastX + 0.36 * Math.cos(a), 0.016, 0.36 * Math.sin(a)],
      0.018,
    )
  }
  const pole = box(scene, wood, [0.032, 1, 0.032], [mastX, 0.5, 0])
  const carriage = new Group()
  scene.add(carriage)
  rod(carriage, wood, [mastX, 0, 0], [-0.11, 0, 0], 0.012)
  box(carriage, tape, [0.059, 0.067, 0.061], [mastX, 0, 0])
  const head = createBiconicalAntenna()
  carriage.add(head.antenna)
  const nPlug = createPlug("N")
  head.feed.add(nPlug)
  const rxTable = makeWoodTable(0.55, 0.43, 0.74)
  rxTable.position.set(-0.94, 0, -0.48)
  scene.add(rxTable)
  const receiver = createSurveyReceiver("RF INPUT")
  receiver.group.position.set(-0.94, 0.788, -0.49)
  scene.add(receiver.group)
  const sma = createPlug("SMA")
  receiver.rfInput.add(sma)
  const rf = paint(wireColors.coax),
    ac = paint(0x51544d)
  const coax = new Mesh(undefined, rf)
  const cord = new Mesh(undefined, ac)
  scene.add(coax, cord)
  const wallZ = -FLOOR_PLAN.widthM / 2 + 0.022
  const wallX = centerX + 1.0
  box(scene, paint(0xe9e8db), [0.08, 0.114, 0.01], [wallX, 0.32, wallZ])
  box(scene, ac, [0.042, 0.043, 0.052], [wallX, 0.32, wallZ + 0.026])
  function rewire() {
    const start = nPlug.localToWorld(new Vector3(-0.065, 0, 0))
    const end = sma.localToWorld(new Vector3(-0.037, 0, 0))
    const points = [
      start,
      start.clone().add(new Vector3(-0.085, -0.01, 0)),
      new Vector3(mastX - 0.12, start.y * 0.78, -0.025),
      new Vector3(mastX - 0.21, 0.13, -0.085),
      new Vector3(-0.64, 0.013, -0.19),
      new Vector3(-1.23, 0.012, -0.31),
      new Vector3(-1.25, 0.16, -0.47),
      new Vector3(-1.24, 0.71, -0.5),
      end.clone().add(new Vector3(-0.085, 0, 0)),
      end,
    ]
    coax.geometry.dispose()
    coax.geometry = new TubeGeometry(
      new CatmullRomCurve3(points),
      64,
      0.005,
      8,
      false,
    )
  }
  function routeMains() {
    const p = bench.mainsExit.getWorldPosition(new Vector3())
    const tail = bench.mainsExit.localToWorld(new Vector3(0, 0.036, 0))
    const far = centerX + 0.6
    const startAngle = Math.atan2(tail.z, tail.x - centerX)
    const rearAngle = -0.43
    const turn = Math.atan2(
      Math.sin(rearAngle - startAngle),
      Math.cos(rearAngle - startAngle),
    )
    const aroundRim = Array.from({ length: 13 }, (_, i) => {
      const a = startAngle + (turn * i) / 12
      return new Vector3(
        centerX + 0.5 * Math.cos(a),
        dimensions.tableHeight + 0.009,
        0.5 * Math.sin(a),
      )
    })
    const path = [
      p,
      tail,
      ...aroundRim,
      new Vector3(far - 0.065, dimensions.tableHeight + 0.008, -0.33),
      new Vector3(far, dimensions.tableHeight - 0.04, -0.44),
      new Vector3(far + 0.06, 0.15, -0.51),
      new Vector3(far + 0.15, 0.012, -0.61),
      new Vector3(wallX + 0.09, 0.012, wallZ + 0.31),
      new Vector3(wallX, 0.05, wallZ + 0.1),
      new Vector3(wallX, 0.3, wallZ + 0.075),
    ]
    cord.geometry.dispose()
    cord.geometry = new TubeGeometry(
      new CatmullRomCurve3(path),
      72,
      0.0046,
      7,
      false,
    )
  }

  const anchors = {
    bench: bench.motor,
    antenna: head.antenna,
    receiver: receiver.rfInput,
    measure: measurement,
    edge,
    charger: bench.charger,
    laptop: bench.laptop,
    meter: bench.meter,
    input: bench.meterInput,
    output: bench.meterOutput,
    data: bench.dataPort,
    power: bench.powerPort,
    window: windowMark,
    entry,
  }
  type Key = keyof typeof anchors
  const elements = Array.from(
    labels.querySelectorAll<HTMLElement>("[data-pin]"),
  ).map((el) => ({
    el,
    key: el.dataset.pin as Key,
    leader: el.querySelector("i")!,
  }))
  type Offset = Partial<Record<Key, [number, number]>>
  const captions: Record<BenchView, Offset> = {
    Layout: {
      bench: [15, -48],
      antenna: [16, -40],
      receiver: [-28, 27],
      measure: [0, 20],
      edge: [-19, 31],
    },
    "Floor plan": {
      bench: [26, -21],
      antenna: [34, -25],
      receiver: [-42, 24],
      entry: [16, 23],
      window: [0, 20],
    },
    Wiring: {
      charger: [12, -27],
      laptop: [-10, -26],
      meter: [30, 47],
      bench: [-32, 37],
    },
    "Motor ports": { data: [-45, 35], power: [50, 35] },
    "PD meter": { output: [-32, -49], input: [32, -49] },
    Antenna: { antenna: [0, -68] },
    tinySA: { receiver: [-50, 42] },
  }
  let stage: Stage = stages[0],
    geometry: Geometry = { ...initialGeometry },
    view: BenchView = "Layout"
  let dirty = true
  const anchor = new Vector3(),
    target = new Vector3(),
    offset = new Vector3()
  function frame(next: BenchView) {
    view = next
    const aspect = Math.max(0.5, camera.aspect)
    if (view === "Layout") {
      target.set(1.2, 0.54, 0)
      offset.set(0.59, 3.7 * Math.max(1, 1.69 / aspect), 2.25)
    } else if (view === "Floor plan") {
      target.set(1.65, 0, 0)
      offset.set(0, Math.max(11.8, 27.0 / aspect), 0.03)
    } else if (view === "Antenna") {
      target.set(-0.12, geometry.height, 0)
      offset.set(0.41, 0.28, 0.79).multiplyScalar(Math.max(1, 1.1 / aspect))
    } else if (view === "tinySA") {
      target.copy(receiver.group.getWorldPosition(anchor))
      offset.set(-0.088, 0.099, 0.224).multiplyScalar(Math.max(1, 1.2 / aspect))
    } else {
      if (view === "Wiring") {
        target.set(0, 0.045, -0.01)
        offset.set(-0.05, 0.62, 0.72)
      } else if (view === "PD meter") {
        target.set(0.145, 0.009, 0.055)
        offset.set(0.012, 0.113, 0.117)
      } else if (stage.wiring === "unplugged") {
        target.set(0.009, 0.023, 0.133)
        offset.set(0.041, 0.132, 0.265)
      } else {
        target.set(0.009, 0.032, 0.084)
        offset.set(0.031, 0.056, 0.148)
      }
      bench.group.localToWorld(target)
      offset
        .applyAxisAngle(new Vector3(0, 1, 0), bench.group.rotation.y)
        .multiplyScalar(Math.max(1, 1.28 / aspect))
    }
    controls.target.copy(target)
    camera.position.copy(target).add(offset)
    controls.update()
    dirty = true
  }
  function set(s: Stage, g: Geometry) {
    const rewired = s.wiring !== stage.wiring
    const turn = g.azimuth !== geometry.azimuth
    const lift = g.height !== geometry.height
    const roll = g.vertical !== geometry.vertical
    const first = coax.geometry.type !== "TubeGeometry"
    stage = s
    geometry = g
    bench.group.rotation.y = (g.azimuth * Math.PI) / 180
    bench.setStage(s)
    anchors.data = s.wiring === "unplugged" ? bench.looseData : bench.dataPort
    anchors.power =
      s.wiring === "unplugged" ? bench.loosePower : bench.powerPort
    carriage.position.y = g.height
    pole.scale.y = g.height
    pole.position.y = g.height / 2
    head.antenna.rotation.x = g.vertical ? -Math.PI / 2 : 0
    receiver.update(
      s.motor === "Off"
        ? s.id === "background"
          ? "BACKGROUND"
          : "READY"
        : s.motor.toUpperCase(),
      g.vertical,
      g.band,
    )
    if (first || lift || roll) rewire()
    if (first || turn) routeMains()
    if (
      (lift && view === "Antenna") ||
      (rewired && view === "Motor ports") ||
      (turn &&
        (view === "Wiring" || view === "Motor ports" || view === "PD meter"))
    )
      frame(view)
    dirty = true
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
    frame(view)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  controls.addEventListener("change", () => {
    dirty = true
  })
  function draw(ms: number) {
    if (stage.motor === "Moving") {
      bench.rotor.rotation.y = Math.sin(ms / 1100) * Math.PI * 1.25
      dirty = true
    }
    if (!dirty) return
    dirty = false
    camera.updateMatrixWorld()
    const w = host.clientWidth,
      h = host.clientHeight
    for (const { el, key, leader } of elements) {
      const delta = captions[view][key]
      el.hidden = !delta || (key === "meter" && stage.wiring !== "meter")
      if (el.hidden || !delta) continue
      anchors[key].getWorldPosition(anchor).project(camera)
      const px = (anchor.x * 0.5 + 0.5) * w,
        py = (0.5 - anchor.y * 0.5) * h
      if (
        anchor.z < -1 ||
        anchor.z > 1 ||
        px < 2 ||
        px > w - 2 ||
        py < 2 ||
        py > h - 2
      ) {
        el.hidden = true
        continue
      }
      const width = el.offsetWidth
      const x = Math.min(
        Math.max(px + delta[0], width / 2 + 4),
        w - width / 2 - 4,
      )
      const y = Math.min(Math.max(py + delta[1], 14), h - 15)
      el.style.left = x + "px"
      el.style.top = y + "px"
      leader.style.width = Math.hypot(px - x, py - y) + "px"
      leader.style.transform = "rotate(" + Math.atan2(py - y, px - x) + "rad)"
    }
    renderer.render(scene, camera)
  }
  set(stage, geometry)
  resize()
  renderer.setAnimationLoop(draw)
  return {
    set,
    frame,
    dispose() {
      renderer.setAnimationLoop(null)
      observer.disconnect()
      controls.dispose()
      const geos = new Set<Mesh["geometry"]>(),
        mats = new Set<import("three").Material>(),
        textures = new Set<Texture>()
      scene.traverse((o) => {
        if (o instanceof Mesh) {
          geos.add(o.geometry)
          for (const m of Array.isArray(o.material)
            ? o.material
            : [o.material]) {
            mats.add(m)
            if (m.map instanceof Texture) textures.add(m.map)
          }
        }
      })
      for (const g of geos) g.dispose()
      for (const m of mats) m.dispose()
      for (const t of textures) t.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
