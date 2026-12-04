import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import {
  createBoxMesh,
  createCylinderMesh,
  createStandardMaterial,
  type Vec3Tuple,
} from "lib/scene/primitives"
import { formatDb } from "./model"
type Point = Vec3Tuple
export function solid(color: number, metalness = 0, roughness = 0.65) {
  return createStandardMaterial({ color, metalness, roughness })
}

export function foamMaterial(color: number) {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "#dadada"
  ctx.fillRect(0, 0, 128, 128)
  let seed = 7
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 1600; i++) {
    const l = Math.round(65 + rand() * 180)
    ctx.fillStyle = `rgb(${l},${l},${l})`
    ctx.beginPath()
    ctx.arc(rand() * 128, rand() * 128, 0.4 + rand() * 1.6, 0, 2 * Math.PI)
    ctx.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(0.09, 0.09)
  return new THREE.MeshStandardMaterial({
    color,
    map: texture,
    bumpMap: texture,
    bumpScale: 0.18,
    roughness: 1,
  })
}

export function box(
  parent: THREE.Object3D,
  pos: Point,
  size: Point,
  mat: THREE.Material,
  radius = 0,
) {
  const mesh = radius
    ? new THREE.Mesh(new RoundedBoxGeometry(...size, 3, radius), mat)
    : createBoxMesh({ size, material: mat })
  mesh.position.set(...pos)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
export function cylinder(
  parent: THREE.Object3D,
  pos: Point,
  r: number,
  length: number,
  mat: THREE.Material,
  sides = 48,
) {
  const mesh = createCylinderMesh({
    radiusTopM: r,
    radiusBottomM: r,
    heightM: length,
    material: mat,
    position: pos,
    radialSegments: sides,
  })
  mesh.rotation.z = -Math.PI / 2
  parent.add(mesh)
  return mesh
}
export function face(
  parent: THREE.Object3D,
  pos: Point,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas")
  canvas.width = 800
  canvas.height = 480
  const ctx = canvas.getContext("2d")!
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      toneMapped: false,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(...pos)
  parent.add(mesh)
  draw(ctx)
  return { ctx, texture }
}

export function addNanoVna(scene: THREE.Scene, position: Point) {
  const black = solid(0x182123),
    dark = solid(0x202b2b),
    steel = solid(0xa4b0ad, 0.83, 0.31),
    brass = solid(0xd7a54d, 0.8, 0.28),
    ivory = solid(0xdfdfd2)
  const meter = new THREE.Group()
  meter.position.set(...position)
  scene.add(meter)
  box(meter, [0, 5, 0], [100, 10, 61], black, 3.5)
  box(meter, [0, 10.3, 0], [98, 2.2, 59], dark, 2)
  for (const x of [-45, 45])
    for (const z of [-25, 25]) {
      const screw = cylinder(meter, [x, 11.75, z], 1.4, 0.6, steel)
      screw.rotation.z = 0
      box(meter, [x, 12.08, z], [1.5, 0.1, 0.3], dark)
    }
  box(meter, [0, 11.6, 1], [74, 1.2, 44], black, 1.8)
  const lcd = face(meter, [0, 12.23, 1], 71, 41, (ctx) =>
    ctx.clearRect(0, 0, 800, 480),
  )
  face(meter, [0, 11.55, -25], 72, 6, (ctx) => {
    ctx.fillStyle = "#efefde"
    ctx.font = "bold 164px sans-serif"
    ctx.fillText("NanoVNA", 35, 330, 700)
  })
  face(meter, [-43, 11.65, -2], 9, 32, (ctx) => {
    ctx.fillStyle = "#dddccf"
    ctx.font = "bold 127px monospace"
    ctx.fillText("CH0", 85, 100)
    ctx.fillText("CH1", 85, 455)
  })
  for (const z of [-15, 16]) {
    cylinder(meter, [-51, 6, z], 4.4, 4, brass, 6)
    cylinder(meter, [-55, 6, z], 3.1, 5.5, brass)
    cylinder(meter, [-58, 6, z], 2.05, 0.5, ivory)
    cylinder(meter, [-58.4, 6, z], 0.6, 0.6, brass)
  }
  cylinder(meter, [-60, 6, -15], 4.5, 8, brass, 6)
  cylinder(meter, [-66, 6, -15], 3, 6, black)
  function drawScreen(view: { marker: number; trace: number[] }) {
    const ctx = lcd.ctx
    ctx.fillStyle = "#0d1c20"
    ctx.fillRect(0, 0, 800, 480)
    ctx.fillStyle = "#efe454"
    ctx.font = "bold 37px monospace"
    ctx.fillText("CH0  S11  LOGMAG", 20, 48)
    ctx.fillStyle = "#c4dad6"
    ctx.font = "28px monospace"
    ctx.fillText(
      view.marker + " MHz    " + formatDb(view.trace[view.marker - 30]) + " dB",
      20,
      92,
    )
    const top = 128,
      bottom = 403
    ctx.strokeStyle = "#365054"
    ctx.lineWidth = 2
    for (let i = 0; i <= 8; i++) {
      const x = 25 + i * 94
      ctx.beginPath()
      ctx.moveTo(x, top)
      ctx.lineTo(x, bottom)
      ctx.stroke()
    }
    for (let i = 0; i <= 5; i++) {
      const y = top + i * 55
      ctx.beginPath()
      ctx.moveTo(25, y)
      ctx.lineTo(778, y)
      ctx.stroke()
    }
    const floor = Math.min(-0.01, ...view.trace.filter(Number.isFinite)) * 1.15
    ctx.strokeStyle = "#f4da47"
    ctx.lineWidth = 6
    ctx.beginPath()
    view.trace.forEach((db, i) => {
      const y = Number.isFinite(db)
        ? top + 5 + ((bottom - top - 10) * db) / floor
        : bottom
      if (i === 0) ctx.moveTo(25, y)
      else ctx.lineTo(25 + (750 * i) / 120, y)
    })
    ctx.stroke()
    ctx.fillStyle = "#c4dad6"
    ctx.font = "28px monospace"
    ctx.fillText("30 MHz", 22, 453)
    ctx.fillText("150 MHz", 640, 453)
    lcd.texture.needsUpdate = true
  }
  return drawScreen
}

export function disposeBenchMeshes(
  scene: THREE.Scene,
  extras: THREE.Material[] = [],
) {
  const mats = new Set(extras)
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry.dispose()
      for (const m of [obj.material].flat()) mats.add(m)
    }
  })
  const textures = new Set<THREE.Texture>()
  for (const m of mats) {
    for (const value of Object.values(m))
      if (value instanceof THREE.Texture) textures.add(value)
    m.dispose()
  }
  for (const t of textures) t.dispose()
}
