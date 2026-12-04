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
import { PLATE_SIDE_MM, SPACING_MM } from "./model"

export type PlateView = "Layers" | "Assembled" | "Wiring"
export interface PlateBenchState {
  view: PlateView
  material: MaterialId
  marker: number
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
    brass = solid(0xd7a54d, 0.78, 0.28),
    steel = solid(0xc1cccb, 0.85, 0.28)
  const copper = solid(0xb6683e, 0.72, 0.35)
  const backing = solid(0xa3b3a6, 0.05, 0.6),
    spacers = solid(0xd5ae61, 0.05, 0.55)
  const center = solid(0xbe602f, 0.45, 0.33),
    shield = solid(0x286b6d, 0.38, 0.38)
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
  cylinder(scene, [3, 6, 5], 3, 7, black)
  cylinder(scene, [9, 6, 5], 4.5, 7, brass, 6)
  cylinder(scene, [15, 6, 5], 3.4, 7, brass)
  box(scene, [22, 2, 5], [16, 1.8, 16], solid(0x254d43), 0.6)
  box(scene, [21, 5.7, 5], [7, 6.7, 8], steel, 0.65)
  for (const [z, tab] of [
    [0, shield],
    [10, center],
  ] as const) {
    box(scene, [31, 6.4, z], [12, 11, 9.8], solid(0x327879), 0.7)
    box(scene, [37.04, 6, z], [0.3, 4.5, 6], black)
    const screw = cylinder(scene, [31, 12, z], 2.7, 0.7, steel, 24)
    screw.rotation.z = 0
    box(scene, [31, 12.4, z], [3.7, 0.12, 0.55], black)
    box(scene, [35.7, 12, z], [1.8, 0.3, 6], tab)
  }

  const cx = 86
  const half = PLATE_SIDE_MM / 2
  const floor = 3.2
  const foil = 0.12
  const lid = new THREE.Group(),
    middle = new THREE.Group()
  scene.add(lid, middle)
  box(scene, [cx, floor - foil - 1.25, 0], [91, 2.5, 91], backing, 0.75)
  box(
    scene,
    [cx, floor - foil / 2, 0],
    [PLATE_SIDE_MM, foil, PLATE_SIDE_MM],
    copper,
  )
  box(lid, [cx, foil / 2, 0], [PLATE_SIDE_MM, foil, PLATE_SIDE_MM], copper)
  // A clear plastic upper support exposes the foil through its back.
  const clear = new THREE.MeshPhysicalMaterial({
    color: 0xfff5dd,
    roughness: 0.24,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  })
  const topBacking = box(lid, [cx, foil + 1.25, 0], [91, 2.5, 91], clear, 0.75)
  topBacking.castShadow = false
  const foams = {
    plain: foamMaterial(0xd8c89e),
    graphiteA: foamMaterial(0x59605b),
    graphiteB: foamMaterial(0x343b3c),
  }
  const foam = box(
    middle,
    [cx, SPACING_MM / 2, 0],
    [PLATE_SIDE_MM, SPACING_MM, PLATE_SIDE_MM],
    foams.plain,
  )
  // Box UVs run from 0 to 1, unlike the coaxial fixture's extruded annulus.
  for (const mat of Object.values(foams)) mat.map!.repeat.set(2, 2)
  for (const x of [-42, 42])
    for (const z of [-42, 42])
      box(
        scene,
        [cx + x, floor + SPACING_MM / 2, z],
        [4.2, SPACING_MM + 2 * foil, 4.2],
        spacers,
        0.25,
      )

  // Short folded foil tabs are insulated from each other. Their colors trace
  // the center and shield connections on the wiring view.
  function tab(
    parent: THREE.Object3D,
    points: [number, number][],
    z: number,
    material: THREE.Material,
  ) {
    const path = new THREE.Shape()
    points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)))
    for (const [x, y] of points.slice().reverse()) path.lineTo(x, y - 0.2)
    path.closePath()
    const mesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(path, { depth: 3.4, bevelEnabled: false }),
      material,
    )
    mesh.position.z = z - 1.7
    parent.add(mesh)
  }
  tab(
    scene,
    [
      [36, 6],
      [38, 6],
      [40, floor],
      [cx - half + 0.5, floor],
    ],
    0,
    shield,
  )
  tab(
    lid,
    [
      [36, 6 - floor - SPACING_MM],
      [39, 6 - floor - SPACING_MM],
      [42, 0],
      [cx - half + 0.5, 0],
    ],
    10,
    center,
  )

  const anchors = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ]
  let view: PlateView = "Layers"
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
    const width = Math.max(wiring ? 128 : 315, (wiring ? 72 : 141) * aspect)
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
      wiring ? 46 : -9,
      wiring ? 4 : view === "Layers" ? 29 : 4,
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
    const reframe = view !== state.view
    view = state.view
    const exploded = view === "Layers"
    lid.position.y = floor + SPACING_MM + (exploded ? 62 : 0)
    middle.position.y = floor + (exploded ? 29 : 0)
    foam.material = foams[state.material]
    if (view === "Wiring") {
      anchors[0].set(40, 6.1, 10)
      anchors[1].set(40, 3.8, 0)
      anchors[2].set(12, 9, 5)
    } else if (exploded) {
      anchors[0].set(cx + half - 5, lid.position.y + 1, half - 5)
      anchors[1].set(cx + half - 5, middle.position.y + SPACING_MM, half - 5)
      anchors[2].set(cx + half - 5, floor, half - 5)
    } else {
      anchors[0].set(-139, 8, 2)
      anchors[1].set(31, 13, 10)
      anchors[2].set(cx + half - 5, lid.position.y + 2, half - 5)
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
