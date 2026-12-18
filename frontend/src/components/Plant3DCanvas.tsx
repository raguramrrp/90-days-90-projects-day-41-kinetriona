import React, { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Eye, Focus, Layers, Radio, RotateCcw } from 'lucide-react'
import {
  createPlantTextures,
  createSharedPBRMaterials,
  disposeMaterials,
  disposeTextureSet,
  type SharedPBRMaterials,
} from './plant3d/textures'
import { buildFactoryArchitecture } from './plant3d/architecture'
import {
  buildMachineAssembly,
  createSixPackCaseMesh,
  getMachineSensorPorts,
  type ForkliftShuttleHandle,
  type Plant3DMachine,
  type Plant3DSensor,
  type RobotPalletizerHandle,
  type RotorSpec,
} from './plant3d/machines'
import { buildPlantConnections, type ConnectionLayer, type FlowMoverSpec } from './plant3d/piping'

export type { Plant3DMachine, Plant3DSensor }

export interface Plant3DArea {
  id: number
  name: string
  label_x: number
  label_y: number
}

interface Plant3DCanvasProps {
  machines: Plant3DMachine[]
  areas: Plant3DArea[]
  selectedMachineId: number | null
  focusRequest?: { machineId: number; nonce: number } | null
  onSelectMachine: (id: number) => void
  onSelectSensor?: (sensorId: number) => void
}

interface MachineRuntimeHandle {
  rotors: { spec: RotorSpec; baseSpeed: number; baseOscillate?: RotorSpec['oscillate'] }[]
  faultBeacon: THREE.Mesh
  faultFrame: THREE.LineSegments
  worldPos: THREE.Vector3
}

const STATUS_CSS: Record<string, string> = {
  healthy: 'bg-[#059669]',
  watch: 'bg-[#D97706]',
  degrading: 'bg-[#EA580C]',
  critical: 'bg-[#DC2626]',
  offline: 'bg-[#778397]',
}

const HERO_BADGE_CODES = new Set([
  'RW-P01',
  'TK-101',
  'P-101',
  'PT-F21',
  'P-104',
  'M-208',
  'RO-V34',
  'UV-49',
  'O3-50',
  'TW-T56',
  'P-102',
  'BM-63',
  'C-310',
  'RN-74',
  'G-401',
  'CP-86',
  'LB-91',
  'CV-501',
  'TRB-601',
  'PL-110',
  'WH-113',
  'DP-115',
  'UT-118',
  'EL-126',
  'TX-101',
  'F-112',
  'HVAC-01',
])

const OVERVIEW_TARGET = new THREE.Vector3(-1.0, 0.9, -0.5)
const OVERVIEW_OFFSET = new THREE.Vector3(-2.5, 29.0, 38.5)
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1)

function layoutToWorld(lx: number | null, ly: number | null): THREE.Vector3 {
  const xPct = lx ?? 50
  const yPct = ly ?? 50
  return new THREE.Vector3(((xPct - 50) / 50) * 29.0, 0, ((yPct - 50) / 50) * 17.0)
}

export function Plant3DCanvas({
  machines,
  areas,
  selectedMachineId,
  focusRequest,
  onSelectMachine,
  onSelectSensor,
}: Plant3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const overlayLayerRef = useRef<HTMLDivElement>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const worldGroupRef = useRef<THREE.Group | null>(null)
  const sharedMatsRef = useRef<SharedPBRMaterials | null>(null)
  const selectionFrameRef = useRef<THREE.LineSegments | null>(null)
  const desiredTargetRef = useRef<THREE.Vector3 | null>(null)
  const desiredCamPosRef = useRef<THREE.Vector3 | null>(null)
  const userDraggingRef = useRef(false)
  const projectionDirtyRef = useRef(true)

  const rotorsRef = useRef<RotorSpec[]>([])
  const flowMoversRef = useRef<FlowMoverSpec[]>([])
  const robotHandlesRef = useRef<RobotPalletizerHandle[]>([])
  const forkliftShuttleRef = useRef<{
    handle: ForkliftShuttleHandle
    pickX: number
    dropX: number
    aisleZ: number
    phase: number
    active: boolean
    unloadedThisCycle: boolean
    deliveredStackMeshes: THREE.Object3D[]
    deliveredCount: number
  } | null>(null)
  const pickTargetsRef = useRef<{ mesh: THREE.Object3D; machineId: number }[]>([])
  const machineRuntimeRef = useRef<Map<number, MachineRuntimeHandle>>(new Map())

  const badgeElsRef = useRef<Map<number, HTMLButtonElement>>(new Map())
  const areaElsRef = useRef<Map<number, HTMLDivElement>>(new Map())
  const sensorElsRef = useRef<Map<number, HTMLButtonElement>>(new Map())

  const machineAnchorsRef = useRef<{ id: number; pos: THREE.Vector3 }[]>([])
  const areaAnchorsRef = useRef<{ id: number; pos: THREE.Vector3 }[]>([])
  const sensorAnchorsRef = useRef<{ id: number; worldPos: THREE.Vector3 }[]>([])

  const selectedMachineRef = useRef<Plant3DMachine | null>(null)
  const showSensorValuesRef = useRef(false)
  const [pinsExpanded, setPinsExpanded] = useState(false)
  const pinsExpandedRef = useRef(false)
  const onSelectMachineRef = useRef(onSelectMachine)
  onSelectMachineRef.current = onSelectMachine

  const [connLayer, setConnLayer] = useState<ConnectionLayer>('all')
  const [selectedZone, setSelectedZone] = useState<string>('')
  const [showSensorValues, setShowSensorValues] = useState(false)
  showSensorValuesRef.current = showSensorValues

  const machineMap = useMemo(() => {
    const map = new Map<string, Plant3DMachine>()
    for (const m of machines) map.set(m.asset_code, m)
    return map
  }, [machines])

  const selectedMachine = useMemo(
    () => machines.find((m) => m.id === selectedMachineId) || null,
    [machines, selectedMachineId]
  )
  selectedMachineRef.current = selectedMachine

  // Stable key that ONLY changes if physical layout or active connection layer changes (NOT on 5s telemetry updates)
  const structuralKey = useMemo(() => {
    const mKey = machines
      .map((m) => `${m.id}:${m.asset_code}:${m.layout_x ?? ''}:${m.layout_y ?? ''}:${m.archetype_3d ?? ''}`)
      .join('|')
    return `${connLayer}::${mKey}`
  }, [machines, connLayer])

  const badgeItems = useMemo(() => {
    return machines.filter((m) => {
      const stateStr = m.twin_state || m.operating_status.toUpperCase()
      const isAlerted =
        m.operating_status !== 'healthy' ||
        stateStr === 'FAULT' ||
        stateStr === 'EMERGENCY_STOP' ||
        stateStr === 'WARNING'
      const inSelectedZone = Boolean(selectedZone && (m as any).department === selectedZone)
      return m.id === selectedMachineId || isAlerted || HERO_BADGE_CODES.has(m.asset_code) || inSelectedZone
    })
  }, [machines, selectedMachineId, selectedZone])

  const sensorItems = useMemo(() => {
    return selectedMachine?.mounted_sensors?.slice(0, 4) || []
  }, [selectedMachine])

  const focusPreset = (target: THREE.Vector3, camOffset: THREE.Vector3) => {
    desiredTargetRef.current = target.clone()
    desiredCamPosRef.current = target.clone().add(camOffset)
    projectionDirtyRef.current = true
  }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xe2e8f0)
    scene.fog = new THREE.FogExp2(0xe2e8f0, 0.0038)

    const width = container.clientWidth || 960
    const height = container.clientHeight || 480
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 240)
    camera.position.copy(OVERVIEW_TARGET).add(OVERVIEW_OFFSET)
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    container.innerHTML = ''
    container.appendChild(renderer.domElement)
    rendererRef.current = renderer

    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex

    const tex = createPlantTextures()
    const mats = createSharedPBRMaterials(tex)
    sharedMatsRef.current = mats

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.09
    controls.rotateSpeed = 0.9
    controls.panSpeed = 0.95
    controls.zoomSpeed = 1.15
    controls.screenSpacePanning = true
    controls.enableRotate = true
    controls.enablePan = true
    controls.enableZoom = true
    controls.minPolarAngle = 0.08
    controls.maxPolarAngle = Math.PI * 0.475
    controls.minDistance = 2.0
    controls.maxDistance = 88.0
    controls.target.copy(OVERVIEW_TARGET)
    controlsRef.current = controls

    const onControlStart = () => {
      userDraggingRef.current = true
      desiredTargetRef.current = null
      desiredCamPosRef.current = null
      if (overlayLayerRef.current) {
        overlayLayerRef.current.style.pointerEvents = 'none'
      }
    }
    const onControlEnd = () => {
      userDraggingRef.current = false
      if (overlayLayerRef.current) {
        overlayLayerRef.current.style.pointerEvents = ''
      }
    }
    const onControlChange = () => {
      projectionDirtyRef.current = true
    }
    controls.addEventListener('start', onControlStart)
    controls.addEventListener('end', onControlEnd)
    controls.addEventListener('change', onControlChange)

    scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.92))
    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.38)
    keyLight.position.set(18, 32, 20)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.left = -38
    keyLight.shadow.camera.right = 38
    keyLight.shadow.camera.top = 28
    keyLight.shadow.camera.bottom = -28
    scene.add(keyLight)

    const fillLight = new THREE.DirectionalLight(0xbfdbfe, 0.55)
    fillLight.position.set(-28, 16, -22)
    scene.add(fillLight)

    buildFactoryArchitecture(scene, tex, mats)

    const worldGroup = new THREE.Group()
    scene.add(worldGroup)
    worldGroupRef.current = worldGroup

    // Reusable orange highlight border around currently selected machine
    const selBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(UNIT_BOX),
      new THREE.LineBasicMaterial({ color: 0xf28a13 })
    )
    selBox.scale.set(1.85, 0.08, 1.3)
    selBox.visible = false
    scene.add(selBox)
    selectionFrameRef.current = selBox

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let downPos = { x: 0, y: 0 }
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY }
    }
    const onPointerUp = (e: PointerEvent) => {
      if (e.button !== 0) return
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const targets = pickTargetsRef.current
      const hits = raycaster.intersectObjects(
        targets.map((t) => t.mesh),
        false
      )
      if (hits.length > 0) {
        const hitObj = hits[0].object
        const mid = hitObj.userData.machineId
        if (typeof mid === 'number') onSelectMachineRef.current(mid)
      }
    }
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointerup', onPointerUp)

    const onResize = () => {
      if (!container) return
      const w = container.clientWidth || 960
      const h = container.clientHeight || 480
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
      projectionDirtyRef.current = true
    }
    const ro = new ResizeObserver(onResize)
    ro.observe(container)

    let animId = 0
    let simElapsed = 0
    let prevTime = performance.now()
    const tmpVec = new THREE.Vector3()
    const flowTan = new THREE.Vector3()
    const zUp = new THREE.Vector3(0, 0, 1)
    const scratchLabels: { id: number; x: number; y: number; visible: boolean }[] = []
    const fanOffsets = [
      [-64, -20],
      [64, -20],
      [-68, 22],
      [68, 22],
    ]

    const projectOverlays = () => {
      const w = container.clientWidth || 960
      const h = container.clientHeight || 480

      scratchLabels.length = 0
      for (const { id, pos } of machineAnchorsRef.current) {
        tmpVec.copy(pos).project(camera)
        const sx = (tmpVec.x * 0.5 + 0.5) * w
        const sy = (-tmpVec.y * 0.5 + 0.5) * h
        scratchLabels.push({
          id,
          x: sx,
          y: sy,
          visible: tmpVec.z < 1 && tmpVec.x > -0.97 && tmpVec.x < 0.97 && sy > 46 && sy < h - 42,
        })
      }

      // Fast 2-pass de-overlap on visible machine callouts
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < scratchLabels.length; i++) {
          const a = scratchLabels[i]
          if (!a.visible) continue
          for (let j = i + 1; j < scratchLabels.length; j++) {
            const b = scratchLabels[j]
            if (!b.visible) continue
            const dx = b.x - a.x
            const dy = b.y - a.y
            if (Math.abs(dx) < 62 && Math.abs(dy) < 22) {
              const pushY = dy >= 0 ? 11 : -11
              a.y = Math.max(48, Math.min(h - 44, a.y - pushY))
              b.y = Math.max(48, Math.min(h - 44, b.y + pushY))
            }
          }
        }
      }

      for (const item of scratchLabels) {
        const el = badgeElsRef.current.get(item.id)
        if (!el) continue
        if (!item.visible) {
          el.style.display = 'none'
        } else {
          el.style.display = ''
          el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, -50%)`
        }
      }

      for (const { id, pos } of areaAnchorsRef.current) {
        const el = areaElsRef.current.get(id)
        if (!el) continue
        tmpVec.copy(pos).project(camera)
        const sx = (tmpVec.x * 0.5 + 0.5) * w
        const sy = (-tmpVec.y * 0.5 + 0.5) * h
        const vis = tmpVec.z < 1 && tmpVec.x > -0.95 && tmpVec.x < 0.95 && sy > 48 && sy < h - 44
        if (!vis) {
          el.style.display = 'none'
        } else {
          el.style.display = ''
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`
        }
      }

      const sel = selectedMachineRef.current
      const camDist = sel
        ? camera.position.distanceTo(layoutToWorld(sel.layout_x, sel.layout_y))
        : 35
      const expanded = camDist < 15.5 || showSensorValuesRef.current
      if (expanded !== pinsExpandedRef.current) {
        pinsExpandedRef.current = expanded
        setPinsExpanded(expanded)
      }

      sensorAnchorsRef.current.forEach(({ id, worldPos }, idx) => {
        const el = sensorElsRef.current.get(id)
        if (!el) return
        tmpVec.copy(worldPos).project(camera)
        const [dx, dy] = expanded ? fanOffsets[idx % fanOffsets.length] : [0, 0]
        const sx = (tmpVec.x * 0.5 + 0.5) * w + dx
        const sy = (-tmpVec.y * 0.5 + 0.5) * h + dy
        const vis = tmpVec.z < 1 && tmpVec.x > -0.95 && tmpVec.x < 0.95 && sy > 46 && sy < h - 44
        if (!vis) {
          el.style.display = 'none'
        } else {
          el.style.display = ''
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`
        }
      })
    }

    const animate = () => {
      animId = requestAnimationFrame(animate)
      const nowMs = performance.now()
      const dt = Math.min(0.05, Math.max(0.004, (nowMs - prevTime) / 1000))
      prevTime = nowMs
      const scaleDt = dt * 60.0
      simElapsed += dt

      if (desiredTargetRef.current && desiredCamPosRef.current && !userDraggingRef.current) {
        controls.target.lerp(desiredTargetRef.current, 0.16)
        camera.position.lerp(desiredCamPosRef.current, 0.16)
        projectionDirtyRef.current = true
        if (camera.position.distanceTo(desiredCamPosRef.current) < 0.14) {
          desiredTargetRef.current = null
          desiredCamPosRef.current = null
        }
      }

      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -32, 32)
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -18, 18)
      controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.4, 5.5)
      controls.update()

      for (const r of rotorsRef.current) {
        if (r.oscillate) {
          const val = Math.sin(simElapsed * r.oscillate.freq + r.oscillate.phase) * r.oscillate.amp
          if (r.oscillate.baseY !== undefined) r.obj.position.y = r.oscillate.baseY + val
          else if (r.axis === 'x') r.obj.position.x = val
          else r.obj.rotation[r.axis] = val
        } else if (r.speed !== 0) {
          r.obj.rotation[r.axis] += r.speed * scaleDt
        }
      }

      for (const fm of flowMoversRef.current) {
        if (fm.active === false) continue
        fm.t = (fm.t + fm.speed * scaleDt) % 1
        fm.curve.getPointAt(fm.t, fm.mesh.position)
        if (fm.onProgress) fm.onProgress(fm.t)
        if (fm.orientToCurve) {
          fm.curve.getTangentAt(fm.t, flowTan)
          if (flowTan.lengthSq() > 0.0001) {
            fm.mesh.quaternion.setFromUnitVectors(zUp, flowTan.normalize())
          }
        }
      }

      // Full-aisle Electric Forklift Dispatch Cycle: WH-113 Rack -> Carry Load -> DP-115 Dock -> Return Empty -> Repeat
      const fl = forkliftShuttleRef.current
      if (fl) {
        if (fl.active) {
          fl.phase = (fl.phase + dt / 14.0) % 1.0
        }
        const p = fl.phase
        let fx = fl.pickX
        let fRotY = 0
        let liftY = 0.24
        let carrying = false
        if (p < 0.12) {
          // Loading at WH-113 rack
          const t = p / 0.12
          fx = fl.pickX
          fRotY = 0
          liftY = 0.08 + t * 0.24
          carrying = t > 0.35
          fl.unloadedThisCycle = false
        } else if (p < 0.50) {
          // Carrying loaded pallet full length from WH-113 to DP-115
          const t = (p - 0.12) / 0.38
          const ease = t * t * (3 - 2 * t)
          fx = THREE.MathUtils.lerp(fl.pickX, fl.dropX, ease)
          fRotY = 0
          liftY = 0.32
          carrying = true
        } else if (p < 0.62) {
          // Unloading onto DP-115 dock stack
          const t = (p - 0.50) / 0.12
          fx = fl.dropX
          fRotY = 0
          liftY = 0.32 - Math.sin(t * Math.PI) * 0.2
          carrying = t < 0.5
          if (t >= 0.5 && !fl.unloadedThisCycle) {
            fl.unloadedThisCycle = true
            fl.deliveredCount = Math.min(fl.deliveredStackMeshes.length, (fl.deliveredCount % fl.deliveredStackMeshes.length) + 1)
            fl.deliveredStackMeshes.forEach((m, i) => {
              m.visible = i < fl.deliveredCount
            })
          }
        } else if (p < 0.96) {
          // Returning empty to WH-113 rack
          const t = (p - 0.62) / 0.34
          const ease = t * t * (3 - 2 * t)
          fx = THREE.MathUtils.lerp(fl.dropX, fl.pickX, ease)
          fRotY = Math.PI
          liftY = 0.18
          carrying = false
        } else {
          // Turning around smoothly to face DP-115 for next pickup
          const t = (p - 0.96) / 0.04
          fx = fl.pickX
          fRotY = Math.PI * (1 - t)
          liftY = 0.16
          carrying = false
        }
        fl.handle.root.position.set(fx, 0, fl.aisleZ)
        fl.handle.root.rotation.y = fRotY
        fl.handle.carriage.position.y = liftY
        fl.handle.load.visible = carrying
      }

      // Real 4-Phase Pick-and-Place Palletizer Cycle (Pick Infeed Table -> Swing Loaded -> Place onto Pallet Stack -> Return Empty)
      for (const rb of robotHandlesRef.current) {
        if (rb.active) {
          rb.phase = (rb.phase + dt / 6.5) % 1.0
        }
        const p = rb.phase
        let yaw = Math.PI
        let dip = 0
        let gripped = false
        let showInfeed = true
        if (p < 0.2) {
          // Pick carton from infeed roller table at -X
          const t = p / 0.2
          yaw = Math.PI
          dip = -Math.sin(t * Math.PI) * 0.28
          gripped = t >= 0.52
          showInfeed = t < 0.52
          rb.droppedThisCycle = false
        } else if (p < 0.52) {
          // Swing loaded 180° across turret to wooden pallet at +X
          const t = (p - 0.2) / 0.32
          const ease = t * t * (3 - 2 * t)
          yaw = Math.PI * (1 - ease)
          dip = 0
          gripped = true
          showInfeed = false
        } else if (p < 0.72) {
          // Lower & release onto next wooden pallet slot
          const t = (p - 0.52) / 0.2
          yaw = 0
          dip = -Math.sin(t * Math.PI) * 0.32
          gripped = t < 0.5
          showInfeed = false
          if (t >= 0.5 && !rb.droppedThisCycle) {
            rb.droppedThisCycle = true
            rb.placedCount = (rb.placedCount % rb.palletStack.length) + 1
            rb.palletStack.forEach((c, idx) => {
              c.visible = idx < rb.placedCount
            })
          }
        } else {
          // Return empty back to infeed table at -X
          const t = (p - 0.72) / 0.28
          const ease = t * t * (3 - 2 * t)
          yaw = Math.PI * ease
          dip = 0
          gripped = false
          showInfeed = t > 0.35
        }
        rb.waist.rotation.y = yaw
        rb.armPitch.position.y = 0.22 + dip
        rb.gripperLoad.visible = gripped
        rb.pickPack.visible = showInfeed
      }

      renderer.render(scene, camera)

      if (projectionDirtyRef.current) {
        projectionDirtyRef.current = false
        projectOverlays()
      }
    }

    animate()

    return () => {
      cancelAnimationFrame(animId)
      ro.disconnect()
      controls.removeEventListener('start', onControlStart)
      controls.removeEventListener('end', onControlEnd)
      controls.removeEventListener('change', onControlChange)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      controls.dispose()
      pmrem.dispose()
      envTex.dispose()
      disposeTextureSet(tex)
      disposeMaterials(mats)
      renderer.dispose()
    }
  }, [])

  // Build 3D scene geometry ONLY when physical machine layout or active layer changes
  useEffect(() => {
    const worldGroup = worldGroupRef.current
    const mats = sharedMatsRef.current
    if (!worldGroup || !mats) return

    while (worldGroup.children.length > 0) {
      worldGroup.remove(worldGroup.children[0])
    }

    const newRotors: RotorSpec[] = []
    const newPickTargets: { mesh: THREE.Object3D; machineId: number }[] = []
    const runtimeMap = new Map<number, MachineRuntimeHandle>()

    let newForklift: ForkliftShuttleHandle | undefined
    const newRobots: RobotPalletizerHandle[] = []
    for (const m of machines) {
      const worldPos = layoutToWorld(m.layout_x, m.layout_y)
      const { group, rotors, hitbox, faultBeacon, faultFrame, forkliftHandle, robotHandle } = buildMachineAssembly(m, false, mats)
      group.position.copy(worldPos)
      worldGroup.add(group)
      if (forkliftHandle) newForklift = forkliftHandle
      if (robotHandle) newRobots.push(robotHandle)

      const rotorHandles = rotors.map((r) => {
        const spec: RotorSpec = { obj: r.obj, axis: r.axis, speed: r.speed, oscillate: r.oscillate }
        newRotors.push(spec)
        return { spec, baseSpeed: r.speed, baseOscillate: r.oscillate }
      })

      runtimeMap.set(m.id, {
        rotors: rotorHandles,
        faultBeacon,
        faultFrame,
        worldPos,
      })

      newPickTargets.push({ mesh: hitbox, machineId: m.id })
    }

    // Set up full-aisle forklift shuttle + visible delivered pallet stack at DP-115
    const whM = machineMap.get('WH-113')
    const dpM = machineMap.get('DP-115')
    if (newForklift && whM && dpM) {
      const pWh = layoutToWorld(whM.layout_x, whM.layout_y)
      const pDp = layoutToWorld(dpM.layout_x, dpM.layout_y)
      const stackMeshes: THREE.Object3D[] = []
      const stackGroup = new THREE.Group()
      stackGroup.position.set(pDp.x + 1.15, 0.04, pWh.z + 0.9)
      for (let layer = 0; layer < 3; layer++) {
        for (let sx = 0; sx < 2; sx++) {
          for (let sz = 0; sz < 2; sz++) {
            const box = createSixPackCaseMesh(mats, 0.65)
            box.position.set(sx * 0.34, layer * 0.24, sz * 0.28)
            box.visible = layer === 0
            stackGroup.add(box)
            stackMeshes.push(box)
          }
        }
      }
      worldGroup.add(stackGroup)
      forkliftShuttleRef.current = {
        handle: newForklift,
        pickX: pWh.x,
        dropX: pDp.x - 0.55,
        aisleZ: pWh.z + 2.05,
        phase: 0.22,
        active: true,
        unloadedThisCycle: false,
        deliveredStackMeshes: stackMeshes,
        deliveredCount: 4,
      }
    } else {
      forkliftShuttleRef.current = null
    }

    const movers = buildPlantConnections(worldGroup, machineMap, layoutToWorld, mats, connLayer, newRotors)

    rotorsRef.current = newRotors
    flowMoversRef.current = movers
    robotHandlesRef.current = newRobots
    pickTargetsRef.current = newPickTargets
    machineRuntimeRef.current = runtimeMap

    if (rendererRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true
    }
    projectionDirtyRef.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structuralKey])

  // Lightweight runtime state update (on 5s telemetry poll or click selection) — ZERO WebGL rebuild!
  useEffect(() => {
    const runtimeMap = machineRuntimeRef.current
    const codeState = new Map<string, boolean>()

    for (const m of machines) {
      const stateStr = m.twin_state || m.operating_status.toUpperCase()
      const isFault = stateStr === 'FAULT' || stateStr === 'EMERGENCY_STOP' || m.operating_status === 'critical'
      const stopped =
        stateStr === 'OFFLINE' ||
        stateStr === 'MAINTENANCE' ||
        stateStr === 'EMERGENCY_STOP' ||
        stateStr === 'FAULT' ||
        stateStr === 'IDLE' ||
        m.operating_status === 'offline'

      codeState.set(m.asset_code, !stopped)

      const handle = runtimeMap.get(m.id)
      if (!handle) continue
      handle.faultBeacon.visible = isFault
      handle.faultFrame.visible = isFault
      const mult = stopped ? 0 : m.operating_status === 'critical' ? 1.35 : 1.0
      for (const rh of handle.rotors) {
        rh.spec.speed = rh.baseSpeed * mult
        rh.spec.oscillate = stopped ? undefined : rh.baseOscillate
      }
    }

    for (const fm of flowMoversRef.current) {
      if (fm.sourceCode) {
        const active = codeState.get(fm.sourceCode) ?? false
        fm.active = active
        fm.mesh.visible = active
      }
    }

    if (forkliftShuttleRef.current) {
      forkliftShuttleRef.current.active = codeState.get('WH-114') ?? true
    }

    for (const rb of robotHandlesRef.current) {
      const rm = machines.find((x) => x.id === rb.machineId)
      if (rm) {
        rb.active = codeState.get(rm.asset_code) ?? true
      }
    }

    if (selectionFrameRef.current) {
      if (selectedMachine) {
        const wp = layoutToWorld(selectedMachine.layout_x, selectedMachine.layout_y)
        selectionFrameRef.current.position.set(wp.x, 0.05, wp.z)
        selectionFrameRef.current.visible = true
      } else {
        selectionFrameRef.current.visible = false
      }
    }
  }, [machines, selectedMachine])

  // Update projected anchor coordinates whenever visible badge sets or pin labels change
  useEffect(() => {
    machineAnchorsRef.current = badgeItems.map((m) => ({
      id: m.id,
      pos: layoutToWorld(m.layout_x, m.layout_y).add(new THREE.Vector3(0, 1.85, 0)),
    }))
    areaAnchorsRef.current = areas.map((a) => ({
      id: a.id,
      pos: layoutToWorld(a.label_x, a.label_y).add(new THREE.Vector3(0, 0.12, -0.4)),
    }))
    if (selectedMachine) {
      const worldPos = layoutToWorld(selectedMachine.layout_x, selectedMachine.layout_y)
      sensorAnchorsRef.current = getMachineSensorPorts(selectedMachine, worldPos).map((sp) => ({
        id: sp.sensor.id,
        worldPos: sp.worldPos,
      }))
    } else {
      sensorAnchorsRef.current = []
    }
    projectionDirtyRef.current = true
  }, [machines, badgeItems, areas, selectedMachine, showSensorValues, pinsExpanded])

  // Honor external focus requests (e.g. clicking "Focus in 3D" on Top Critical Component warning banner)
  useEffect(() => {
    if (!focusRequest) return
    const targetM = machines.find((m) => m.id === focusRequest.machineId)
    if (!targetM) return
    const tgt = layoutToWorld(targetM.layout_x, targetM.layout_y).add(new THREE.Vector3(0, 0.8, 0))
    focusPreset(tgt, new THREE.Vector3(-1.5, 4.8, 7.2))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.nonce])

  const handleZoneSelect = (areaName: string) => {
    setSelectedZone(areaName)
    if (!areaName) {
      focusPreset(OVERVIEW_TARGET, OVERVIEW_OFFSET)
      return
    }
    const found = areas.find((a) => a.name.startsWith(areaName))
    if (found) {
      const tgt = layoutToWorld(found.label_x, found.label_y + 7).add(new THREE.Vector3(0, 0.8, 0))
      focusPreset(tgt, new THREE.Vector3(-1.5, 9.5, 13.5))
    }
  }

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-[#F1F5F9]">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing touch-none" />

      {/* Controlled Camera Views, Zone Navigator & Layer Controls */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 z-40 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded border border-[#CBD5E1] bg-white/95 px-2 py-1 text-[11px] shadow-xl">
          <span className="inline-flex items-center gap-1 text-[#475569] pr-1 border-r border-[#CBD5E1]">
            <Eye className="w-3 h-3 text-[#0284C7]" /> 3D View
          </span>
          {[
            { label: 'Overview', target: OVERVIEW_TARGET, offset: OVERVIEW_OFFSET },
            { label: 'Water', target: new THREE.Vector3(-2.0, 0.9, -9.8), offset: new THREE.Vector3(-2.0, 14.5, 19.5) },
            { label: 'Bottling', target: new THREE.Vector3(0.0, 0.9, 0.0), offset: new THREE.Vector3(-1.5, 14.0, 20.0) },
            { label: 'Line 02', target: new THREE.Vector3(10.5, 0.9, 0.2), offset: new THREE.Vector3(-1.5, 12.0, 16.5) },
            { label: 'Top', target: new THREE.Vector3(-1.0, 0.5, -0.5), offset: new THREE.Vector3(0, 42.0, 2.5) },
            { label: 'Front', target: new THREE.Vector3(-1.0, 1.2, -0.5), offset: new THREE.Vector3(0, 7.5, 36.0) },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => focusPreset(p.target, p.offset)}
              className="rounded px-1.5 py-0.5 text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              {p.label}
            </button>
          ))}
          {selectedMachine && (
            <button
              type="button"
              onClick={() => {
                const tgt = layoutToWorld(selectedMachine.layout_x, selectedMachine.layout_y).add(
                  new THREE.Vector3(0, 0.8, 0)
                )
                focusPreset(tgt, new THREE.Vector3(-1.5, 4.8, 7.2))
              }}
              className="inline-flex items-center gap-1 rounded bg-[#EA580C]/20 border border-[#EA580C]/50 px-2 py-0.5 font-semibold text-[#EA580C]"
            >
              <Focus className="w-3 h-3" /> Focus {selectedMachine.asset_code}
            </button>
          )}
          <button
            type="button"
            onClick={() => handleZoneSelect('')}
            title="Reset camera angle"
            className="rounded p-1 text-[#475569] hover:text-[#0F172A]"
          >
            <RotateCcw className="w-3 h-3" />
          </button>

          <select
            aria-label="Select 3D Production Zone"
            value={selectedZone}
            onChange={(e) => handleZoneSelect(e.target.value)}
            className="ml-1 max-w-[125px] truncate rounded border border-[#CBD5E1] bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] text-[#0F172A] focus:outline-none"
          >
            <option value="">All 15 Zones</option>
            {areas.map((a) => (
              <option key={a.id} value={a.name.split(':')[0]}>
                {a.name}
              </option>
            ))}
          </select>

          <span className="h-3.5 w-px bg-[#CBD5E1] mx-0.5" />
          <span className="inline-flex items-center gap-1 text-[#475569]">
            <Layers className="w-3 h-3 text-[#059669]" />
          </span>
          {(['all', 'fluid', 'mech', 'air', 'power'] as ConnectionLayer[]).map((layer) => (
            <button
              key={layer}
              type="button"
              onClick={() => setConnLayer(layer)}
              className={`rounded px-1.5 py-0.5 capitalize text-[10px] font-semibold ${
                connLayer === layer ? 'bg-[#0284C7] text-white' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {layer}
            </button>
          ))}

          <span className="h-3.5 w-px bg-[#CBD5E1] mx-0.5" />
          <button
            type="button"
            onClick={() => setShowSensorValues((v) => !v)}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
              showSensorValues ? 'bg-[#0284C7] text-white' : 'text-[#475569] hover:text-[#0F172A]'
            }`}
            title="Toggle live numeric probe labels in Overview"
          >
            <Radio className="w-2.5 h-2.5" /> Pins
          </button>

          <span className="hidden 2xl:inline text-[10px] text-[#64748B] pl-1 border-l border-[#CBD5E1]">
            Drag: Orbit · Right-Drag: Pan · Scroll: Zoom
          </span>
        </div>
      </div>

      {/* Zero-React-Rerender Direct-Transform Projected Badge Layer */}
      <div
        ref={overlayLayerRef}
        onWheel={(e) => {
          const canvas = rendererRef.current?.domElement
          if (canvas && e.target !== canvas) {
            canvas.dispatchEvent(
              new WheelEvent('wheel', {
                deltaY: e.deltaY,
                deltaX: e.deltaX,
                deltaMode: e.deltaMode,
                clientX: e.clientX,
                clientY: e.clientY,
                bubbles: true,
                cancelable: true,
              })
            )
          }
        }}
        className="absolute inset-0 pointer-events-none"
      >
        {areas.map((a) => (
          <div
            key={a.id}
            ref={(el) => {
              if (el) areaElsRef.current.set(a.id, el)
              else areaElsRef.current.delete(a.id)
            }}
            className="absolute left-0 top-0 pointer-events-none z-10 rounded border border-[#CBD5E1] bg-white/92 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#0284C7] whitespace-nowrap"
          >
            {a.name.split(':')[0]}
          </div>
        ))}

        {badgeItems.map((m) => {
          const isSel = m.id === selectedMachineId
          return (
            <button
              key={m.id}
              ref={(el) => {
                if (el) badgeElsRef.current.set(m.id, el)
                else badgeElsRef.current.delete(m.id)
              }}
              type="button"
              onClick={() => onSelectMachine(m.id)}
              className={`pointer-events-auto absolute left-0 top-0 inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold shadow-lg whitespace-nowrap ${
                isSel
                  ? 'border-[#EA580C] bg-[#F8FAFC] text-[#0F172A] ring-2 ring-[#EA580C]/40 z-35'
                  : 'border-[#CBD5E1] bg-white/95 text-[#0F172A] hover:border-[#0284C7] z-30'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${STATUS_CSS[m.operating_status] || 'bg-[#059669]'}`} />
              <span>{m.asset_code}</span>
            </button>
          )
        })}

        {sensorItems.map((s) => (
          <button
            key={s.id}
            ref={(el) => {
              if (el) sensorElsRef.current.set(s.id, el)
              else sensorElsRef.current.delete(s.id)
            }}
            type="button"
            onClick={() => onSelectSensor?.(s.id)}
            title={`${s.name} (${s.mount_location.replace(/_/g, ' ')}): ${s.last_value ?? '--'} ${s.unit}`}
            className={
              pinsExpanded
                ? 'pointer-events-auto absolute left-0 top-0 z-30 rounded border border-[#0284C7]/75 bg-white/95 px-1.5 py-0.5 text-[9px] font-semibold text-[#0284C7] shadow hover:border-[#EA580C] hover:text-[#0F172A] whitespace-nowrap tabular-nums'
                : 'pointer-events-auto absolute left-0 top-0 z-20 h-2.5 w-2.5 rounded-full border border-white bg-[#0284C7] shadow hover:bg-[#EA580C]'
            }
          >
            {pinsExpanded ? `${s.sensor_code.split('-').pop()}: ${s.last_value ?? '--'} ${s.unit}` : null}
          </button>
        ))}
      </div>
    </div>
  )
}
