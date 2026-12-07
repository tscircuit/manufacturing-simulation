import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import {
  addNanoVna,
  box,
  cylinder,
  disposeBenchMeshes,
  foamMaterial,
  solid,
} from "../nanovna-foam/bench-parts"
import type { MaterialId } from "../nanovna-foam/model"
import {
  exampleOverlap,
  SAMPLE_SIDE_MM,
  SPACING_MM,
  type Overlap,
} from "./model"

export type PlateView = "Layers" | "Assembled" | "Wiring"
export interface PlateBenchState {
  view: PlateView
  material: MaterialId
  marker: number
  overlap: Overlap
  trace: number[]
}
type Point = [number, number, number]

export function createPlateBench(host: HTMLDivElement, pins: HTMLElement[]) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  host.prepend(renderer.domElement)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xe7e9e1)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const env = pmrem.fromScene(room)
  scene.environment = env.texture
  scene.environmentIntensity = 0.85
  room.dispose()
  pmrem.dispose()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1800)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enablePan = false
  controls.minZoom = 0.7
  controls.maxZoom = 3
  controls.maxPolarAngle = Math.PI * 0.49
  controls.minPolarAngle = 0.09
  scene.add(new THREE.HemisphereLight(0xfff6e7, 0x9eb7ae, 1.7))
  const light = new THREE.DirectionalLight(0xfff3df, 2.6)
  light.position.set(-120, 230, 90)
  light.castShadow = true
  Object.assign(light.shadow.camera, {
    left: -205,
    right: 205,
    top: 190,
    bottom: -190,
    near: 1,
    far: 550,
  })
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.normalBias = 0.11
  light.shadow.bias = -0.00025
  scene.add(light)
  box(scene, [0, -2.1, 0], [1300, 4, 1300], solid(0xe5e9e1))
  const grid = new THREE.GridHelper(1000, 100, 0xc3caba, 0xcad1c5)
  grid.position.y = -0.05
  scene.add(grid)

  const drawScreen = addNanoVna(scene, [-80, 0, 17])
  const black = solid(0x263033),
    steel = solid(0xc1cccb, 0.85, 0.28)
  const copper = solid(0xb6683e, 0.72, 0.35)
  const backing = solid(0xb4864c, 0, 0.72)
  const red = solid(0xb6322b)
  const cablePath: Point[] = [
    [-148, 6, 2],
    [-158, 5, -2],
    [-160, 3, -23],
    [-145, 2, -39],
    [-106, 2, -44],
    [-70, 2, -39],
    [-38, 3, -23],
    [-16, 5, 1],
    [-3, 6, 5],
    [3, 6, 5],
  ]
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(cablePath.map((p) => new THREE.Vector3(...p))),
      80,
      1.65,
      12,
      false,
    ),
    black,
  )
  cable.castShadow = true
  scene.add(cable)
  cylinder(scene, [5, 6, 5], 2.6, 9, black)
  const left = 48
  const floor = 6
  const clad = 0.15 // Slightly exaggerated so the inward copper is visible.
  const substrate = 1.6
  const lip = 12
  const lower = new THREE.Group(),
    lid = new THREE.Group(),
    middle = new THREE.Group()
  scene.add(lower, lid, middle)
  function board(parent: THREE.Group, outward: number) {
    const layers = new THREE.Group()
    parent.add(layers)
    box(layers, [0, (outward * clad) / 2, 0], [1, clad, 1], copper)
    box(
      layers,
      [0, outward * (clad + substrate / 2), 0],
      [1, substrate, 1],
      backing,
    )
    return layers
  }
  const bottomBoard = board(lower, -1)
  const topBoard = board(lid, 1)
  const restHeight = floor - substrate - clad
  const rest = box(
    scene,
    [0, restHeight / 2, 0],
    [1, restHeight, 1],
    solid(0x8b9389),
  )
  // Each clip grips one offset board at its exposed lip.
  function clip(parent: THREE.Group, color: THREE.Material) {
    const group = new THREE.Group()
    parent.add(group)
    box(group, [-9, 0, 0], [15, 5.4, 5.6], color, 1.8)
    for (const sign of [-1, 1]) {
      const jaw = box(group, [0, sign * 1.4, 0], [10, 1.1, 3], steel, 0.25)
      jaw.rotation.z = -sign * 0.08
    }
    return group
  }
  const upperClip = clip(lid, red)
  const lowerClip = clip(lower, black)
  const upperWire = new THREE.Mesh(new THREE.BufferGeometry(), red)
  const lowerWire = new THREE.Mesh(new THREE.BufferGeometry(), black)
  scene.add(upperWire, lowerWire)
  function routeWire(wire: THREE.Mesh, endY: number, endZ: number) {
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(8, 6, 5),
      new THREE.Vector3(13, 5, endZ * 0.4),
      new THREE.Vector3(22, Math.max(4, endY * 0.45), endZ * 0.9),
      new THREE.Vector3(left - 15, endY, endZ),
    ])
    wire.geometry.dispose()
    wire.geometry = new THREE.TubeGeometry(path, 24, 1.05, 8, false)
  }
  const foams = {
    plain: foamMaterial(0xd8c89e),
    graphiteA: foamMaterial(0x59605b),
    graphiteB: foamMaterial(0x343b3c),
  }
  const foam = box(
    middle,
    [0, SPACING_MM / 2, 0],
    [1, SPACING_MM, 1],
    foams.plain,
  )
  // Box UVs run from 0 to 1, unlike the coaxial fixture's extruded annulus.
  for (const mat of Object.values(foams)) mat.map!.repeat.set(2, 2)
  const anchors = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ]
  let view: PlateView = "Layers"
  let overlap = exampleOverlap
  let initialized = false
  function render() {
    renderer.render(scene, camera)
    anchors.forEach((a, i) => {
      const pos = a.clone().project(camera)
      const x = (pos.x * 0.5 + 0.5) * host.clientWidth,
        y = (0.5 - pos.y * 0.5) * host.clientHeight
      pins[i].style.left = x + "px"
      pins[i].style.top = y + "px"
      pins[i].style.visibility =
        x < 7 || x > host.clientWidth - 7 || y < 8 || y > host.clientHeight - 8
          ? "hidden"
          : "visible"
    })
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    const aspect = w / h
    const wiring = view === "Wiring"
    const extra = Math.max(0, overlap.width - SAMPLE_SIDE_MM)
    const depth = Math.max(0, overlap.length - SAMPLE_SIDE_MM)
    const sceneHeight = view === "Layers" ? 168 : 141
    const width = Math.max(
      wiring ? 128 + depth : 315 + extra + depth * 0.35,
      (wiring ? 105 + depth : sceneHeight + depth * 0.8) * aspect,
    )
    camera.left = -width / 2
    camera.right = width / 2
    camera.top = width / aspect / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    render()
  }
  function reset() {
    const wiring = view === "Wiring"
    controls.target.set(
      wiring ? left - 10 : -9 + Math.max(0, overlap.width - SAMPLE_SIDE_MM) / 2,
      wiring ? 4 : view === "Layers" ? 35 : 4,
      wiring ? 4 : 0,
    )
    camera.position
      .copy(controls.target)
      .add(
        wiring
          ? new THREE.Vector3(72, 116, 122)
          : new THREE.Vector3(-54, 135, 247),
      )
    camera.zoom = 1
    controls.update()
    resize()
  }
  function update(state: PlateBenchState) {
    const reframe =
      !initialized || view !== state.view || overlap !== state.overlap
    view = state.view
    overlap = state.overlap
    const exploded = view === "Layers"
    const { width, length } = overlap
    const cx = left + width / 2
    const clipZ = (length + lip) / 2
    if (reframe) {
      initialized = true
      for (const [plate, direction] of [
        [bottomBoard, 1],
        [topBoard, -1],
      ] as const) {
        plate.position.set(cx, 0, (direction * lip) / 2)
        plate.scale.set(width, 1, length + lip)
      }
      rest.position.x = cx
      rest.scale.set(width * 0.8, 1, length * 0.8)
      lower.position.y = floor
      lid.position.y = floor + SPACING_MM + (exploded ? 62 : 0)
      middle.position.set(cx, floor + (exploded ? 29 : 0), 0)
      foam.scale.set(
        Math.min(width, SAMPLE_SIDE_MM),
        1,
        Math.min(length, SAMPLE_SIDE_MM),
      )
      upperClip.position.set(left, (substrate + clad) / 2, -clipZ)
      lowerClip.position.set(left, -(substrate + clad) / 2, clipZ)
      routeWire(upperWire, lid.position.y + upperClip.position.y, -clipZ)
      routeWire(lowerWire, floor + lowerClip.position.y, clipZ)
    }
    foam.material = foams[state.material]
    if (view === "Wiring") {
      anchors[0].set(left, lid.position.y + 2, -clipZ)
      anchors[1].set(left, floor + 1, clipZ)
      anchors[2].set(7, 8, 5)
    } else if (exploded) {
      anchors[0].set(cx + width * 0.4, lid.position.y + 1, length * 0.4)
      anchors[1].set(
        cx + foam.scale.x * 0.4,
        middle.position.y + SPACING_MM,
        foam.scale.z * 0.4,
      )
      anchors[2].set(cx + width * 0.4, floor, clipZ)
    } else {
      anchors[0].set(-139, 8, 2)
      anchors[1].set(left - 8, floor + 2, clipZ)
      anchors[2].set(cx + width * 0.4, lid.position.y + 2, length * 0.4)
    }
    drawScreen(state)
    if (reframe) reset()
    else render()
  }
  controls.addEventListener("change", render)
  reset()
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  return {
    update,
    reset,
    dispose() {
      observer.disconnect()
      controls.dispose()
      disposeBenchMeshes(scene, Object.values(foams))
      env.dispose()
      light.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
