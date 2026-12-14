import {
  BLDC_BOARD,
  BLDC_BOARD_PARTS,
  BLDC_ENCODER_BOARD,
  BLDC_ENCODER_PARTS,
  type BldcBoardPart,
} from "lib/models/bldc-board-layout"
import {
  createCircleHole,
  createExtrudedMesh,
  createRectangleShape,
  createStandardMaterial,
} from "lib/scene/primitives"
import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Vector3,
} from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"

const MM = 0.001

export const BLDC_PCB = {
  widthM: BLDC_BOARD.widthMm * MM,
  depthM: BLDC_BOARD.heightMm * MM,
  thicknessM: BLDC_BOARD.thicknessMm * MM,
  /** The tallest part underneath (the fuse), which a bare board rests on. */
  undersideM: 0.0027,
} as const

export const BLDC_ENCODER_PCB = {
  widthM: BLDC_ENCODER_BOARD.widthMm * MM,
  depthM: BLDC_ENCODER_BOARD.heightMm * MM,
  thicknessM: BLDC_ENCODER_BOARD.thicknessMm * MM,
} as const

export const BLDC_STATUS_LED_COLORS = {
  off: 0x2a302c,
  idle: 0x53ff9a,
  running: 0x4aa3ff,
} as const

/**
 * The double-sided RP2040 USB-PD BLDC controller (72 x 60 mm, parts on both
 * faces). Local X is board X; local -Z is the rear edge with the motor sockets,
 * so the navigation buttons face the operator. Origin: board centre, on the
 * plane the board rests on (its tallest underside part), so the PCB's own
 * underside is `BLDC_PCB.undersideM` up. Each port anchor is the pose a plug
 * takes when fully inserted, with the plug's +Y pointing out of the port.
 */
export interface BldcControllerPcb {
  group: Group
  /** LED1, the RGB status light beside the screen. */
  statusLed: Mesh<BoxGeometry, MeshBasicMaterial>
  /** DATA USB-C (J1): programs the RP2040 and carries USB commands. */
  dataPort: Object3D
  /** PWR USB-C (J19): USB Power Delivery in, up to 20 V 3 A. */
  powerPort: Object3D
  /** The three 4 mm motor sockets U, V, W in the rear edge. */
  motorSockets: Object3D[]
  /** J20, the 5-pin JST PH for the encoder cable, in the rear edge. */
  encoderHeader: Object3D
  /** The POWER slide switch's lever; it moves along Z between off and on. */
  powerLever: Mesh
  /** Top of the SPEED knob's shaft. */
  knobShaftTop: Object3D
}

/** The snap-off AS5047P encoder board (24 x 38 mm). Origin: board centre, underside. */
export interface BldcEncoderBoard {
  group: Group
  /** J30: the pose of the encoder cable's plug, pointing out of the front edge. */
  header: Object3D
}

type MaterialKey =
  | "black"
  | "ceramic"
  | "tinned"
  | "white"
  | "tantalum"
  | "sleeve"
  | "ferrite"
  | "gold"
  | "darkCavity"

const MATERIALS: Record<MaterialKey, Material> = {
  black: createStandardMaterial({ color: 0x1b1c1f, roughness: 0.55 }),
  ceramic: createStandardMaterial({ color: 0xb59468, roughness: 0.6 }),
  tinned: createStandardMaterial({
    color: 0xc9ccd1,
    metalness: 0.85,
    roughness: 0.3,
  }),
  white: createStandardMaterial({ color: 0xf1efe8, roughness: 0.5 }),
  tantalum: createStandardMaterial({ color: 0xd9b43c, roughness: 0.5 }),
  sleeve: createStandardMaterial({ color: 0x2a2f3a, roughness: 0.45 }),
  ferrite: createStandardMaterial({ color: 0x4a4d52, roughness: 0.8 }),
  gold: createStandardMaterial({
    color: 0xd9b24a,
    metalness: 0.8,
    roughness: 0.3,
  }),
  darkCavity: createStandardMaterial({ color: 0x0b0c0e, roughness: 0.8 }),
}
export const BLDC_SOLDER_MASK_MATERIAL = createStandardMaterial({
  color: 0x0f5a31,
  roughness: 0.42,
})

type Geometries = Record<MaterialKey, BufferGeometry[]>

function createGeometryLists(): Geometries {
  return {
    black: [],
    ceramic: [],
    tinned: [],
    white: [],
    tantalum: [],
    sleeve: [],
    ferrite: [],
    gold: [],
    darkCavity: [],
  }
}

interface Face {
  /** Height of the PCB's underside above the model origin. */
  undersideM: number
  thicknessM: number
}

/** Y of a point `aboveMm` off a face: up from the top face, or down from the underside. */
function getPartY(
  params: { side: "top" | "bottom"; aboveMm: number },
  face: Face,
): number {
  return params.side === "top"
    ? face.undersideM + face.thicknessM + params.aboveMm * MM
    : face.undersideM - params.aboveMm * MM
}

function addBox(
  params: {
    side: "top" | "bottom"
    xMm: number
    yMm: number
    widthMm: number
    heightMm: number
    baseMm: number
    tallMm: number
  },
  face: Face,
): BufferGeometry {
  const geometry = new BoxGeometry(
    params.widthMm * MM,
    params.tallMm * MM,
    params.heightMm * MM,
  )
  geometry.translate(
    params.xMm * MM,
    getPartY(
      { side: params.side, aboveMm: params.baseMm + params.tallMm / 2 },
      face,
    ),
    -params.yMm * MM,
  )
  return geometry
}

function addCylinder(
  params: {
    side: "top" | "bottom"
    xMm: number
    yMm: number
    diameterMm: number
    baseMm: number
    tallMm: number
  },
  face: Face,
): BufferGeometry {
  const radiusM = (params.diameterMm / 2) * MM
  const geometry = new CylinderGeometry(
    radiusM,
    radiusM,
    params.tallMm * MM,
    24,
  )
  geometry.translate(
    params.xMm * MM,
    getPartY(
      { side: params.side, aboveMm: params.baseMm + params.tallMm / 2 },
      face,
    ),
    -params.yMm * MM,
  )
  return geometry
}

const BOX_LOOK_MATERIALS: Partial<Record<BldcBoardPart["look"], MaterialKey>> =
  {
    resistor: "black",
    capacitor: "ceramic",
    chip: "black",
    diode: "black",
    tantalum: "tantalum",
    fuse: "white",
    inductor: "ferrite",
    crystal: "tinned",
    jst: "white",
    usb: "tinned",
    socket: "black",
    service_button: "tinned",
  }

/** One part as boxes and cylinders, sorted by material. */
function addPart(
  part: BldcBoardPart,
  geometries: Geometries,
  face: Face,
): void {
  const box = { ...part, baseMm: 0 }
  const boxMaterial = BOX_LOOK_MATERIALS[part.look]
  if (boxMaterial) geometries[boxMaterial].push(addBox(box, face))
  if (part.look === "can") {
    // Aluminium electrolytic: dark sleeve, bare top.
    geometries.sleeve.push(
      addCylinder(
        { ...part, diameterMm: part.widthMm, baseMm: 0, tallMm: part.tallMm },
        face,
      ),
    )
    geometries.tinned.push(
      addCylinder(
        {
          ...part,
          diameterMm: part.widthMm * 0.86,
          baseMm: part.tallMm,
          tallMm: 0.05,
        },
        face,
      ),
    )
  } else if (part.look === "buzzer") {
    geometries.black.push(
      addCylinder(
        { ...part, diameterMm: part.widthMm, baseMm: 0, tallMm: part.tallMm },
        face,
      ),
    )
  } else if (part.look === "usb") {
    // The receptacle mouth on the board's left edge.
    geometries.darkCavity.push(
      addBox(
        {
          ...part,
          xMm: part.xMm - part.widthMm / 2 - 0.03,
          widthMm: 0.1,
          heightMm: part.heightMm - 0.7,
          baseMm: 0.35,
          tallMm: part.tallMm - 0.7,
        },
        face,
      ),
    )
  } else if (part.look === "socket") {
    // The 4 mm hole in the rear face.
    geometries.gold.push(
      addBox(
        {
          ...part,
          yMm: part.yMm + part.heightMm / 2 + 0.03,
          widthMm: 4.6,
          heightMm: 0.1,
          baseMm: BLDC_BOARD.motorSocketAxisHeightMm - 2.3,
          tallMm: 4.6,
        },
        face,
      ),
    )
  } else if (part.look === "fpc") {
    geometries.black.push(addBox({ ...box, tallMm: 1 }, face))
    // The cream flip latch along its rear half.
    geometries.white.push(
      addBox(
        {
          ...box,
          yMm: part.yMm + part.heightMm * 0.22,
          heightMm: part.heightMm * 0.45,
          baseMm: 1,
          tallMm: 0.12,
        },
        face,
      ),
    )
  } else if (part.look === "mosfet") {
    // TO-252: the moulded body with its tab toward one end.
    geometries.black.push(addBox(box, face))
    geometries.tinned.push(
      addBox(
        {
          ...box,
          xMm: part.xMm - part.widthMm * 0.62,
          widthMm: part.widthMm * 0.3,
          heightMm: part.heightMm * 0.85,
          tallMm: 0.6,
        },
        face,
      ),
    )
  } else if (part.look === "button") {
    geometries.tinned.push(addBox(box, face))
    geometries.black.push(
      addCylinder(
        {
          ...part,
          diameterMm: 3.5,
          baseMm: part.tallMm,
          tallMm: BLDC_BOARD.buttonStemHeightMm - part.tallMm,
        },
        face,
      ),
    )
  } else if (part.look === "pot") {
    const shaft = BLDC_BOARD.knobShaftMm
    geometries.tinned.push(addBox(box, face))
    geometries.tinned.push(
      addCylinder(
        {
          side: part.side,
          xMm: shaft.xMm,
          yMm: shaft.yMm,
          diameterMm: shaft.diameterMm,
          baseMm: part.tallMm,
          tallMm: shaft.tipHeightMm - part.tallMm,
        },
        face,
      ),
    )
  } else if (part.look === "slide") {
    geometries.tinned.push(addBox(box, face))
  }
}

function mergeLists(
  geometries: Geometries,
): Partial<Record<MaterialKey, BufferGeometry>> {
  const merged: Partial<Record<MaterialKey, BufferGeometry>> = {}
  for (const key of Object.keys(geometries) as MaterialKey[])
    if (geometries[key].length > 0)
      merged[key] = mergeGeometries(geometries[key])
  return merged
}

function addMergedParts(
  group: Group,
  merged: Partial<Record<MaterialKey, BufferGeometry>>,
): void {
  for (const [key, geometry] of Object.entries(merged)) {
    const mesh = new Mesh(geometry, MATERIALS[key as MaterialKey])
    mesh.castShadow = key !== "darkCavity"
    mesh.receiveShadow = true
    group.add(mesh)
  }
}

const MAIN_FACE: Face = {
  undersideM: BLDC_PCB.undersideM,
  thicknessM: BLDC_PCB.thicknessM,
}
const ENCODER_FACE: Face = {
  undersideM: 0,
  thicknessM: BLDC_ENCODER_PCB.thicknessM,
}

let sharedMainParts: Partial<Record<MaterialKey, BufferGeometry>> | null = null
let sharedEncoderParts: Partial<Record<MaterialKey, BufferGeometry>> | null =
  null

/** Every placed part of the main board, one geometry per material, shared by all boards. */
function getMainPartGeometries(): Partial<Record<MaterialKey, BufferGeometry>> {
  if (sharedMainParts) return sharedMainParts
  const geometries = createGeometryLists()
  for (const part of BLDC_BOARD_PARTS) {
    // The status LED is its own mesh so each board can light it.
    if (part.look === "led") continue
    addPart(part, geometries, MAIN_FACE)
  }
  sharedMainParts = mergeLists(geometries)
  return sharedMainParts
}

function getEncoderPartGeometries(): Partial<
  Record<MaterialKey, BufferGeometry>
> {
  if (sharedEncoderParts) return sharedEncoderParts
  const geometries = createGeometryLists()
  for (const part of BLDC_ENCODER_PARTS) addPart(part, geometries, ENCODER_FACE)
  sharedEncoderParts = mergeLists(geometries)
  return sharedEncoderParts
}

/** A plug pose: `outward` is where the plug's +Y points, `across` is its width (+X). */
function createPortAnchor(params: {
  position: [number, number, number]
  across: Vector3
  outward: Vector3
}): Object3D {
  const anchor = new Object3D()
  anchor.position.set(...params.position)
  const thickness = params.across.clone().cross(params.outward)
  anchor.quaternion.setFromRotationMatrix(
    new Matrix4().makeBasis(params.across, params.outward, thickness),
  )
  return anchor
}

export function createBldcControllerPcb(): BldcControllerPcb {
  const group = new Group()
  const board = createRectangleShape({
    widthM: BLDC_PCB.widthM,
    depthM: BLDC_PCB.depthM,
  })
  const hole = BLDC_BOARD.mountingHoleOffsetMm
  for (const xSign of [-1, 1])
    for (const ySign of [-1, 1])
      board.holes.push(
        createCircleHole({
          x: xSign * hole.xMm * MM,
          y: ySign * hole.yMm * MM,
          radiusM: (BLDC_BOARD.mountingHoleDiameterMm / 2) * MM,
        }),
      )
  group.add(
    createExtrudedMesh({
      shape: board,
      depthM: BLDC_PCB.thicknessM,
      material: BLDC_SOLDER_MASK_MATERIAL,
      baseYM: BLDC_PCB.undersideM,
    }),
  )
  addMergedParts(group, getMainPartGeometries())

  const topY = BLDC_PCB.undersideM + BLDC_PCB.thicknessM
  const led = BLDC_BOARD.statusLedMm
  const statusLed = new Mesh(
    new BoxGeometry(0.0016, 0.0006, 0.0015),
    new MeshBasicMaterial({ color: BLDC_STATUS_LED_COLORS.off }),
  )
  statusLed.position.set(led.xMm * MM, topY + 0.0003, -led.yMm * MM)
  group.add(statusLed)

  const lever = BLDC_BOARD.powerSwitchMm
  const powerLever = new Mesh(
    new BoxGeometry(lever.leverReachMm * MM, 0.002, 0.002),
    MATERIALS.black,
  )
  powerLever.castShadow = true
  powerLever.position.set(
    (BLDC_BOARD.widthMm / 2 + lever.leverReachMm / 2) * MM,
    topY + 0.0027,
    -lever.yMm * MM + BLDC_POWER_LEVER_OFF_ZM,
  )
  group.add(powerLever)

  const { usbBodyMm } = BLDC_BOARD
  const usbY = topY + (usbBodyMm.heightMm / 2) * MM
  // USB-C plugs come out of the left edge (local -X), lying flat.
  const outOfLeftEdge = {
    across: new Vector3(0, 0, -1),
    outward: new Vector3(-1, 0, 0),
  }
  const dataPort = createPortAnchor({
    position: [
      BLDC_BOARD.usbMouthXMm * MM,
      usbY,
      -BLDC_BOARD.dataUsbCenterMm.yMm * MM,
    ],
    ...outOfLeftEdge,
  })
  const powerPort = createPortAnchor({
    position: [
      BLDC_BOARD.usbMouthXMm * MM,
      usbY,
      -BLDC_BOARD.powerUsbCenterMm.yMm * MM,
    ],
    ...outOfLeftEdge,
  })
  // Motor leads and the encoder cable come out of the rear edge (local -Z).
  const outOfRearEdge = {
    across: new Vector3(1, 0, 0),
    outward: new Vector3(0, 0, -1),
  }
  const motorSockets = BLDC_BOARD.motorSocketXMm.map((xMm) =>
    createPortAnchor({
      position: [
        xMm * MM,
        topY + BLDC_BOARD.motorSocketAxisHeightMm * MM,
        -BLDC_BOARD.motorSocketMouthYMm * MM,
      ],
      ...outOfRearEdge,
    }),
  )
  const header = BLDC_BOARD.encoderHeaderMm
  const encoderHeader = createPortAnchor({
    position: [
      header.xMm * MM,
      topY + (header.heightMm / 2) * MM,
      -header.yMm * MM,
    ],
    ...outOfRearEdge,
  })
  const knobShaftTop = new Object3D()
  knobShaftTop.position.set(
    BLDC_BOARD.knobShaftMm.xMm * MM,
    topY + BLDC_BOARD.knobShaftMm.tipHeightMm * MM,
    -BLDC_BOARD.knobShaftMm.yMm * MM,
  )
  group.add(dataPort, powerPort, ...motorSockets, encoderHeader, knobShaftTop)
  return {
    group,
    statusLed,
    dataPort,
    powerPort,
    motorSockets,
    encoderHeader,
    powerLever,
    knobShaftTop,
  }
}

/** The POWER lever's Z offset from the switch centre when off, and its travel to on. */
export const BLDC_POWER_LEVER_OFF_ZM = 0.001
export const BLDC_POWER_LEVER_TRAVEL_M = -0.002

export function createBldcEncoderBoard(): BldcEncoderBoard {
  const group = new Group()
  const board = createRectangleShape({
    widthM: BLDC_ENCODER_PCB.widthM,
    depthM: BLDC_ENCODER_PCB.depthM,
  })
  for (const [xMm, yMm] of BLDC_ENCODER_BOARD.mountingHolesMm)
    board.holes.push(
      createCircleHole({
        x: xMm * MM,
        y: yMm * MM,
        radiusM: (BLDC_ENCODER_BOARD.mountingHoleDiameterMm / 2) * MM,
      }),
    )
  group.add(
    createExtrudedMesh({
      shape: board,
      depthM: BLDC_ENCODER_PCB.thicknessM,
      material: BLDC_SOLDER_MASK_MATERIAL,
    }),
  )
  addMergedParts(group, getEncoderPartGeometries())
  const { headerMm } = BLDC_ENCODER_BOARD
  // The cable leaves the front edge (local +Z), away from the main board.
  const header = createPortAnchor({
    position: [
      headerMm.xMm * MM,
      BLDC_ENCODER_PCB.thicknessM + (headerMm.heightMm / 2) * MM,
      -(headerMm.yMm - 3) * MM,
    ],
    across: new Vector3(-1, 0, 0),
    outward: new Vector3(0, 0, 1),
  })
  group.add(header)
  return { group, header }
}
