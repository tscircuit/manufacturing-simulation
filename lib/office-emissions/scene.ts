import {
  createBiconicalAntenna,
  createMotorTable,
} from "lib/field-survey/equipment"
import { createPlug } from "lib/field-survey/rf-equipment"
import { box, paint, rod, sign } from "lib/field-survey/shapes"
import { FLOOR_PLAN } from "lib/layout/floor-plan"
import { createRoomShell } from "lib/models/room-shell"
import {
  AmbientLight,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  PCFSoftShadowMap,
  Texture,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import {
  antennaDistance,
  defaultSetup,
  envelopeRadius,
  motorX,
  type Setup,
  type View,
} from "./plan"

function horn() {
  const group = new Group()
  const finish = new MeshStandardMaterial({
    color: 0xbba384,
    metalness: 0.28,
    roughness: 0.55,
    side: DoubleSide,
  })
  // Aperture toward the EUT (+X), with the RF feed behind the throat.
  const rim = [
    [0, -0.11, -0.15],
    [0, -0.11, 0.15],
    [0, 0.11, 0.15],
    [0, 0.11, -0.15],
  ]
  const throat = rim.map(([, y, z]) => [-0.27, y * 0.24, z * 0.2])
  for (let j = 0; j < 4; j++) {
    const next = (j + 1) % 4
    const face = new BufferGeometry()
    face.setAttribute(
      "position",
      new Float32BufferAttribute(
        [...rim[j], ...rim[next], ...throat[next], ...throat[j]],
        3,
      ),
    )
    face.setIndex([0, 1, 2, 0, 2, 3])
    face.computeVertexNormals()
    group.add(new Mesh(face, finish))
  }
  box(group, paint(0x4c4b48), [0.06, 0.061, 0.066], [-0.3, 0, 0])
  const feed = new Group()
  feed.position.x = -0.35
  group.add(feed)
  rod(feed, paint(0xa4aab0), [0, 0, 0], [0.024, 0, 0], 0.009)
  return { group, feed }
}

export function createOfficeScene(host: HTMLDivElement, tags: HTMLElement[]) {
  const renderer = new WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  host.appendChild(renderer.domElement)
  const scene = new Scene()
  scene.background = new Color(0xe2e8e7)
  const camera = new PerspectiveCamera(38, 1, 0.002, 65)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.minDistance = 0.07
  controls.maxDistance = 17
  controls.maxPolarAngle = Math.PI * 0.49
  scene.add(
    new HemisphereLight(0xfffaf0, 0xa4abb4, 1.45),
    new AmbientLight(0xffffff, 0.36),
  )
  const sun = new DirectionalLight(0xfff4de, 1.85)
  sun.position.set(-2, 7, -4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -6,
    right: 6,
    top: 6,
    bottom: -6,
    near: 0.1,
    far: 20,
  })
  sun.shadow.normalBias = 0.0008
  sun.shadow.bias = -0.00012
  scene.add(sun)
  const office = createRoomShell()
  office.group.rotation.y = Math.PI / 2
  office.group.position.set(-5.5, 0, FLOOR_PLAN.widthM / 2)
  office.wallMaterial.color.setHex(0xd2dbd8)
  office.floorMaterial.color.setHex(0xb4b9b2)
  office.group.traverse((o) => {
    o.castShadow = false
  })
  scene.add(office.group)
  const rig = new Group()
  rig.position.y = 0.024
  scene.add(rig)
  const steel = paint(0x606e73),
    aluminum = paint(0xb4c1c2),
    teal = paint(0x197d78),
    gold = paint(0xd1a05c),
    wood = paint(0xc8aa80),
    charcoal = paint(0x25363a)
  box(rig, aluminum, [6.4, 0.018, 5.18], [1.55, -0.01, 0])
  for (let i = -1; i < 5; i++)
    box(rig, paint(0x95a6aa), [0.006, 0.001, 5.18], [i, 0, 0])
  const shield = new Group()
  rig.add(shield)
  for (let i = 0; i < 3; i++) {
    box(
      shield,
      paint(0x84979c),
      [1.08, 1.55, 0.025],
      [0.45 + 1.08 * i, 1.64, FLOOR_PLAN.widthM / 2 - 0.06],
    )
    box(
      shield,
      gold,
      [0.021, 1.55, 0.03],
      [0.985 + 1.08 * i, 1.64, FLOOR_PLAN.widthM / 2 - 0.06],
    )
  }
  // Above-GHz illustrative absorber tiles between the EUT and the receive antenna.
  const absorbers = new Group()
  const foam = paint(0x465a70)
  const pyramid = new CylinderGeometry(0, 0.097, 0.16, 4)
  pyramid.rotateY(Math.PI / 4)
  box(absorbers, foam, [2.25, 0.04, 1.55], [1.48, 0.025, 0])
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 11; j++) {
      const tip = new Mesh(pyramid, foam)
      tip.position.set(0.43 + i * 0.14, 0.12, -0.7 + j * 0.14)
      absorbers.add(tip)
    }
  rig.add(absorbers)
  const turntable = new Group()
  turntable.position.x = motorX
  rig.add(turntable)
  const disc = new Mesh(new CylinderGeometry(0.71, 0.72, 0.024, 64), steel)
  disc.position.y = 0.015
  turntable.add(disc)
  const plate = new Mesh(new CylinderGeometry(0.69, 0.69, 0.012, 64), aluminum)
  plate.position.y = 0.032
  turntable.add(plate)
  for (let angle = 0; angle < 360; angle += 15) {
    const mark = box(
      turntable,
      angle === 0 ? gold : steel,
      [0.012, 0.002, 0.06],
      [0, 0.039, 0],
    )
    mark.rotation.y = (angle * Math.PI) / 180
    mark.position.x = 0.64 * Math.sin(mark.rotation.y)
    mark.position.z = 0.64 * Math.cos(mark.rotation.y)
  }
  const table = createMotorTable({ keepLeadsConnectedWhenOff: true })
  turntable.add(table.group)
  table.group.position.y = 0.8
  box(turntable, wood, [1.5, 0.026, 1], [0, 0.781, 0])
  // The dotted circle is the configured system envelope, independent of the tabletop outline.
  for (let j = 0; j < 48; j++) {
    const a = (j * Math.PI) / 24
    const mark = box(
      turntable,
      teal,
      [0.028, 0.002, 0.007],
      [Math.cos(a) * envelopeRadius, 0.802, Math.sin(a) * envelopeRadius],
    )
    mark.rotation.y = Math.PI / 2 - a
  }
  const trackZ = -0.86
  rod(rig, teal, [0, 0.03, trackZ], [antennaDistance, 0.03, trackZ], 0.011)
  for (const x of [0, antennaDistance]) {
    rod(rig, teal, [x, 0.03, trackZ - 0.13], [x, 0.03, trackZ + 0.13], 0.012)
    for (let z = -0.1; z > trackZ + 0.13; z -= 0.14)
      box(rig, teal, [0.012, 0.008, 0.07], [x, 0.023, z])
  }
  const lengthMark = sign(rig, "3.00 m", 0.69, 0.18, [1.48, 0.035, -1.04], {
    color: "#174f4c",
  })
  lengthMark.rotation.x = -Math.PI / 2
  lengthMark.rotateZ(Math.PI)

  const mastX = -0.37
  for (let i = 0; i < 3; i++) {
    const a = (2 * Math.PI * i) / 3
    rod(
      rig,
      wood,
      [mastX, 0.54, 0],
      [mastX + 0.38 * Math.cos(a), 0.018, 0.38 * Math.sin(a)],
      0.022,
    )
  }
  const pole = box(rig, wood, [0.041, 1, 0.041], [mastX, 0.5, 0])
  const carriage = new Group()
  rig.add(carriage)
  rod(carriage, wood, [mastX, 0, 0], [-0.1, 0, 0], 0.014)
  box(carriage, teal, [0.07, 0.089, 0.07], [mastX, 0, 0])
  const head = new Group()
  carriage.add(head)
  const lower = createBiconicalAntenna(),
    upper = horn()
  head.add(lower.antenna, upper.group)
  const looseEnd = new Group()
  looseEnd.position.set(-0.24, -0.16, 0.19)
  carriage.add(looseEnd)
  const load = rod(looseEnd, gold, [0, 0, 0], [0.045, 0, 0], 0.012, 12)
  const nPlug = createPlug("N")
  rig.add(nPlug)

  const rx = new Group()
  rx.position.set(-1.01, 0, 0.9)
  rig.add(rx)
  box(rx, wood, [0.8, 0.035, 0.52], [0, 0.77, 0])
  for (const x of [-0.32, 0.32])
    for (const z of [-0.18, 0.18])
      box(rx, steel, [0.025, 0.75, 0.025], [x, 0.375, z])
  box(rx, charcoal, [0.4, 0.17, 0.29], [0, 0.89, 0])
  box(rx, paint(0x58676a), [0.4, 0.147, 0.011], [0, 0.89, 0.15])
  sign(rx, "EMI RECEIVER", 0.215, 0.047, [-0.045, 0.91, 0.158], {
    background: "#192f35",
    color: "#bde4d8",
  })
  const rxPort = new Group()
  rxPort.position.set(0.13, 0.89, 0.177)
  rxPort.rotation.y = Math.PI / 2
  rx.add(rxPort)
  rod(rxPort, aluminum, [0, 0, 0], [0.024, 0, 0], 0.012, 16)
  rxPort.add(createPlug("N"))
  const blue = paint(0x1262a6)
  const coax = new Mesh(new TubeGeometry(), blue)
  rig.add(coax)
  const anchor = new Vector3()
  function updateCable() {
    const start = rig.worldToLocal(
      nPlug.localToWorld(new Vector3(-0.065, 0, 0)),
    )
    const end = rig.worldToLocal(rxPort.localToWorld(new Vector3(-0.065, 0, 0)))
    const path = new CatmullRomCurve3([
      start,
      start.clone().add(new Vector3(-0.11, -0.035, 0)),
      new Vector3(-0.52, start.y * 0.65, 0.11),
      new Vector3(-0.59, 0.12, 0.17),
      new Vector3(-0.73, 0.032, 0.35),
      new Vector3(-0.58, 0.029, 1.21),
      new Vector3(-0.64, 0.3, 1.37),
      new Vector3(end.x, 0.75, end.z + 0.12),
      end.clone().add(new Vector3(0, 0, 0.055)),
      end,
    ])
    coax.geometry.dispose()
    coax.geometry = new TubeGeometry(path, 64, 0.007, 8, false)
  }
  let state = defaultSetup,
    view: View = "Layout",
    dirty = true
  function update(next: Setup) {
    state = next
    shield.visible = next.shield
    const high = next.band === "upper",
      terminated = next.stage === "floor"
    absorbers.visible = high
    lower.antenna.visible = !high
    upper.group.visible = high
    head.rotation.x = next.vertical ? -Math.PI / 2 : 0
    carriage.position.y = next.height
    pole.scale.y = next.height
    pole.position.y = next.height / 2
    turntable.rotation.y = (next.azimuth * Math.PI) / 180
    looseEnd.visible = load.visible = terminated
    const socket = terminated ? looseEnd : high ? upper.feed : lower.feed
    socket.add(nPlug)
    nPlug.position.set(0, 0, 0)
    nPlug.rotation.set(0, 0, 0)
    rig.updateWorldMatrix(true, true)
    updateCable()
    table.update(
      1,
      next.stage === "hold" || next.stage === "step",
      next.stage === "step",
      0,
    )
    dirty = true
  }
  function frameCamera(next: View) {
    view = next
    const aspect = camera.aspect
    if (view === "Layout") {
      controls.target.set(1.36, 0.74, 0)
      camera.position
        .copy(controls.target)
        .add(
          new Vector3(-1.85, 2.5, -4.7).multiplyScalar(
            Math.max(1, 1.58 / aspect),
          ),
        )
    } else if (view === "Motor") {
      controls.target.set(motorX, 0.85, 0)
      camera.position
        .copy(controls.target)
        .add(
          new Vector3(0.2, 0.23, 0.43).multiplyScalar(
            Math.max(1, 1.35 / aspect),
          ),
        )
    } else if (view === "Antenna") {
      controls.target.set(-0.13, state.height, 0)
      camera.position.copy(controls.target).add(new Vector3(0.5, 0.28, 0.73))
    } else {
      controls.target.set(-1.01, 0.9, 1.01)
      camera.position.copy(controls.target).add(new Vector3(0.46, 0.22, 0.66))
    }
    controls.update()
    dirty = true
  }
  controls.addEventListener("change", () => {
    dirty = true
  })
  function resize() {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
    frameCamera(view)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  const tagPositions = [
    [motorX, 0.89, 0],
    [-0.11, 0, 0],
    [-1.01, 0.92, 0.91],
  ] as const
  function draw(ms: number) {
    if (state.stage === "step") {
      table.update(1, true, true, ms / 1000)
      dirty = true
    }
    if (!dirty) return
    dirty = false
    camera.updateMatrixWorld()
    tagPositions.forEach(([x, y, z], i) => {
      const el = tags[i]
      el.hidden = view !== "Layout"
      if (el.hidden) return
      anchor
        .set(x, (i === 1 ? state.height : y) + rig.position.y, z)
        .project(camera)
      el.hidden =
        anchor.z < -1 ||
        anchor.z > 1 ||
        Math.abs(anchor.x) > 0.93 ||
        Math.abs(anchor.y) > 0.84
      el.style.left = (anchor.x * 0.5 + 0.5) * 100 + "%"
      el.style.top = (-anchor.y * 0.5 + 0.5) * 100 + "%"
    })
    renderer.render(scene, camera)
  }
  update(state)
  resize()
  renderer.setAnimationLoop(draw)
  return {
    update,
    frameCamera,
    dispose() {
      renderer.setAnimationLoop(null)
      observer.disconnect()
      controls.dispose()
      // All objects leave this scene together; Three can re-upload shared model assets on the next mount.
      const geometries = new Set<Mesh["geometry"]>(),
        materials = new Set<MeshStandardMaterial>()
      scene.traverse((o) => {
        if (o instanceof Mesh) {
          geometries.add(o.geometry)
          for (const m of Array.isArray(o.material) ? o.material : [o.material])
            materials.add(m)
        }
      })
      for (const g of geometries) g.dispose()
      for (const m of materials) {
        if (m.map instanceof Texture) m.map.dispose()
        m.dispose()
      }
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
