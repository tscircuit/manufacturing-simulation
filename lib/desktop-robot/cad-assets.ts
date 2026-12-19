import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"

export interface GearPart {
  name: string
  category: string
  color: string
  motion: string
  phase: number
  vertices: number[]
  indices: number[]
}
export interface GearCad {
  ratio: number
  parts: GearPart[]
  interface: {
    motor_shaft_diameter: number
    rear_z: number
    output_face_z: number
    motor_shaft_diameter_mm?: number
  }
}
export interface DesktopCadAssets {
  motor: Group
  controller: Group
  motherboard: Group
  gearbox: GearCad
}
export const CAD_FILES = {
  motor: "nema17-motor.glb",
  controller: "nema17-controller.glb",
  motherboard: "usb-pd-cm4-carrier.glb",
  gearbox: "cg58.json",
} as const
const loader = new GLTFLoader()
let pending: Promise<DesktopCadAssets> | undefined
/** Self-hosted, pinned published CAD. Failure is surfaced by the factory runtime. */
export function loadDesktopCadAssets(): Promise<DesktopCadAssets> {
  return (pending ??= (async () => {
    const base = "./desktop-robot/cad/"
    const [motor, controller, motherboard, r] = await Promise.all([
      loader.loadAsync(base + CAD_FILES.motor),
      loader.loadAsync(base + CAD_FILES.controller),
      loader.loadAsync(base + CAD_FILES.motherboard),
      fetch(base + CAD_FILES.gearbox),
    ])
    if (!r.ok) throw new Error(`CG58 CAD HTTP ${r.status}`)
    const gearbox: GearCad = await r.json()
    if (gearbox.ratio !== 19 || gearbox.parts.length !== 44)
      throw new Error("Unexpected CG58 CAD revision")
    return {
      motor: motor.scene,
      controller: controller.scene,
      motherboard: motherboard.scene,
      gearbox,
    }
  })())
}
const renderTemplates = new WeakMap<Group, Group>()
/** Batch static CAD by identical material without simplifying any triangles or placements. */
function renderTemplate(source: Group): Group {
  const cached = renderTemplates.get(source)
  if (cached) return cached
  source.updateWorldMatrix(true, true)
  const result = new Group(),
    batches = new Map<
      string,
      { material: MeshStandardMaterial; geometries: BufferGeometry[] }
    >(),
    names: string[] = []
  source.traverse((object) => {
    if (!(object instanceof Mesh)) return
    names.push(object.name)
    const material = object.material
    if (
      Array.isArray(material) ||
      !(material instanceof MeshStandardMaterial) ||
      material.map
    ) {
      result.add(object.clone())
      return
    }
    const key = JSON.stringify([
      material.color.getHex(),
      material.metalness,
      material.roughness,
      material.opacity,
      material.transparent,
      material.side,
      material.vertexColors,
      material.emissive.getHex(),
      material.emissiveIntensity,
    ])
    let g = object.geometry.clone().applyMatrix4(object.matrixWorld)
    if (g.index) g = g.toNonIndexed()
    for (const attr of Object.keys(g.attributes))
      if (!["position", "normal", "color"].includes(attr))
        g.deleteAttribute(attr)
    if (!g.getAttribute("normal")) g.computeVertexNormals()
    if (!g.getAttribute("color"))
      g.setAttribute(
        "color",
        new Float32BufferAttribute(
          new Float32Array(g.getAttribute("position").count * 3).fill(1),
          3,
        ),
      )
    let batch = batches.get(key)
    if (!batch) {
      batch = { material, geometries: [] }
      batches.set(key, batch)
    }
    batch.geometries.push(g)
  })
  for (const batch of batches.values()) {
    const geometry = mergeGeometries(batch.geometries, false)
    if (!geometry) throw new Error("Cannot batch CAD geometry")
    const mesh = new Mesh(geometry, batch.material)
    result.add(mesh)
    for (const g of batch.geometries) g.dispose()
  }
  result.userData.sourceComponentNames = names
  renderTemplates.set(source, result)
  return result
}
export function cloneCad(source: Group, name: string): Group {
  const result = renderTemplate(source).clone(true)
  result.name = name
  result.scale.setScalar(0.001)
  // The closed external covers cast the normal-view shadows. Internal PCB shadows are unnecessary.
  result.traverse((o) => {
    if (o instanceof Mesh) o.castShadow = o.receiveShadow = false
  })
  return result
}
/** Canonical drive axis +Z: motor front z=0, rear PCB z=-45, gearbox output z=40 mm. */
export function createCadDrive(
  assets: DesktopCadAssets,
  name: string,
  withGearbox: boolean,
) {
  const root = new Group()
  root.name = name
  const motor = cloneCad(assets.motor, `${name} · real NEMA17 CAD`)
  root.add(motor)
  const pcb = cloneCad(assets.controller, `${name} · real RP2040 PCB CAD`)
  pcb.rotation.x = -Math.PI / 2
  pcb.position.z = -0.045
  root.add(pcb)
  const gearbox = new Group()
  gearbox.name = `${name} · CG58 19:1 (44 source solids)`
  gearbox.position.z = 0.024
  root.add(gearbox)
  const parts: { mesh: Mesh; data: GearPart }[] = []
  if (withGearbox)
    for (const data of assets.gearbox.parts) {
      const geometry = new BufferGeometry()
      geometry.setAttribute(
        "position",
        new Float32BufferAttribute(
          data.vertices.map((v) => v * 0.001),
          3,
        ),
      )
      geometry.setIndex(data.indices)
      geometry.computeVertexNormals()
      const mesh = new Mesh(
        geometry,
        new MeshStandardMaterial({
          color: data.color,
          metalness:
            data.category === "Bearings" || data.category === "Pins"
              ? 0.6
              : 0.15,
          roughness: 0.5,
        }),
      )
      mesh.name = data.name
      mesh.castShadow = true
      gearbox.add(mesh)
      parts.push({ mesh, data })
    }
  return {
    root,
    motor,
    pcb,
    gearbox,
    parts,
    setInspect(value: boolean) {
      motor.visible = pcb.visible = value
      for (const { mesh, data } of parts)
        mesh.visible = value
          ? data.category !== "Housing"
          : data.category === "Housing" ||
            data.name === "Output carrier and flange"
    },
    update(outputAngle: number) {
      if (!withGearbox) return
      const input = -19 * outputAngle
      for (const { mesh, data } of parts) {
        mesh.rotation.z = 0
        mesh.position.set(0, 0, 0)
        if (data.motion === "input") mesh.rotation.z = input
        else if (data.motion === "output") mesh.rotation.z = outputAngle
        else if (data.motion === "orbit" || data.motion === "disc") {
          const p = data.phase,
            angle = p + input
          // Source solids already include their opposed initial eccentric offset / disc phase.
          if (data.motion === "orbit") {
            mesh.position.set(
              0.0007 * (Math.cos(angle) - Math.cos(p)),
              0.0007 * (Math.sin(angle) - Math.sin(p)),
              0,
            )
          } else {
            mesh.rotation.z = outputAngle
            mesh.position.set(
              0.0007 * (Math.cos(angle) - Math.cos(p + outputAngle)),
              0.0007 * (Math.sin(angle) - Math.sin(p + outputAngle)),
              0,
            )
          }
        }
      }
    },
  }
}
