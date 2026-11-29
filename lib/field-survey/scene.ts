import { createOperator } from "lib/operator/create-operator"
import { updateOperatorPose } from "lib/operator/update-operator-pose"
import {
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import {
  createMotorTable,
  createSurveyAntenna,
  createSurveyCart,
  createTapeHousing,
} from "./equipment"
import { createNeighborhood } from "./neighborhood"
import {
  antennaSite,
  cartSite,
  motorSite,
  returnStart,
  route,
  sampleSurvey,
} from "./plan"
import { box, paint, rod, sign } from "./shapes"
import { createSurveyCoax, createSurveyReceiver } from "./rf-equipment"

export type SurveyView = "follow" | "plan" | "bench" | "rf" | "feed" | "input"
export const isRfView = (view: SurveyView) =>
  view === "rf" || view === "feed" || view === "input"
type Labels = { feed: HTMLElement; cable: HTMLElement; input: HTMLElement }

export function createSurveyScene(host: HTMLDivElement, labels: Labels) {
  const renderer = new WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.domElement.setAttribute(
    "aria-label",
    "3D view of the operator, equipment cart and outdoor motor test",
  )
  host.appendChild(renderer.domElement)

  const scene = new Scene()
  scene.background = new Color(0xdde4d8)
  scene.fog = new Fog(0xdde4d8, 23, 91)
  scene.add(new HemisphereLight(0xfff1da, 0xa6b09e, 2.05))
  const sun = new DirectionalLight(0xffefce, 2.28)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, {
    left: -8,
    right: 8,
    top: 8,
    bottom: -8,
    near: 1,
    far: 44,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.012
  sun.shadow.bias = -0.00035
  scene.add(sun, sun.target, createNeighborhood())
  const camera = new PerspectiveCamera(41, 1, 0.025, 170)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enablePan = false
  controls.minPolarAngle = 0.06
  controls.maxPolarAngle = Math.PI * 0.475
  controls.minDistance = 0.18
  controls.maxDistance = 80
  const operator = createOperator()
  const cart = createSurveyCart()
  const table = createMotorTable()
  const tripod = createSurveyAntenna()
  const receiver = createSurveyReceiver()
  receiver.group.position.set(0.04, 0.861, 0.374)
  receiver.group.rotation.y = Math.PI / 2
  cart.group.add(receiver.group)
  const coax = createSurveyCoax(tripod.feed, receiver.rfInput)
  scene.add(operator.group, cart.group, table.group, tripod.group, coax.group)

  const measure = new Group()
  const tape = paint(0xebbd5e)
  const paintTick = paint(0x413c30)
  const offsetZ = motorSite.z + 0.65
  const spool = createTapeHousing()
  scene.add(spool)
  rod(
    measure,
    tape,
    [antennaSite.x, 0.034, offsetZ],
    [motorSite.x, 0.034, offsetZ],
    0.012,
  )
  for (const x of [antennaSite.x, motorSite.x])
    rod(
      measure,
      tape,
      [x, 0.035, offsetZ - 0.12],
      [x, 0.035, offsetZ + 0.12],
      0.016,
    )
  sign(
    measure,
    "3.0 m",
    0.49,
    0.166,
    [(antennaSite.x + motorSite.x) / 2, 0.18, offsetZ],
    { background: "#254c44" },
  )
  for (let cm = 10; cm < 300; cm += 10) {
    const tick = cm % 50 === 0 ? 0.042 : 0.023
    box(
      measure,
      paintTick,
      [0.003, 0.002, tick],
      [antennaSite.x + cm / 100, 0.046, offsetZ],
    )
  }
  scene.add(measure)

  const routeMarks = new Group()
  const trail = paint(0xd9763e)
  for (let i = 0; i <= 58; i++) {
    const p = route.getPointAt(i / 58)
    box(routeMarks, trail, [0.17, 0.018, 0.17], [p.x, 0.049, p.z])
  }
  scene.add(routeMarks)

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host
    renderer.setSize(Math.max(1, w), Math.max(1, h), false)
    camera.aspect = Math.max(1, w) / Math.max(1, h)
    camera.updateProjectionMatrix()
    previousView = undefined
  }
  let previousView: SurveyView | undefined
  let previousFraming = ""
  let lastTime = Number.NaN
  let cameraMoved = true
  controls.addEventListener("change", () => {
    cameraMoved = true
  })
  const previousFocus = new Vector3()
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()

  const tableLoad = new Vector3(0, 0.86, 0.065)
  const tripodLoad = new Vector3(0.182, 0.31, -0.36)
  const spareOnTray = new Vector3(-0.14, 0.41, 0.056)
  const trayWorld = new Vector3()
  const cartRotation = new Quaternion()
  const tableAt = motorSite.clone().setY(0.79)

  const projected = new Vector3()
  function placeLabel(element: HTMLElement, world: Vector3, show: boolean) {
    element.hidden = !show
    if (!show) return
    projected.copy(world).project(camera)
    if (
      projected.z < -1 ||
      projected.z > 1 ||
      Math.abs(projected.x) > 1.08 ||
      Math.abs(projected.y) > 1.08
    ) {
      element.hidden = true
      return
    }
    const x = ((projected.x + 1) * host.clientWidth) / 2
    const y = ((1 - projected.y) * host.clientHeight) / 2
    element.style.left = x + "px"
    element.style.top = y + "px"
  }

  function draw(time: number, view: SurveyView) {
    if (lastTime === time && previousView === view && !cameraMoved) return
    const s = sampleSurvey(time)
    const dt =
      Number.isNaN(lastTime) || Math.abs(time - lastTime) > 0.4
        ? 1
        : Math.abs(time - lastTime)
    cart.group.position.copy(s.cart)
    cart.group.rotation.y = s.cartYaw
    cart.group.updateMatrixWorld(true)
    for (const wheel of cart.wheels)
      wheel.rotation.x =
        Math.max(0, Math.min(18, time - 5)) * 17 +
        Math.max(0, Math.min(17, time - returnStart - 2)) * 17
    const packedTable = cart.group.localToWorld(tableLoad.clone())
    const packedTripod = cart.group.localToWorld(tripodLoad.clone())
    const lift = (progress: number) => Math.sin(progress * Math.PI)
    table.group.position.copy(packedTable).lerp(tableAt, s.tableTravel)
    table.group.position.y += 0.24 * lift(s.tableTravel)
    table.group.rotation.y = s.cartYaw * (1 - s.tableTravel)
    table.update(s.tableOpen, s.motorOn, s.spinning, time - s.phase.start)

    tripod.group.position.copy(packedTripod).lerp(antennaSite, s.antennaTravel)
    tripod.group.position.y += 0.65 * lift(s.antennaTravel)
    tripod.group.rotation.set(0, s.cartYaw * (1 - s.antennaTravel), 0)
    tripod.group.rotateX((1 - s.antennaOpen) * 1.48)
    tripod.group.scale.setScalar(0.7 + 0.3 * s.antennaOpen)
    tripod.update(
      s.antennaOpen,
      s.vertical,
      s.coaxPaidOut,
      s.swapProgress,
      cart.group.localToWorld(trayWorld.copy(spareOnTray)),
      cart.group.getWorldQuaternion(cartRotation),
    )
    const rfAvailable =
      s.phase.id === "connect" || s.phase.id === "swap" || s.scanning
    const rfView =
      rfAvailable && isRfView(view)
        ? view
        : view === "follow" && s.phase.id === "connect"
          ? "rf"
          : null
    receiver.update(s.mode ?? "Setup", s.vertical >= 0.5, s.band.range)
    coax.update(
      s.coaxPaidOut,
      rfView !== "feed" && rfView !== "input" && view !== "bench",
    )
    if (s.tableOpen > 0.999 && s.antennaOpen > 0.999) {
      spool.position.set(motorSite.x + 0.032, 0.014, offsetZ)
      spool.rotation.y = 0
    } else {
      spool.position.copy(
        cart.group.localToWorld(new Vector3(0.19, 0.795, -0.32)),
      )
      spool.rotation.y = s.cartYaw
    }
    measure.visible = s.tableOpen > 0.999 && s.antennaOpen > 0.999
    routeMarks.visible = view === "plan"
    operator.position.copy(s.walk)
    operator.ccwYawRadians = s.operatorYaw
    operator.walkSpeedMps = s.walking ? 1.25 : 0
    operator.isCarryingLoad = s.carrying
    const heldKit =
      s.tableTravel > 0 && s.tableTravel < 1 ? table.group : tripod.group
    if (s.carrying) {
      const toward = heldKit.position.clone().sub(s.walk)
      operator.ccwYawRadians = Math.atan2(toward.x, toward.z)
    }
    const savingTrace = s.savingTrace && rfView !== "input"
    for (const hand of operator.hands) {
      hand.isReaching =
        s.pushing || s.carrying || (savingTrace && hand.side === 1)
      hand.targetFingerCurl = hand.isReaching ? 0.71 : 0.16
      hand.targetFingerDirection.set(0, -0.9, 0.35)
      if (s.pushing) {
        hand.targetPosition.copy(
          cart.group.localToWorld(
            new Vector3(hand.side * 0.192, 0.816, -0.606),
          ),
        )
      } else if (s.carrying) {
        hand.targetPosition.copy(heldKit.position)
        hand.targetPosition.x += hand.side * 0.135
        hand.targetPosition.y = Math.max(0.71, heldKit.position.y)
      } else if (savingTrace) {
        receiver.screen.localToWorld(
          hand.targetPosition.set(0.035, 0.013, 0.025),
        )
      }
    }
    updateOperatorPose(
      operator,
      view === "input" && view !== previousView ? 1 : dt,
    )
    const isBench = view === "bench" && s.scanning
    const field = s.inField && time >= 24.2 && time < returnStart - 1.2
    const framing = rfView ?? (isBench ? "bench" : field ? "field" : "cart")
    const feed = tripod.feed.getWorldPosition(new Vector3())
    const input = receiver.rfInput.getWorldPosition(new Vector3())
    let focus: Vector3
    let offset: Vector3
    const aspect = camera.aspect
    if (view === "plan") {
      focus = new Vector3(-2, 0.12, 0)
      offset = new Vector3(0.1, 40, 21).multiplyScalar(
        Math.max(1.23, 1.81 / aspect),
      )
    } else if (framing === "input") {
      focus = receiver.screen.getWorldPosition(new Vector3()).lerp(input, 0.38)
      offset = new Vector3(-0.11, 0.095, 0.2).multiplyScalar(
        Math.max(0.92, 0.83 / aspect),
      )
    } else if (framing === "feed") {
      focus = feed.clone().add(new Vector3(0.04, 0, 0))
      offset = new Vector3(-0.4, 0.17, 0.41).multiplyScalar(
        Math.max(0.95, 0.9 / aspect),
      )
    } else if (framing === "rf") {
      focus = feed.clone().lerp(input, 0.5).setY(0.68)
      offset = new Vector3(-4.35, 2.65, -1.45).multiplyScalar(
        Math.max(0.96, 1.35 / aspect),
      )
    } else if (isBench) {
      focus = motorSite.clone().setY(0.83)
      offset = new Vector3(0.29, 0.19, 0.4).multiplyScalar(
        Math.max(0.93, 0.69 / aspect),
      )
    } else if (field) {
      focus = new Vector3((motorSite.x + cartSite.x) / 2 - 0.16, 0.68, -9.75)
      offset = new Vector3(0.45, 2.85, 7.15).multiplyScalar(
        Math.max(0.87, 1.42 / aspect),
      )
    } else {
      focus = s.cart.clone().lerp(s.walk, 0.42).setY(1.02)
      offset = new Vector3(3.15, 1.31, 2.72).multiplyScalar(
        Math.max(0.93, 0.69 / aspect),
      )
    }
    if (
      previousView !== view ||
      (view !== "plan" && previousFraming !== framing)
    ) {
      controls.target.copy(focus)
      camera.position.copy(focus).add(offset)
      controls.update()
    } else {
      const delta = focus.clone().sub(previousFocus)
      camera.position.add(delta)
      controls.target.add(delta)
    }
    previousFocus.copy(focus)
    previousFraming = framing
    previousView = view
    lastTime = time
    sun.target.position.copy(s.cart).lerp(field ? motorSite : s.walk, 0.45)
    sun.position.copy(sun.target.position).add(new Vector3(8, 12, 7))
    controls.update()
    camera.updateMatrixWorld()
    const overview = rfView === "rf" || (view === "follow" && s.scanning)
    placeLabel(labels.feed, feed, overview)
    placeLabel(labels.input, input, overview)
    placeLabel(labels.cable, coax.midpoint, overview && s.coaxPaidOut > 0.7)
    renderer.render(scene, camera)
    cameraMoved = false
  }
  return {
    draw,
    dispose() {
      observer.disconnect()
      controls.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
