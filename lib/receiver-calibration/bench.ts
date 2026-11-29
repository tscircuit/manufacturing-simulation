import { box, paint, rod, sign } from "lib/field-survey/shapes"
import { WORK_TABLE } from "lib/layout/station-layout"
import { createQcLaptop } from "lib/models/qc-laptop"
import { createStandingDesk } from "lib/models/standing-desk"
import { createStandardMaterial, type Vec3Tuple } from "lib/scene/primitives"
import {
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  EdgesGeometry,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Material,
  Mesh,
  OrthographicCamera,
  PCFSoftShadowMap,
  Scene,
  SRGBColorSpace,
  Texture,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { StageId } from "./procedure"

export function createCalibrationBench(
  host: HTMLDivElement,
  labels: HTMLSpanElement[],
) {
  const renderer = new WebGLRenderer({
    antialias: true,
    powerPreference: "low-power",
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.domElement.setAttribute(
    "aria-label",
    "3D calibration bench with connected instruments",
  )
  host.appendChild(renderer.domElement)
  const scene = new Scene()
  scene.background = new Color(0xe2e7e4)
  scene.add(new HemisphereLight(0xfff8e8, 0xb6c8cf, 2.05))
  const key = new DirectionalLight(0xffefd8, 2.25)
  key.position.set(-1.1, 2.7, 1.3)
  key.castShadow = true
  Object.assign(key.shadow.camera, {
    left: -1.3,
    right: 1.3,
    top: 1,
    bottom: -1,
    near: 0.3,
    far: 6,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.normalBias = 0.0015
  scene.add(key)
  const desk = createStandingDesk()
  desk.position.y = -WORK_TABLE.topHeightM
  scene.add(desk)

  const bench = new Group()
  scene.add(bench)
  const navy = paint(0x243645)
  const metal = createStandardMaterial({
    color: 0xa7b4bf,
    metalness: 0.42,
    roughness: 0.42,
  })
  const panel = paint(0xd3d9d8)
  const dark = paint(0x242d37)
  const brass = createStandardMaterial({ color: 0xdeaa57, metalness: 0.5 })
  const amber = paint(0xf3b65a)
  const blue = paint(0x07739c)
  const power = paint(0x56636e)
  const mint = paint(0x2c6667)
  box(bench, mint, [1.32, 0.007, 0.64], [0, 0.0035, -0.012])
  const grid = paint(0x467d7b)
  for (let i = -12; i <= 12; i++)
    box(bench, grid, [0.001, 0.0004, 0.57], [i * 0.05, 0.0073, -0.012])
  for (let i = -5; i <= 5; i++)
    box(bench, grid, [1.23, 0.0004, 0.001], [0, 0.0073, i * 0.05 - 0.012])
  bench.position.y = 0.001
  const deck = new Group()
  deck.position.y = 0.008
  bench.add(deck)

  function lead(
    parent: Group,
    points: Vec3Tuple[],
    material = blue,
    radius = 0.005,
  ) {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
    const mesh = new Mesh(
      new TubeGeometry(curve, 48, radius, 8, false),
      material,
    )
    mesh.castShadow = true
    parent.add(mesh)
  }

  function makeSource(pulsed: boolean) {
    const unit = new Group()
    box(unit, navy, [0.394, 0.142, 0.222], [0, 0.078, 0])
    box(unit, panel, [0.38, 0.131, 0.008], [0, 0.078, 0.112])
    for (const x of [-0.185, 0.185])
      box(unit, dark, [0.019, 0.162, 0.229], [x, 0.081, 0])
    for (let i = 0; i < 16; i++)
      box(
        unit,
        dark,
        [0.0033, 0.0008, 0.092],
        [-0.117 + i * 0.014, 0.149, -0.029],
      )
    box(unit, dark, [0.183, 0.088, 0.006], [-0.066, 0.078, 0.118])
    sign(
      unit,
      pulsed ? "PULSE OUT" : "CW   2.400 GHz",
      0.157,
      0.025,
      [-0.066, 0.089, 0.122],
      { color: "#b7f2ce" },
    )
    sign(
      unit,
      pulsed ? "EMI CALIBRATOR" : "RF GENERATOR",
      0.12,
      0.013,
      [-0.065, 0.057, 0.122],
      { color: "#8faeaa" },
    )
    for (let i = 0; i < 9; i++)
      box(
        unit,
        navy,
        [0.014, 0.007, 0.004],
        [0.046 + (i % 3) * 0.02, 0.105 - Math.floor(i / 3) * 0.017, 0.119],
      )
    rod(unit, dark, [0.139, 0.1, 0.116], [0.139, 0.1, 0.133], 0.017, 24)
    rod(unit, metal, [0.128, 0.038, 0.115], [0.128, 0.038, 0.134], 0.011, 12)
    rod(unit, brass, [0.128, 0.038, 0.134], [0.128, 0.038, 0.148], 0.012, 6)
    sign(unit, "RF OUT", 0.045, 0.009, [0.126, 0.059, 0.118], {
      color: "#293d44",
    })
    unit.position.set(-0.335, 0, -0.05)
    deck.add(unit)
    return unit
  }
  const cw = makeSource(false)
  const pulse = makeSource(true)

  const laptop = createQcLaptop()
  laptop.group.position.set(0.235, 0, -0.18)
  deck.add(laptop.group)
  const screen = document.createElement("canvas")
  screen.width = 640
  screen.height = 365
  const screenTexture = new CanvasTexture(screen)
  screenTexture.colorSpace = SRGBColorSpace
  laptop.display.material.color.set(0xffffff)
  laptop.display.material.map = screenTexture
  function updateScreen(mode: string) {
    const ctx = screen.getContext("2d")!
    ctx.fillStyle = "#10262f"
    ctx.fillRect(0, 0, 640, 365)
    ctx.fillStyle = "#253e47"
    ctx.fillRect(0, 0, 640, 64)
    ctx.fillStyle = "#e2ebe9"
    ctx.font = "600 26px sans-serif"
    ctx.fillText("RF BENCH", 24, 43)
    ctx.fillStyle = "#93ddcb"
    ctx.font = "500 36px sans-serif"
    ctx.fillText(mode, 24, 150)
    ctx.fillStyle = "#94aeb0"
    ctx.font = "24px sans-serif"
    ctx.fillText("Calibration simulation", 24, 199)
    screenTexture.needsUpdate = true
  }
  const supply = new Group()
  supply.position.set(0.49, 0, -0.17)
  box(supply, dark, [0.095, 0.046, 0.12], [0, 0.023, 0])
  sign(supply, "5 V DC", 0.069, 0.019, [0, 0.023, 0.0605])
  deck.add(supply)
  // The two AC leads end in a bench strip. Its own cord drops behind the desk.
  box(deck, panel, [0.47, 0.023, 0.049], [-0.072, 0.013, -0.338])
  for (const x of [-0.24, -0.147, -0.054, 0.039, 0.132])
    box(deck, dark, [0.028, 0.001, 0.019], [x, 0.025, -0.338])
  box(deck, navy, [0.028, 0.027, 0.024], [0.132, 0.04, -0.338])
  lead(
    deck,
    [
      [-0.307, 0.014, -0.338],
      [-0.34, 0.014, -0.34],
      [-0.37, 0.001, -0.38],
      [-0.38, -0.08, -0.405],
      [-0.38, -0.65, -0.405],
    ],
    power,
    0.004,
  )
  lead(
    deck,
    [
      [0.52, 0.02, -0.225],
      [0.51, 0.009, -0.285],
      [0.45, 0.007, -0.315],
      [0.2, 0.012, -0.327],
      [0.132, 0.052, -0.338],
    ],
    power,
    0.004,
  )
  const sourcePower = new Group()
  deck.add(sourcePower)
  box(sourcePower, navy, [0.028, 0.027, 0.024], [-0.24, 0.04, -0.338])
  lead(
    sourcePower,
    [
      [-0.49, 0.045, -0.16],
      [-0.5, 0.015, -0.22],
      [-0.45, 0.007, -0.29],
      [-0.3, 0.01, -0.318],
      [-0.24, 0.052, -0.338],
    ],
    power,
    0.004,
  )

  // The cable end is the same physical reference plane for the sensor and pad.
  const planeX = 0.076
  const jackY = 0.035
  const jackZ = 0.108
  const cableEnd: Vec3Tuple = [planeX - 0.023, jackY, jackZ]
  const driven = new Group()
  deck.add(driven)
  lead(driven, [
    [-0.207, 0.038, 0.098],
    [-0.207, 0.032, 0.147],
    [-0.172, 0.009, 0.208],
    [-0.06, 0.009, 0.216],
    [0.008, 0.026, 0.12],
    cableEnd,
  ])
  rod(driven, metal, cableEnd, [planeX, jackY, jackZ], 0.012, 12)
  const pad = new Group()
  deck.add(pad)
  rod(pad, metal, [planeX, jackY, jackZ], [0.204, jackY, jackZ], 0.01, 12)
  rod(pad, navy, [0.092, jackY, jackZ], [0.179, jackY, jackZ], 0.017, 16)
  for (const x of [0.098, 0.111, 0.165, 0.177])
    rod(pad, metal, [x, jackY, jackZ], [x + 0.003, jackY, jackZ], 0.018, 16)
  rod(pad, brass, [0.185, jackY, jackZ], [0.204, jackY, jackZ], 0.013, 8)
  const sensor = new Group()
  deck.add(sensor)
  rod(sensor, metal, [planeX, jackY, jackZ], [0.112, jackY, jackZ], 0.013, 12)
  box(sensor, panel, [0.13, 0.052, 0.059], [0.173, 0.029, jackZ])
  box(sensor, navy, [0.073, 0.001, 0.042], [0.176, 0.0555, jackZ])
  sign(sensor, "RF SENSOR", 0.097, 0.018, [0.175, 0.03, jackZ + 0.03], {
    color: "#253b45",
  })
  lead(
    sensor,
    [
      [0.239, 0.031, jackZ],
      [0.26, 0.022, 0.074],
      [0.225, 0.006, 0.032],
      [0.075, 0.006, -0.01],
      [0.051, 0.009, -0.135],
      [0.083, 0.008, -0.2],
    ],
    power,
    0.003,
  )

  const receiver = new Group()
  deck.add(receiver)
  box(receiver, panel, [0.18, 0.052, 0.085], [0.11, 0.032, 0])
  box(receiver, navy, [0.161, 0.005, 0.064], [0.11, 0.06, 0])
  for (const x of [0.025, 0.195])
    box(receiver, dark, [0.012, 0.065, 0.09], [x, 0.0325, 0])
  for (const z of [-0.021, 0.015])
    box(receiver, dark, [0.015, 0.007, 0.01], [0.204, 0.033, z])
  rod(receiver, metal, [0, jackY, 0], [0.02, jackY, 0], 0.012, 16)
  rod(receiver, dark, [-0.0002, jackY, 0], [0.0001, jackY, 0], 0.0075, 16)
  sign(receiver, "HAROGIC   SAN-60", 0.145, 0.018, [0.112, 0.035, 0.043], {
    color: "#192f3a",
  })
  const receiverLeads = new Group()
  deck.add(receiverLeads)
  function connectHost(z: number) {
    const cables = new Group()
    lead(
      cables,
      [
        [0.405, 0.033, z - 0.021],
        [0.436, 0.031, z - 0.021],
        [0.46, 0.008, z - 0.082],
        [0.433, 0.007, -0.275],
        [0.376, 0.008, -0.255],
        [0.385, 0.009, -0.21],
      ],
      power,
      0.0036,
    )
    lead(
      cables,
      [
        [0.405, 0.033, z + 0.015],
        [0.447, 0.028, z + 0.015],
        [0.507, 0.007, 0.003],
        [0.488, 0.012, -0.084],
        [0.488, 0.023, -0.109],
      ],
      power,
      0.0038,
    )
    receiverLeads.add(cables)
    return cables
  }
  const activeHost = connectHost(jackZ)
  const parkedHost = connectHost(-0.017)

  const termination = new Group()
  deck.add(termination)
  rod(
    termination,
    metal,
    [0.164, jackY, jackZ],
    [0.204, jackY, jackZ],
    0.0125,
    10,
  )
  rod(
    termination,
    dark,
    [0.141, jackY, jackZ],
    [0.166, jackY, jackZ],
    0.016,
    12,
  )

  const fixture = new Group()
  deck.add(fixture)
  const enclosure = box(
    fixture,
    createStandardMaterial({
      color: 0x94b2b8,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    }),
    [0.447, 0.176, 0.26],
    [-0.354, 0.09, -0.026],
  )
  enclosure.castShadow = false
  const edges = new LineSegments(
    new EdgesGeometry(enclosure.geometry),
    new LineBasicMaterial({ color: 0x4a6973 }),
  )
  enclosure.add(edges)
  box(fixture, metal, [0.448, 0.007, 0.26], [-0.354, 0.004, -0.026])
  for (const x of [-0.558, -0.15])
    for (const z of [-0.136, 0.083])
      rod(fixture, metal, [x, 0.007, z], [x, 0.176, z], 0.0045)
  box(fixture, navy, [0.086, 0.029, 0.062], [-0.483, 0.024, -0.022])
  box(fixture, panel, [0.081, 0.002, 0.057], [-0.483, 0.039, -0.022])
  sign(fixture, "TBCG1", 0.065, 0.017, [-0.483, 0.0405, -0.022], {
    color: "#20343c",
  }).rotation.x = -Math.PI / 2
  box(fixture, amber, [0.012, 0.005, 0.009], [-0.508, 0.043, -0.038])
  box(fixture, mint, [0.094, 0.002, 0.093], [-0.258, 0.048, -0.024])
  for (let i = 0; i < 6; i++)
    box(
      fixture,
      brass,
      [0.004, 0.0015, 0.077 - i * 0.011],
      [-0.293 + i * 0.013, 0.05, -0.024],
    )
  box(fixture, brass, [0.087, 0.0015, 0.003], [-0.256, 0.051, -0.024])
  box(fixture, dark, [0.04, 0.041, 0.043], [-0.253, 0.027, -0.023])
  for (let i = 0; i < 3; i++)
    rod(
      fixture,
      amber,
      [-0.414 + i * 0.034, 0.05, -0.023],
      [-0.395 + i * 0.034, 0.05, -0.023],
      0.002,
    )
  lead(
    fixture,
    [
      [-0.209, 0.048, -0.024],
      [-0.19, 0.042, -0.024],
      [-0.17, 0.032, 0.022],
      [-0.135, 0.035, 0.027],
    ],
    blue,
    0.0032,
  )
  rod(fixture, brass, [-0.14, 0.035, 0.027], [-0.111, 0.035, 0.027], 0.011, 6)
  lead(fixture, [
    [-0.111, 0.035, 0.027],
    [-0.08, 0.026, 0.035],
    [-0.025, 0.009, 0.153],
    [0.088, 0.009, 0.158],
    [0.145, 0.03, jackZ],
    [0.182, jackY, jackZ],
  ])
  rod(fixture, metal, [0.182, jackY, jackZ], [0.204, jackY, jackZ], 0.012, 12)

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.025, 12)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enablePan = false
  controls.minZoom = 0.7
  controls.maxZoom = 4
  controls.minPolarAngle = 0.15
  controls.maxPolarAngle = Math.PI * 0.47
  let stage: StageId = "reference"
  let close = false
  const anchors = [new Vector3(), new Vector3()]
  function draw() {
    renderer.render(scene, camera)
    for (let i = 0; i < labels.length; i++) {
      const p = anchors[i].clone().project(camera)
      labels[i].hidden = Math.abs(p.x) > 0.87 || Math.abs(p.y) > 0.88
      labels[i].style.left = 50 + 50 * p.x + "%"
      labels[i].style.top = 50 - 50 * p.y + "%"
    }
  }
  function resize() {
    const w = Math.max(1, host.clientWidth)
    const h = Math.max(1, host.clientHeight)
    const halfHeight = Math.max(
      close ? 0.135 : 0.295,
      ((close ? 0.51 : 1.32) * h) / w / 2,
    )
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.right = (halfHeight * w) / h
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    draw()
  }
  function show(next: StageId, zoomed: boolean) {
    stage = next
    close = zoomed
    const ref = stage === "reference"
    const comb = stage === "comb"
    const record = stage === "record"
    cw.visible = ref || stage === "level" || stage === "filter"
    pulse.visible = stage === "detectors"
    sourcePower.visible = cw.visible || pulse.visible
    driven.visible = sourcePower.visible
    sensor.visible = ref
    pad.visible = driven.visible && !ref
    fixture.visible = comb
    termination.visible = record
    receiver.position.set(0.204, 0, ref ? -0.017 : jackZ)
    activeHost.visible = !ref
    parkedHost.visible = ref
    updateScreen(
      {
        reference: "Power sensor",
        level: "CW level",
        filter: "IF selectivity",
        detectors: "Pulse response",
        record: "Calibration log",
        comb: "Comb baseline",
      }[stage],
    )
    labels[0].textContent = comb
      ? "Shielded fixture"
      : record
        ? "50 Ω load"
        : stage === "detectors"
          ? "Pulse source"
          : "CW generator"
    labels[1].textContent = ref ? "Power sensor" : "SAN-60"
    if (comb) anchors[0].set(-0.36, 0.188, -0.02)
    else if (record) anchors[0].set(0.145, 0.065, 0.112)
    else anchors[0].set(-0.33, 0.166, -0.025)
    anchors[1].set(ref ? 0.167 : 0.315, ref ? 0.07 : 0.079, jackZ)
    if (close && comb) {
      labels[0].textContent = "Radiating comb"
      labels[1].textContent = "Pickup antenna"
      anchors[0].set(-0.483, 0.065, -0.022)
      anchors[1].set(-0.254, 0.077, -0.024)
    } else if (close && !record) {
      labels[0].textContent = ref ? "Reference plane" : "Calibrated pad"
      anchors[0].set(ref ? planeX : 0.135, 0.064, jackZ)
    }
    const target = close
      ? comb
        ? [-0.339, 0.058, -0.004]
        : [0.155, 0.036, 0.108]
      : [0, 0.063, -0.004]
    controls.target.set(target[0], target[1], target[2])
    camera.position.copy(controls.target).add(new Vector3(-0.23, 0.79, 1.24))
    camera.zoom = 1
    controls.update()
    resize()
  }
  controls.addEventListener("change", draw)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  show("reference", false)
  return {
    show,
    dispose() {
      observer.disconnect()
      controls.dispose()
      const materials = new Set<Material>()
      const textures = new Set<Texture>()
      scene.traverse((item) => {
        if (item instanceof Mesh || item instanceof LineSegments) {
          item.geometry.dispose()
          for (const material of [item.material].flat()) materials.add(material)
        }
      })
      for (const material of materials) {
        for (const value of Object.values(material))
          if (value instanceof Texture) textures.add(value)
        material.dispose()
      }
      for (const texture of textures) texture.dispose()
      key.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
