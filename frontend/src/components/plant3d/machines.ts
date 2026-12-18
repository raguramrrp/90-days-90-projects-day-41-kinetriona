import * as THREE from 'three'
import type { SharedPBRMaterials } from './textures'

export interface Plant3DSensor {
  id: number
  sensor_code: string
  name: string
  sensor_type: string
  unit: string
  mount_location: string
  last_value: number | null
  status: string
  warning_threshold: number | null
  critical_threshold: number | null
}

export interface Plant3DMachine {
  id: number
  asset_code: string
  name: string
  machine_type: string
  archetype_3d?: string
  twin_state?: string
  operating_status: string
  criticality: string
  layout_x: number | null
  layout_y: number | null
  flow_stage: number
  flow_order: number
  upstream_asset_code: string | null
  rated_power_kw: number
  live_power_kw: number
  health_index: number | null
  mounted_sensors: Plant3DSensor[]
}

export interface RotorSpec {
  obj: THREE.Object3D
  axis: 'x' | 'y' | 'z'
  speed: number
  oscillate?: { amp: number; freq: number; phase: number; baseY?: number }
}

export function createAlignedSpinGroup(
  parent: THREE.Object3D,
  pos: THREE.Vector3,
  spinAxis: 'x' | 'y' | 'z'
): THREE.Group {
  const mount = new THREE.Group()
  mount.position.copy(pos)
  if (spinAxis === 'x') mount.rotation.z = -Math.PI / 2
  else if (spinAxis === 'z') mount.rotation.x = Math.PI / 2
  const spin = new THREE.Group()
  mount.add(spin)
  parent.add(mount)
  return spin
}

export function addBoltedFlange(
  parent: THREE.Group,
  pos: THREE.Vector3,
  axis: 'x' | 'y' | 'z',
  r: number,
  mats: SharedPBRMaterials
): void {
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.45, r * 1.45, 0.055, 16), mats.stainless)
  flange.position.copy(pos)
  if (axis === 'x') flange.rotation.z = Math.PI / 2
  if (axis === 'z') flange.rotation.x = Math.PI / 2
  parent.add(flange)
}

export function addFlangedValve(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: SharedPBRMaterials
): void {
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 12), mats.castIron)
  body.position.set(x, y, z)
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), mats.stainless)
  stem.position.set(x, y + 0.18, z)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 6, 16), mats.valveRed)
  rim.rotation.x = Math.PI / 2
  rim.position.set(x, y + 0.28, z)
  parent.add(body, stem, rim)
}

export function addPressureGauge(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: SharedPBRMaterials
): void {
  const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 16), mats.stainless)
  casing.rotation.x = Math.PI / 2
  casing.position.set(x, y, z)
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.072, 16), mats.gaugeFace)
  dial.position.set(x, y, z + 0.025)
  parent.add(casing, dial)
}

const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1)
const SHADOW_PLANE_GEO = new THREE.PlaneGeometry(3.1, 2.2)
const PAD_GEO = new THREE.BoxGeometry(2.4, 0.14, 1.65)
const SKID_GEO = new THREE.BoxGeometry(2.18, 0.09, 1.38)
const HITBOX_GEO = new THREE.BoxGeometry(2.2, 2.2, 1.6)
const HITBOX_MAT = new THREE.MeshBasicMaterial({ visible: false })
const FAULT_BEACON_GEO = new THREE.SphereGeometry(0.14, 10, 10)
const FAULT_BEACON_MAT = new THREE.MeshBasicMaterial({ color: 0xef4444 })
const BOTTLE_SHELL_GEO = new THREE.CylinderGeometry(0.056, 0.056, 0.2, 8)
const BOTTLE_WATER_GEO = new THREE.CylinderGeometry(0.048, 0.048, 0.175, 8)
const BOTTLE_PREFORM_GEO = new THREE.CylinderGeometry(0.024, 0.02, 0.115, 8)
const BOTTLE_NECK_RING_GEO = new THREE.CylinderGeometry(0.028, 0.028, 0.012, 8)
const BOTTLE_SHOULDER_GEO = new THREE.CylinderGeometry(0.022, 0.056, 0.055, 8)
const BOTTLE_CAP_GEO = new THREE.CylinderGeometry(0.024, 0.024, 0.032, 8)
const BOTTLE_LABEL_GEO = new THREE.CylinderGeometry(0.058, 0.058, 0.078, 8)
const BOTTLE_CODE_BAND_GEO = new THREE.CylinderGeometry(0.059, 0.059, 0.016, 8)
const BOTTLE_RINSE_MIST_GEO = new THREE.CylinderGeometry(0.046, 0.046, 0.03, 8)
const PACK_TRAY_GEO = new THREE.BoxGeometry(0.42, 0.05, 0.3)
const PACK_WRAP_GEO = new THREE.BoxGeometry(0.41, 0.29, 0.29)

export type BottleStage = 'preform' | 'empty' | 'rinsed' | 'filled' | 'capped' | 'labeled' | 'coded'

export function createWaterBottleMesh(
  mats: SharedPBRMaterials,
  opts: { stage?: BottleStage; labeled?: boolean; capped?: boolean; filled?: boolean; scale?: number }
): THREE.Group {
  const s = opts.scale ?? 1.0
  const stage: BottleStage =
    opts.stage ??
    (opts.labeled ? 'labeled' : opts.capped === false ? 'filled' : opts.filled === false ? 'empty' : 'capped')

  const b = new THREE.Group()

  if (stage === 'preform') {
    const preform = new THREE.Mesh(BOTTLE_PREFORM_GEO, mats.petPlastic)
    preform.position.y = 0.06
    const ring = new THREE.Mesh(BOTTLE_NECK_RING_GEO, mats.stainless)
    ring.position.y = 0.115
    b.add(preform, ring)
    b.scale.setScalar(s)
    return b
  }

  const shell = new THREE.Mesh(BOTTLE_SHELL_GEO, mats.petPlastic)
  shell.position.y = 0.1
  const shoulder = new THREE.Mesh(BOTTLE_SHOULDER_GEO, mats.petPlastic)
  shoulder.position.y = 0.225
  const neckRing = new THREE.Mesh(BOTTLE_NECK_RING_GEO, mats.petPlastic)
  neckRing.position.y = 0.252
  b.add(shell, shoulder, neckRing)

  if (stage === 'rinsed') {
    const mist = new THREE.Mesh(BOTTLE_RINSE_MIST_GEO, mats.waterFill)
    mist.position.y = 0.022
    b.add(mist)
  }

  if (stage === 'filled' || stage === 'capped' || stage === 'labeled' || stage === 'coded') {
    const water = new THREE.Mesh(BOTTLE_WATER_GEO, mats.waterFill)
    water.position.y = 0.095
    b.add(water)
  }

  if (stage === 'capped' || stage === 'labeled' || stage === 'coded') {
    const cap = new THREE.Mesh(BOTTLE_CAP_GEO, mats.bottleCap)
    cap.position.y = 0.268
    b.add(cap)
  }

  if (stage === 'labeled' || stage === 'coded') {
    const label = new THREE.Mesh(BOTTLE_LABEL_GEO, mats.bottleLabel)
    label.position.y = 0.112
    b.add(label)
  }

  if (stage === 'coded') {
    const codeBand = new THREE.Mesh(BOTTLE_CODE_BAND_GEO, mats.stainless)
    codeBand.position.y = 0.165
    b.add(codeBand)
  }

  b.scale.setScalar(s)
  return b
}

export function createContinuousBottleUnit(mats: SharedPBRMaterials, scale = 0.86): {
  root: THREE.Group
  stages: Record<'preform' | 'empty' | 'rinsed' | 'filled' | 'capped' | 'labeled' | 'coded' | 'sixpack', THREE.Group>
} {
  const root = new THREE.Group()
  const stages = {
    preform: createWaterBottleMesh(mats, { stage: 'preform', scale: scale * 1.15 }),
    empty: createWaterBottleMesh(mats, { stage: 'empty', scale }),
    rinsed: createWaterBottleMesh(mats, { stage: 'rinsed', scale }),
    filled: createWaterBottleMesh(mats, { stage: 'filled', scale }),
    capped: createWaterBottleMesh(mats, { stage: 'capped', scale }),
    labeled: createWaterBottleMesh(mats, { stage: 'labeled', scale }),
    coded: createWaterBottleMesh(mats, { stage: 'coded', scale }),
    sixpack: createSixPackCaseMesh(mats, 0.65),
  }
  Object.entries(stages).forEach(([k, g]) => {
    g.visible = k === 'empty'
    root.add(g)
  })
  return { root, stages }
}

export function createSixPackCaseMesh(mats: SharedPBRMaterials, scale = 1.0): THREE.Group {
  const pack = new THREE.Group()
  const tray = new THREE.Mesh(PACK_TRAY_GEO, mats.cartonTray)
  tray.position.y = 0.025
  pack.add(tray)

  for (const bx of [-0.125, 0, 0.125]) {
    for (const bz of [-0.072, 0.072]) {
      const bottle = createWaterBottleMesh(mats, { labeled: true, scale: 0.94 })
      bottle.position.set(bx, 0.04, bz)
      pack.add(bottle)
    }
  }

  const wrap = new THREE.Mesh(PACK_WRAP_GEO, mats.shrinkFilm)
  wrap.position.y = 0.18
  pack.add(wrap)

  pack.scale.setScalar(scale)
  return pack
}

function addSpinningCouplingHub(
  parent: THREE.Object3D,
  pos: THREE.Vector3,
  radius: number,
  length: number,
  mats: SharedPBRMaterials,
  rotors: RotorSpec[],
  speed: number
): void {
  const spin = createAlignedSpinGroup(parent, pos, 'x')
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 14), mats.stainless)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.5, radius * 1.5, 0.08, 14), mats.castIron)
  spin.add(shaft, collar)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.03), mats.safetyYellow)
    lug.position.set(Math.cos(a) * radius * 1.25, 0, Math.sin(a) * radius * 1.25)
    spin.add(lug)
  }
  rotors.push({ obj: spin, axis: 'y', speed })
}

export function addSpinningRoller(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  radius: number,
  length: number,
  mats: SharedPBRMaterials,
  rotors: RotorSpec[],
  speed: number
): void {
  const spin = createAlignedSpinGroup(parent, new THREE.Vector3(x, y, z), 'z')
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), mats.stainless)
  const spline = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.06, length * 0.88, 0.015), mats.castIron)
  spin.add(roller, spline)
  rotors.push({ obj: spin, axis: 'y', speed })
}

function createSpiralVoluteMesh(outerR: number, depth: number, mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape()
  const steps = 28
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const a = t * Math.PI * 2
    const r = outerR * (0.78 + 0.28 * t)
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 1,
  })
  geo.center()
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  return mesh
}

export function getExactSensorPort(mountLocation: string, archetype: string): { pos: THREE.Vector3; dir: THREE.Vector3 } {
  if (archetype === 'centrifugal_pump') {
    switch (mountLocation) {
      case 'drive_end_bearing':
        return { pos: new THREE.Vector3(-0.38, 1.08, 0), dir: new THREE.Vector3(0, 1, 0) }
      case 'bearing_housing':
        return { pos: new THREE.Vector3(-0.24, 0.86, 0.25), dir: new THREE.Vector3(0, 0, 1) }
      case 'discharge_flange':
        return { pos: new THREE.Vector3(0.58, 1.56, -0.14), dir: new THREE.Vector3(0, 0, -1) }
      default:
        return { pos: new THREE.Vector3(-0.8, 0.42, -0.45), dir: new THREE.Vector3(0, 1, 0) }
    }
  }
  if (archetype === 'storage_tank' || archetype === 'pressure_filter' || archetype === 'mixing_tank') {
    return { pos: new THREE.Vector3(0.68, 1.55, 0), dir: new THREE.Vector3(1, 0, 0) }
  }
  if (archetype === 'ro_skid') {
    return { pos: new THREE.Vector3(0, 1.45, 0.56), dir: new THREE.Vector3(0, 0, 1) }
  }
  return { pos: new THREE.Vector3(0.38, 1.28, 0.42), dir: new THREE.Vector3(0, 1, 0) }
}

const MAJOR_ARCHETYPES = new Set([
  'centrifugal_pump',
  'electric_motor',
  'ro_skid',
  'storage_tank',
  'pressure_filter',
  'blow_molder',
  'rotary_filler',
  'shrink_tunnel',
  'conveyor_line',
  'compressor_skid',
  'cooling_tower',
  'robot_arm',
  'storage_rack',
  'loading_bay',
  'generator',
  'transformer',
  'exhaust_fan',
])

export function getMachineSensorPorts(
  machine: Plant3DMachine,
  worldPos: THREE.Vector3
): { sensor: Plant3DSensor; worldPos: THREE.Vector3 }[] {
  const arch = inferArchetype(machine)
  const scaleFactor = MAJOR_ARCHETYPES.has(arch) ? 0.68 : 0.56
  return (machine.mounted_sensors || []).slice(0, 4).map((s) => {
    const port = getExactSensorPort(s.mount_location, arch)
    return {
      sensor: s,
      worldPos: worldPos.clone().add(port.pos.clone().multiplyScalar(scaleFactor)),
    }
  })
}

export function getMachinePipePort(machine: Plant3DMachine, worldPos: THREE.Vector3): THREE.Vector3 {
  const arch = inferArchetype(machine)
  let local = new THREE.Vector3(0, 1.05, 0)
  let s = 0.56
  if (arch === 'centrifugal_pump') {
    s = 0.68
    local = new THREE.Vector3(0.56, 1.72, 0)
  } else if (arch === 'submersible_pump') {
    s = 0.56
    local = new THREE.Vector3(0.76, 1.38, 0)
  } else if (arch === 'storage_tank') {
    s = 0.68
    local = new THREE.Vector3(0, 2.95, 0)
  } else if (arch === 'mixing_tank') {
    s = 0.56
    local = new THREE.Vector3(0.68, 1.95, 0)
  } else if (arch === 'pressure_filter' || arch === 'cartridge_filter') {
    s = arch === 'pressure_filter' ? 0.68 : 0.56
    local = new THREE.Vector3(0, arch === 'pressure_filter' ? 2.45 : 1.75, 0.48)
  } else if (arch === 'ro_skid') {
    s = 0.68
    local = new THREE.Vector3(1.12, 1.75, 0)
  } else if (arch === 'uv_sterilizer') {
    s = 0.56
    local = new THREE.Vector3(0.78, 1.05, 0)
  } else if (arch === 'ozone_system') {
    s = 0.56
    local = new THREE.Vector3(0, 1.85, 0)
  } else if (arch === 'rotary_filler') {
    s = 0.68
    local = new THREE.Vector3(0, 1.82, 0)
  } else if (arch === 'motorized_valve' || arch === 'manifold_header') {
    s = 0.56
    local = new THREE.Vector3(0, 0.92, 0)
  } else if (arch === 'compressor_skid' || arch === 'blow_molder' || arch === 'exhaust_fan') {
    s = 0.68
    local = new THREE.Vector3(0.52, 1.85, 0)
  } else if (arch === 'heat_exchanger') {
    s = 0.56
    local = new THREE.Vector3(0.88, 1.38, 0.22)
  } else if (arch === 'chemical_dosing') {
    s = 0.56
    local = new THREE.Vector3(0.45, 0.88, 0)
  } else if (arch === 'electric_motor') {
    s = 0.68
    local = new THREE.Vector3(0.84, 0.82, 0)
  } else if (arch === 'cooling_tower') {
    s = 0.68
    local = new THREE.Vector3(0.85, 1.45, 0)
  } else if (arch === 'hvac_unit') {
    s = 0.56
    local = new THREE.Vector3(0.88, 1.25, 0)
  } else if (arch === 'electrical_panel' || arch === 'generator' || arch === 'transformer') {
    s = arch === 'electrical_panel' ? 0.56 : 0.68
    local = new THREE.Vector3(0, arch === 'transformer' ? 2.15 : 1.9, 0)
  } else if (arch === 'instrument_box' || arch === 'hopper_bin') {
    s = 0.56
    local = new THREE.Vector3(0, 1.32, 0)
  } else if (arch === 'shrink_tunnel') {
    s = 0.68
    local = new THREE.Vector3(0, 1.65, 0)
  }
  return worldPos.clone().add(local.multiplyScalar(s))
}

function inferArchetype(machine: Plant3DMachine): string {
  if (machine.archetype_3d) return machine.archetype_3d
  const t = machine.machine_type.toLowerCase()
  const n = machine.name.toLowerCase()
  if (n.includes('ro ') || n.includes('membrane')) return 'ro_skid'
  if (n.includes('uv ')) return 'uv_sterilizer'
  if (n.includes('ozone')) return 'ozone_system'
  if (n.includes('blow')) return 'blow_molder'
  if (n.includes('filler') || n.includes('rinser') || n.includes('filling')) return 'rotary_filler'
  if (n.includes('capper') || n.includes('cap ')) return 'capper_sorter'
  if (n.includes('label') || n.includes('coding') || n.includes('inkjet') || n.includes('laser')) return 'labeler_coder'
  if (n.includes('shrink')) return 'shrink_tunnel'
  if (n.includes('robot') || n.includes('palletiz')) return 'robot_arm'
  if (n.includes('forklift')) return 'forklift'
  if (n.includes('cooling tower')) return 'cooling_tower'
  if (t.includes('pump')) return 'centrifugal_pump'
  if (t.includes('motor')) return 'electric_motor'
  if (t.includes('compressor')) return 'compressor_skid'
  if (t.includes('fan')) return 'exhaust_fan'
  if (t.includes('conveyor')) return 'conveyor_line'
  if (t.includes('tank')) return 'storage_tank'
  if (t.includes('vessel') || t.includes('softener') || t.includes('filter')) return 'pressure_filter'
  if (t.includes('electrical') || t.includes('panel') || t.includes('ups')) return 'electrical_panel'
  return 'instrument_box'
}

export interface ForkliftShuttleHandle {
  root: THREE.Group
  carriage: THREE.Group
  load: THREE.Group
  machineId: number
}

export interface RobotPalletizerHandle {
  waist: THREE.Group
  armPitch: THREE.Group
  gripperLoad: THREE.Group
  pickPack: THREE.Group
  palletStack: THREE.Object3D[]
  machineId: number
  phase: number
  placedCount: number
  droppedThisCycle: boolean
  active: boolean
}

export function buildMachineAssembly(
  machine: Plant3DMachine,
  _isSelected: boolean,
  mats: SharedPBRMaterials
): {
  group: THREE.Group
  rotors: RotorSpec[]
  sensorMeshes: { sensor: Plant3DSensor; worldLocal: THREE.Vector3 }[]
  hitbox: THREE.Mesh
  faultBeacon: THREE.Mesh
  faultFrame: THREE.LineSegments
  forkliftHandle?: ForkliftShuttleHandle
  robotHandle?: RobotPalletizerHandle
} {
  void _isSelected
  let forkliftHandle: ForkliftShuttleHandle | undefined
  let robotHandle: RobotPalletizerHandle | undefined
  const outer = new THREE.Group()
  const group = new THREE.Group()
  const rotors: RotorSpec[] = []
  const sensorMeshes: { sensor: Plant3DSensor; worldLocal: THREE.Vector3 }[] = []

  const arch = inferArchetype(machine)
  const isMajor = [
    'centrifugal_pump',
    'electric_motor',
    'ro_skid',
    'storage_tank',
    'pressure_filter',
    'blow_molder',
    'rotary_filler',
    'shrink_tunnel',
    'conveyor_line',
    'compressor_skid',
    'cooling_tower',
    'robot_arm',
    'storage_rack',
    'loading_bay',
    'generator',
    'transformer',
    'exhaust_fan',
  ].includes(arch)
  const scaleFactor = isMajor ? 0.68 : 0.56
  group.scale.setScalar(scaleFactor)

  const state = machine.twin_state || (machine.operating_status === 'offline' ? 'OFFLINE' : machine.operating_status === 'critical' ? 'FAULT' : machine.operating_status === 'watch' || machine.operating_status === 'degrading' ? 'WARNING' : 'RUNNING')
  const isFault = state === 'FAULT' || state === 'EMERGENCY_STOP'

  // Contact shadow + shared concrete pad & iron skid
  const shadowPlane = new THREE.Mesh(SHADOW_PLANE_GEO, mats.contactShadow)
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = 0.02
  group.add(shadowPlane)

  if (arch !== 'forklift') {
    const pad = new THREE.Mesh(PAD_GEO, mats.concretePad)
    pad.position.y = 0.07
    pad.receiveShadow = true
    group.add(pad)
    const skid = new THREE.Mesh(SKID_GEO, mats.castIron)
    skid.position.y = 0.185
    group.add(skid)
  }

  switch (arch) {
    case 'centrifugal_pump': {
      // Complete coupled electric drive motor + pedestal + ribbed stator + coupling guard + volute + discharge flange
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.64), mats.castIron)
      ped.position.set(-0.46, 0.35, 0)
      const motorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.78, 16), mats.machineryBlue)
      motorBody.rotation.z = Math.PI / 2
      motorBody.position.set(-0.52, 0.82, 0)
      const motorCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.3, 0.22, 16), mats.castIron)
      motorCowl.rotation.z = Math.PI / 2
      motorCowl.position.set(-0.96, 0.82, 0)
      const termBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), mats.darkSteel)
      termBox.position.set(-0.52, 1.18, 0)
      group.add(ped, motorBody, motorCowl, termBox)
      addSpinningCouplingHub(group, new THREE.Vector3(-0.02, 0.82, 0), 0.08, 0.42, mats, rotors, 0.12)
      const volute = createSpiralVoluteMesh(0.48, 0.4, mats.machineryBlue)
      volute.castShadow = false
      volute.position.set(0.44, 0.84, 0)
      group.add(volute)
      const disch = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.88, 14), mats.stainless)
      disch.position.set(0.56, 1.3, 0)
      group.add(disch)
      addBoltedFlange(group, new THREE.Vector3(0.56, 1.72, 0), 'y', 0.15, mats)
      addFlangedValve(group, 0.56, 1.38, 0, mats)
      addPressureGauge(group, 0.56, 1.56, 0.16, mats)
      break
    }

    case 'submersible_pump': {
      const wellPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.12, 18), mats.castIron)
      wellPlate.position.set(0, 0.28, 0)
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.15, 16), mats.stainless)
      column.position.set(0, 0.88, 0)
      const motorHead = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.48, 18), mats.machineryBlue)
      motorHead.position.set(0, 1.65, 0)
      const dischPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 12), mats.stainless)
      dischPipe.rotation.z = Math.PI / 2
      dischPipe.position.set(0.42, 1.38, 0)
      addFlangedValve(group, 0.38, 1.38, 0, mats)
      group.add(wellPlate, column, motorHead, dischPipe)
      break
    }

    case 'electric_motor': {
      const stator = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.25, 24), mats.machineryBlue)
      stator.rotation.z = Math.PI / 2
      stator.position.set(-0.06, 0.82, 0)
      group.add(stator)
      for (let r = 0; r < 12; r++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.02, 1.08), mats.machineryBlueAccent)
        fin.rotation.x = (r / 12) * Math.PI
        fin.position.set(-0.06, 0.82, 0)
        group.add(fin)
      }
      const fanCowl = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.48, 0.36, 20), mats.castIron)
      fanCowl.rotation.z = Math.PI / 2
      fanCowl.position.set(-0.82, 0.82, 0)
      group.add(fanCowl)
      const fan = createAlignedSpinGroup(group, new THREE.Vector3(-1.01, 0.82, 0), 'x')
      for (let b = 0; b < 6; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 0.07), mats.safetyYellow)
        blade.rotation.y = (b / 6) * Math.PI
        fan.add(blade)
      }
      rotors.push({ obj: fan, axis: 'y', speed: 0.14 })
      addSpinningCouplingHub(group, new THREE.Vector3(0.84, 0.82, 0), 0.1, 0.6, mats, rotors, 0.12)
      break
    }

    case 'storage_tank': {
      const lvlSensor = machine.mounted_sensors?.find((s) => s.sensor_type === 'tank_level')
      const lvlFrac = lvlSensor?.last_value != null ? THREE.MathUtils.clamp(lvlSensor.last_value / 100, 0.1, 0.95) : 0.74
      const lathePts = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.5, 0.08),
        new THREE.Vector2(0.72, 0.26),
        new THREE.Vector2(0.72, 2.2),
        new THREE.Vector2(0.5, 2.45),
        new THREE.Vector2(0.18, 2.58),
      ]
      const shell = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 24), mats.stainless)
      shell.position.y = 0.48
      group.add(shell)
      // Visible water-level sight column on front face reflecting real tank level
      const sightHousing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.75, 0.1), mats.castIron)
      sightHousing.position.set(0, 1.68, 0.73)
      const waterBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.65 * lvlFrac, 0.12), mats.waterFill)
      waterBar.position.set(0, 0.86 + (1.65 * lvlFrac) / 2, 0.74)
      group.add(sightHousing, waterBar)
      for (let l = 0; l < 4; l++) {
        const a = (l / 4) * Math.PI * 2 + Math.PI / 4
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.52, 8), mats.castIron)
        leg.position.set(Math.cos(a) * 0.54, 0.46, Math.sin(a) * 0.54)
        group.add(leg)
      }
      addFlangedValve(group, 0, 3.12, 0, mats)
      break
    }

    case 'mixing_tank': {
      const vat = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.68, 1.85, 22), mats.stainless)
      vat.position.set(0, 1.18, 0)
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.24), mats.castIron)
      bridge.position.set(0, 2.16, 0)
      const gearMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.42, 14), mats.machineryBlue)
      gearMotor.position.set(0, 2.42, 0)
      group.add(vat, bridge, gearMotor)
      const agitator = createAlignedSpinGroup(group, new THREE.Vector3(0, 1.55, 0), 'y')
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 10), mats.stainless)
      const bladeA = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.14), mats.safetyYellow)
      bladeA.position.y = -0.35
      agitator.add(shaft, bladeA)
      rotors.push({ obj: agitator, axis: 'y', speed: 0.08 })
      break
    }

    case 'pressure_filter':
    case 'cartridge_filter': {
      const isCartridge = arch === 'cartridge_filter'
      const h = isCartridge ? 1.55 : 2.35
      const rad = isCartridge ? 0.42 : 0.62
      const vessel = new THREE.Mesh(
        new THREE.CylinderGeometry(rad, rad, h, 20),
        isCartridge ? mats.stainless : mats.machineryBlueAccent
      )
      vessel.position.set(0, 0.45 + h / 2, 0)
      const dome = new THREE.Mesh(new THREE.SphereGeometry(rad, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.stainless)
      dome.position.set(0, 0.45 + h, 0)
      group.add(vessel, dome)
      // Face piping + butterfly backwash manifold
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, h * 0.78, 10), mats.pipeSteel)
      pipe.position.set(0, 0.45 + h / 2, rad + 0.14)
      addFlangedValve(group, 0, 0.45 + h * 0.75, rad + 0.14, mats)
      addPressureGauge(group, 0.25, 0.45 + h * 0.55, rad + 0.08, mats)
      group.add(pipe)
      break
    }

    case 'chemical_dosing': {
      const bund = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.18, 1.25), mats.safetyYellow)
      bund.position.set(0, 0.3, 0)
      const chemTank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.28, 18), mats.petPlastic)
      chemTank.position.set(-0.4, 1.0, 0)
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.92, 16), mats.waterFill)
      liquid.position.set(-0.4, 0.84, 0)
      const dosingPump = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.48), mats.machineryBlue)
      dosingPump.position.set(0.45, 0.62, 0)
      const hmi = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.2), mats.hmi)
      hmi.position.set(0.45, 0.65, 0.25)
      group.add(bund, chemTank, liquid, dosingPump, hmi)
      break
    }

    case 'ro_skid': {
      // Industrial 2x2 Skid-Mounted FRP RO Membrane Pressure Vessel Bank + SS Feed/Permeate Manifolds
      for (const rx of [-0.95, 0.95]) {
        const framePost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.78, 0.09), mats.castIron)
        framePost.position.set(rx, 1.12, -0.42)
        const frameFront = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.78, 0.09), mats.castIron)
        frameFront.position.set(rx, 1.12, 0.42)
        group.add(framePost, frameFront)
      }
      for (const vy of [0.85, 1.52]) {
        for (const vz of [-0.26, 0.26]) {
          const vessel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.05, 18), mats.stainless)
          vessel.rotation.z = Math.PI / 2
          vessel.position.set(0, vy, vz)
          const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.12, 16), mats.castIron)
          capL.rotation.z = Math.PI / 2
          capL.position.set(-1.02, vy, vz)
          const capR = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.12, 16), mats.castIron)
          capR.rotation.z = Math.PI / 2
          capR.position.set(1.02, vy, vz)
          group.add(vessel, capL, capR)
        }
      }
      const permHeader = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.35, 12), mats.pipeSteel)
      permHeader.position.set(1.12, 1.25, 0)
      addPressureGauge(group, -0.5, 1.85, 0.44, mats)
      addPressureGauge(group, 0.5, 1.85, 0.44, mats)
      group.add(permHeader)
      break
    }

    case 'uv_sterilizer': {
      const standL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.7), mats.castIron)
      standL.position.set(-0.62, 0.58, 0)
      const standR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.7), mats.castIron)
      standR.position.set(0.62, 0.58, 0)
      const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.68, 22), mats.stainless)
      chamber.rotation.z = Math.PI / 2
      chamber.position.set(0, 1.05, 0)
      const quartzCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 16), mats.uvGlow)
      quartzCap.rotation.z = Math.PI / 2
      quartzCap.position.set(0.88, 1.05, 0)
      const ballast = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.35), mats.darkSteel)
      ballast.position.set(0, 1.65, -0.35)
      const hmi = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.22), mats.hmi)
      hmi.position.set(0, 1.65, -0.16)
      group.add(standL, standR, chamber, quartzCap, ballast, hmi)
      break
    }

    case 'ozone_system': {
      const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.85, 0.98), mats.stainless)
      cabinet.position.set(0, 1.15, 0)
      const louver = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.92, 1.02), mats.louver)
      louver.position.set(0, 0.85, 0)
      const plasmaCell = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.32, 0.08), mats.uvGlow)
      plasmaCell.position.set(-0.25, 1.62, 0.48)
      const hmi = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.26), mats.hmi)
      hmi.position.set(0.38, 1.62, 0.5)
      group.add(cabinet, louver, plasmaCell, hmi)
      break
    }

    case 'blow_molder': {
      // PET Stretch Blow Molding Station: Glowing IR Preform Heating Tunnel + Toggle Mold Clamp + Bottle Wheel
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.48, 1.3), mats.stainless)
      frame.position.set(0, 0.98, 0)
      const glassTop = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 1.24), mats.glassGuard)
      glassTop.position.set(0, 1.98, 0)
      const ovenChamber = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.52, 0.72), mats.darkSteel)
      ovenChamber.position.set(-0.48, 1.15, 0)
      const irHeater = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 0.75), mats.heaterGlow)
      irHeater.position.set(-0.48, 1.15, 0)
      const moldBlock = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.82), mats.machineryBlue)
      moldBlock.position.set(0.55, 1.18, 0)
      group.add(frame, glassTop, ovenChamber, irHeater, moldBlock)

      const bottleWheel = createAlignedSpinGroup(group, new THREE.Vector3(0.55, 1.05, 0), 'y')
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        const bt = createWaterBottleMesh(mats, { stage: i < 2 ? 'preform' : 'empty', scale: 0.96 })
        bt.position.set(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34)
        bottleWheel.add(bt)
      }
      rotors.push({ obj: bottleWheel, axis: 'y', speed: 0.05 })
      break
    }

    case 'rotary_filler': {
      // Distinct Rinser (RN-74/RN-75: spray jets + hollow/rinsed bottles) vs Multi-Head Rotary Filler (G-401/FL-78: pressurized bowl + fill tubes + uncapped filling bottles)
      const isRinser = machine.asset_code.startsWith('RN-')
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 1.35), mats.stainless)
      base.position.set(0, 0.52, 0)
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.84, 0.08, 22), mats.stainless)
      table.position.set(0, 0.82, 0)
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(isRinser ? 0.48 : 0.56, isRinser ? 0.44 : 0.56, isRinser ? 0.12 : 0.24, 22),
        isRinser ? mats.pipeAir : mats.stainless
      )
      bowl.position.set(0, 1.72, 0)
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.94, 1.44, 1.5), mats.glassGuard)
      glass.position.set(0, 1.56, 0)
      // Sanitary top product manifold + sight level tube on fillers
      const topFeed = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.52, 10), mats.stainless)
      topFeed.position.set(0, 2.02, 0)
      group.add(base, table, bowl, glass, topFeed)

      if (!isRinser) {
        const sight = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.46, 8), mats.waterFill)
        sight.position.set(0.62, 1.72, 0)
        group.add(sight)
      }

      const carousel = createAlignedSpinGroup(group, new THREE.Vector3(0, 0.86, 0), 'y')
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.82, 14), mats.stainless)
      col.position.y = 0.41
      carousel.add(col)
      for (let h = 0; h < 10; h++) {
        const a = (h / 10) * Math.PI * 2
        const nx = Math.cos(a) * 0.49
        const nz = Math.sin(a) * 0.49
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.28, 7), mats.stainless)
        nozzle.position.set(nx, 0.56, nz)
        const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.16, 6), mats.waterFill)
        jet.position.set(nx, 0.36, nz)
        const bt = createWaterBottleMesh(mats, {
          stage: isRinser ? 'rinsed' : h < 5 ? 'rinsed' : 'filled',
          scale: 1.04,
        })
        bt.position.set(nx, 0.02, nz)
        carousel.add(nozzle, jet, bt)
      }
      rotors.push({ obj: carousel, axis: 'y', speed: 0.045 })
      break
    }

    case 'capper_sorter': {
      // Detailed Capping Station: SS plinth, rotary turret, 6 vertical capping spindles, inclined cap chute & blue cap bowl hopper
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.72, 1.15), mats.stainless)
      ped.position.set(0, 0.6, 0)
      const guard = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.12, 1.24), mats.glassGuard)
      guard.position.set(0, 1.48, 0)
      const capHopper = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.14, 0.32, 14), mats.bottleCap)
      capHopper.position.set(-0.56, 1.88, -0.32)
      const chute = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.09), mats.stainless)
      chute.position.set(-0.28, 1.56, -0.18)
      chute.rotation.z = -0.52
      group.add(ped, guard, capHopper, chute)

      const turret = createAlignedSpinGroup(group, new THREE.Vector3(0, 0.96, 0), 'y')
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 18), mats.machineryBlue)
      const topCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16), mats.bottleCap)
      topCrown.position.y = 0.68
      turret.add(plate, topCrown)
      for (let s = 0; s < 6; s++) {
        const a = (s / 6) * Math.PI * 2
        const sx = Math.cos(a) * 0.34
        const sz = Math.sin(a) * 0.34
        const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.56, 7), mats.stainless)
        spindle.position.set(sx, 0.42, sz)
        const bt = createWaterBottleMesh(mats, { stage: s < 3 ? 'filled' : 'capped', scale: 0.92 })
        bt.position.set(sx, 0.04, sz)
        turret.add(spindle, bt)
      }
      rotors.push({ obj: turret, axis: 'y', speed: 0.07 })
      break
    }

    case 'labeler_coder': {
      // Detailed Sleeve Labeler & Coding Head: dual vertical film unwind/rewind reels, tension film web, rotary bottle turret & overhead print arch
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.72, 1.18), mats.stainless)
      ped.position.set(0, 0.6, 0)
      const archL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.98, 0.1), mats.darkSteel)
      archL.position.set(-0.55, 1.44, -0.2)
      const archR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.98, 0.1), mats.darkSteel)
      archR.position.set(0.55, 1.44, -0.2)
      const printBar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.18, 0.24), mats.darkSteel)
      printBar.position.set(0, 1.88, -0.2)
      const hmi = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.22), mats.hmi)
      hmi.position.set(0, 1.88, -0.07)
      // Twin sleeve label film reels
      for (const rx of [-0.46, 0.46]) {
        const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 16), mats.bottleLabel)
        reel.position.set(rx, 1.24, -0.44)
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 10), mats.safetyYellow)
        core.position.set(rx, 1.24, -0.44)
        group.add(reel, core)
      }
      const filmWeb = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.02), mats.bottleLabel)
      filmWeb.position.set(0, 1.24, -0.26)
      group.add(ped, archL, archR, printBar, hmi, filmWeb)

      const turret = createAlignedSpinGroup(group, new THREE.Vector3(0, 0.96, 0.08), 'y')
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 16), mats.stainless)
      turret.add(drum)
      for (let b = 0; b < 6; b++) {
        const a = (b / 6) * Math.PI * 2
        const bt = createWaterBottleMesh(mats, {
          stage: b < 3 ? 'capped' : machine.asset_code === 'LB-92' ? 'coded' : 'labeled',
          scale: 0.94,
        })
        bt.position.set(Math.cos(a) * 0.28, 0.04, Math.sin(a) * 0.28)
        turret.add(bt)
      }
      rotors.push({ obj: turret, axis: 'y', speed: 0.065 })
      break
    }

    case 'shrink_tunnel': {
      const tunnelRoof = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 1.18), mats.stainless)
      tunnelRoof.position.set(0, 1.56, 0)
      const wallF = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.75, 0.12), mats.stainless)
      wallF.position.set(0, 1.1, 0.52)
      const wallB = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.75, 0.12), mats.stainless)
      wallB.position.set(0, 1.1, -0.52)
      const heater = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.55), mats.heaterGlow)
      heater.position.set(0, 1.42, 0)
      const hmi = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.24), mats.hmi)
      hmi.position.set(0, 1.12, 0.59)
      group.add(tunnelRoof, wallF, wallB, heater, hmi)
      for (let r = -3; r <= 3; r++) {
        addSpinningRoller(group, r * 0.24, 0.78, 0, 0.058, 0.92, mats, rotors, 0.09)
      }
      break
    }

    case 'packager_station': {
      // Dedicated Carton Erector (PK-104), Drop Case Packer (PK-105), or Taper Case Sealer (PK-106)
      const isErector = machine.asset_code === 'PK-104'
      const isSealer = machine.asset_code === 'PK-106'
      const baseFrame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.56, 1.18), mats.stainless)
      baseFrame.position.set(0, 0.52, 0)
      const hmi = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.22), mats.hmi)
      hmi.position.set(0.45, 0.56, 0.6)
      group.add(baseFrame, hmi)

      if (isErector) {
        // Inclined corrugated flat-blank magazine + erected open carton on deck
        const mag = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.08), mats.cartonTray)
        mag.position.set(-0.56, 1.05, -0.36)
        mag.rotation.z = 0.26
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.12), mats.machineryBlue)
        arm.position.set(-0.22, 1.24, -0.2)
        const openBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.44), mats.cartonTray)
        openBox.position.set(0.28, 0.98, 0)
        const flapL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.44), mats.cartonTray)
        flapL.position.set(0.02, 1.2, 0)
        flapL.rotation.z = 0.65
        const flapR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.44), mats.cartonTray)
        flapR.position.set(0.54, 1.2, 0)
        flapR.rotation.z = -0.65
        group.add(mag, arm, openBox, flapL, flapR)
      } else if (isSealer) {
        // Twin side belt-drive rails + overhead blue/yellow tape-head dispenser arch + sealed taped carton
        for (const gz of [-0.34, 0.34]) {
          const sideBelt = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.12), mats.darkSteel)
          sideBelt.position.set(0, 1.02, gz)
          group.add(sideBelt)
        }
        const archL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.14), mats.machineryBlue)
        archL.position.set(0, 1.32, -0.48)
        const archR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.14), mats.machineryBlue)
        archR.position.set(0, 1.32, 0.48)
        const tapeHead = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.38), mats.safetyYellow)
        tapeHead.position.set(0, 1.56, 0)
        const carton = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.46), mats.cartonTray)
        carton.position.set(0.08, 1.0, 0)
        const tapeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.02, 0.08), mats.safetyYellow)
        tapeStrip.position.set(0.08, 1.2, 0)
        group.add(archL, archR, tapeHead, carton, tapeStrip)
      } else {
        // Drop Case Packer (PK-105): stainless safety enclosure + reciprocating vertical drop packing head + packed carton
        const glass = new THREE.Mesh(new THREE.BoxGeometry(1.76, 1.18, 1.24), mats.glassGuard)
        glass.position.set(0, 1.38, 0)
        const hood = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.22, 1.28), mats.machineryBlue)
        hood.position.set(0, 2.02, 0)
        const packedBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.46), mats.cartonTray)
        packedBox.position.set(0, 0.98, 0)
        const innerSix = createSixPackCaseMesh(mats, 0.85)
        innerSix.position.set(0, 1.02, 0)
        group.add(glass, hood, packedBox, innerSix)

        const dropHead = new THREE.Group()
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.65, 8), mats.stainless)
        shaft.position.set(0, 1.72, 0)
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.44), mats.darkSteel)
        head.position.set(0, 1.4, 0)
        dropHead.add(shaft, head)
        group.add(dropHead)
        rotors.push({ obj: dropHead, axis: 'y', speed: 0, oscillate: { amp: 0.16, freq: 1.8, phase: 0.5, baseY: 0.02 } })
      }
      break
    }

    case 'pallet_wrapper': {
      // Real Automated Stretch-Film Pallet Wrapper (PL-112): rear mast clear of conveyor, rotating pallet stack, rising/falling film carriage & stretch-film ribbon
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.14, 22), mats.castIron)
      table.position.set(0, 0.32, 0)
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.35, 0.22), mats.machineryBlue)
      mast.position.set(-0.92, 1.42, -0.82)
      const mastTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.28), mats.darkSteel)
      mastTop.position.set(-0.92, 2.6, -0.82)
      group.add(table, mast, mastTop)

      // Rising/falling stretch-film carriage with stretched film ribbon feeding the rotating pallet
      const carriage = new THREE.Group()
      carriage.position.set(0, 0.72, 0)
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.22), mats.safetyYellow)
      arm.position.set(-0.84, 0, -0.68)
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.48, 12), mats.shrinkFilm)
      roll.position.set(-0.78, 0, -0.52)
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.015), mats.shrinkFilm)
      ribbon.position.set(-0.56, 0, -0.3)
      ribbon.rotation.y = -0.65
      carriage.add(arm, roll, ribbon)
      group.add(carriage)
      rotors.push({ obj: carriage, axis: 'y', speed: 0, oscillate: { amp: 0.36, freq: 0.9, phase: 0, baseY: 0.86 } })

      // Rotating pallet stack wrapped cleanly inside translucent stretch film sheath
      const turn = createAlignedSpinGroup(group, new THREE.Vector3(0, 0.4, 0), 'y')
      const basePallet = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.09, 0.88), mats.cartonTray)
      basePallet.position.y = 0.045
      turn.add(basePallet)
      for (let layer = 0; layer < 2; layer++) {
        for (const px of [-0.24, 0.24]) {
          for (const pz of [-0.2, 0.2]) {
            const p = createSixPackCaseMesh(mats, 0.84)
            p.position.set(px, 0.1 + layer * 0.26, pz)
            turn.add(p)
          }
        }
      }
      const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.62, 16, 1, true), mats.shrinkFilm)
      sheath.position.y = 0.42
      turn.add(sheath)
      rotors.push({ obj: turn, axis: 'y', speed: 0.045 })
      break
    }

    case 'robot_arm': {
      // Complete 4-Axis Articulated Pick-and-Place Palletizing Cell: Pick Infeed Table -> Servo Arm + Vacuum Gripper -> Place Wooden Pallet Stack
      const basePed = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.56, 16), mats.castIron)
      basePed.position.set(0, 0.46, 0)
      group.add(basePed)

      // Pick Infeed Roller Table (at -X, exact robot reach)
      const infeedX = -1.04
      const infeedTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.62), mats.stainless)
      infeedTop.position.set(infeedX, 0.46, 0)
      for (const lx of [-0.24, 0.24]) {
        for (const lz of [-0.24, 0.24]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.26, 7), mats.darkSteel)
          leg.position.set(infeedX + lx, 0.31, lz)
          group.add(leg)
        }
      }
      const pickPack = createSixPackCaseMesh(mats, 0.86)
      pickPack.position.set(infeedX, 0.5, 0)
      group.add(infeedTop, pickPack)

      // Place Wooden Pallet Deck (at +X, exact robot reach) with growing 2x2x2 carton stack
      const placeX = 1.04
      const palletBase = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.72), mats.cartonTray)
      palletBase.position.set(placeX, 0.24, 0)
      group.add(palletBase)
      const palletStack: THREE.Object3D[] = []
      for (let layer = 0; layer < 2; layer++) {
        for (const sx of [-0.2, 0.2]) {
          for (const sz of [-0.16, 0.16]) {
            const c = createSixPackCaseMesh(mats, 0.76)
            c.position.set(placeX + sx, 0.29 + layer * 0.23, sz)
            c.visible = layer === 0 && sx < 0
            group.add(c)
            palletStack.push(c)
          }
        }
      }

      // Articulated 4-axis waist + shoulder servo + forearm + vertical wrist + pneumatic vacuum gripper plate
      const waist = createAlignedSpinGroup(group, new THREE.Vector3(0, 0.78, 0), 'y')
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.3, 14), mats.safetyYellow)
      const shoulderDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.42, 12), mats.darkSteel)
      shoulderDrum.rotation.x = Math.PI / 2
      shoulderDrum.position.set(0, 0.22, 0)
      waist.add(turret, shoulderDrum)

      const armPitch = new THREE.Group()
      armPitch.position.set(0, 0.22, 0)
      const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, 0.2), mats.safetyYellow)
      lowerArm.position.set(0.16, 0.42, 0)
      lowerArm.rotation.z = -0.34
      const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.34, 12), mats.darkSteel)
      elbow.rotation.x = Math.PI / 2
      elbow.position.set(0.32, 0.82, 0)
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.16), mats.castIron)
      forearm.position.set(0.68, 0.82, 0)
      const wristRod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 8), mats.stainless)
      wristRod.position.set(1.04, 0.62, 0)
      const gripPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.34), mats.darkSteel)
      gripPlate.position.set(1.04, 0.4, 0)
      armPitch.add(lowerArm, elbow, forearm, wristRod, gripPlate)
      for (const cx of [-0.13, 0.13]) {
        for (const cz of [-0.1, 0.1]) {
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.06, 7), mats.safetyYellow)
          cup.position.set(1.04 + cx, 0.34, cz)
          armPitch.add(cup)
        }
      }
      const gripperLoad = createSixPackCaseMesh(mats, 0.82)
      gripperLoad.position.set(1.04, 0.04, 0)
      gripperLoad.visible = false
      armPitch.add(gripperLoad)
      waist.add(armPitch)

      robotHandle = {
        waist,
        armPitch,
        gripperLoad,
        pickPack,
        palletStack,
        machineId: machine.id,
        phase: (machine.id * 0.31) % 1.0,
        placedCount: 2,
        droppedThisCycle: false,
        active: true,
      }
      break
    }

    case 'forklift': {
      // Realistic Electric Counterbalance Forklift with Overhead Roll Cage, Dual Lifting Forks & Toggleable Pallet Load
      const forkGroup = new THREE.Group()
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.56, 0.8), mats.safetyYellow)
      chassis.position.set(-0.2, 0.48, 0)
      const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.82), mats.castIron)
      counterWeight.position.set(-0.78, 0.56, 0)
      const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.48), mats.darkSteel)
      seatBase.position.set(-0.28, 0.84, 0)
      // Overhead roll cage guard posts + roof
      for (const px of [-0.62, 0.12]) {
        for (const pz of [-0.34, 0.34]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.96, 0.055), mats.darkSteel)
          post.position.set(px, 1.24, pz)
          forkGroup.add(post)
        }
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.76), mats.darkSteel)
      roof.position.set(-0.25, 1.72, 0)
      const strobe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 10), mats.heaterGlow)
      strobe.position.set(-0.42, 1.82, 0)
      // Vertical twin mast rails
      for (const mz of [-0.26, 0.26]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.72, 0.08), mats.castIron)
        rail.position.set(0.42, 1.06, mz)
        forkGroup.add(rail)
      }
      // Lifting carriage + dual steel forks + wooden pallet + stacked 6-pack cases
      const carriage = new THREE.Group()
      carriage.position.set(0.48, 0.24, 0)
      const backGuard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.54, 0.62), mats.castIron)
      backGuard.position.set(0, 0.3, 0)
      carriage.add(backGuard)
      for (const fz of [-0.18, 0.18]) {
        const fork = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.04, 0.09), mats.stainless)
        fork.position.set(0.42, 0.02, fz)
        carriage.add(fork)
      }
      const load = new THREE.Group()
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.66), mats.cartonTray)
      pallet.position.set(0.46, 0.08, 0)
      load.add(pallet)
      for (const lx of [0.3, 0.62]) {
        for (const lz of [-0.16, 0.16]) {
          const boxCase = createSixPackCaseMesh(mats, 0.68)
          boxCase.position.set(lx, 0.12, lz)
          load.add(boxCase)
        }
      }
      carriage.add(load)
      forkGroup.add(chassis, counterWeight, seatBase, roof, strobe, carriage)
      for (const wx of [-0.58, 0.26]) {
        for (const wz of [-0.42, 0.42]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12), mats.darkCavity)
          wheel.rotation.x = Math.PI / 2
          wheel.position.set(wx, 0.18, wz)
          forkGroup.add(wheel)
        }
      }
      group.add(forkGroup)
      forkliftHandle = { root: outer, carriage, load, machineId: machine.id }
      break
    }

    case 'storage_rack':
    case 'loading_bay': {
      if (arch === 'loading_bay') {
        const dock = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.28, 1.45), mats.castIron)
        dock.position.set(0, 0.26, 0)
        const gateL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.1, 0.16), mats.safetyYellow)
        gateL.position.set(-0.98, 1.32, -0.58)
        const gateR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.1, 0.16), mats.safetyYellow)
        gateR.position.set(0.98, 1.32, -0.58)
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.22, 0.18), mats.machineryBlue)
        lintel.position.set(0, 2.42, -0.58)
        group.add(dock, gateL, gateR, lintel)
      } else {
        // Multi-tier Finished Goods Pallet Rack (clear lower staging bay, stocked upper levels with sealed cartons & 6-packs)
        for (const rx of [-0.98, 0.98]) {
          for (const rz of [-0.58, 0.58]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, 2.75, 0.085), mats.machineryBlue)
            post.position.set(rx, 1.56, rz)
            group.add(post)
          }
        }
        // Lower staging pallet bay (flush on skid, clear of upper cross-beams!)
        for (const bx of [-0.46, 0.46]) {
          const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.72), mats.cartonTray)
          pBase.position.set(bx, 0.27, 0)
          const pack = createSixPackCaseMesh(mats, 0.92)
          pack.position.set(bx, 0.31, 0)
          group.add(pBase, pack)
        }
        // Two upper racking shelves well above conveyor deck height
        for (const sy of [1.42, 2.38]) {
          const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.08, 1.24), mats.safetyYellow)
          shelf.position.set(0, sy, 0)
          group.add(shelf)
          for (const bx of [-0.48, 0.48]) {
            const useCarton = sy > 2.0 && bx > 0
            if (useCarton) {
              const carton = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.52), mats.cartonTray)
              carton.position.set(bx, sy + 0.26, 0)
              const tape = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.02, 0.08), mats.safetyYellow)
              tape.position.set(bx, sy + 0.49, 0)
              group.add(carton, tape)
            } else {
              const pack = createSixPackCaseMesh(mats, 0.92)
              pack.position.set(bx, sy + 0.05, 0)
              group.add(pack)
            }
          }
        }
      }
      break
    }

    case 'cooling_tower': {
      const basin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 1.5), mats.darkSteel)
      basin.position.set(0, 0.45, 0)
      const casing = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.45, 1.38), mats.louver)
      casing.position.set(0, 1.38, 0)
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.45, 22), mats.machineryBlue)
      stack.position.set(0, 2.3, 0)
      group.add(basin, casing, stack)
      const fan = createAlignedSpinGroup(group, new THREE.Vector3(0, 2.38, 0), 'y')
      for (let b = 0; b < 5; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.03, 0.14), mats.stainless)
        blade.rotation.y = (b / 5) * Math.PI
        fan.add(blade)
      }
      rotors.push({ obj: fan, axis: 'y', speed: 0.12 })
      break
    }

    case 'compressor_skid':
    case 'hvac_unit': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.5, 1.22), mats.darkSteel)
      body.position.set(0, 0.98, 0)
      const blueDoor = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.24, 1.25), mats.machineryBlue)
      blueDoor.position.set(0.45, 0.98, 0)
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.12, 1.25), mats.louver)
      louver.position.set(-0.48, 0.98, 0)
      const hmi = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.28), mats.hmi)
      hmi.position.set(0.45, 1.25, 0.64)
      group.add(body, blueDoor, louver, hmi)
      if (arch === 'hvac_unit') {
        for (const fx of [-0.45, 0.45]) {
          const fan = createAlignedSpinGroup(group, new THREE.Vector3(fx, 1.8, 0), 'y')
          for (let b = 0; b < 4; b++) {
            const bl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.08), mats.stainless)
            bl.rotation.y = (b / 4) * Math.PI
            fan.add(bl)
          }
          rotors.push({ obj: fan, axis: 'y', speed: 0.1 })
        }
      }
      break
    }

    case 'exhaust_fan': {
      const scroll = createSpiralVoluteMesh(0.82, 0.68, mats.machineryBlue)
      scroll.position.set(-0.08, 1.12, 0)
      const cavity = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.22, 22), mats.darkCavity)
      cavity.rotation.x = Math.PI / 2
      cavity.position.set(-0.08, 1.12, 0.28)
      group.add(scroll, cavity)
      const imp = createAlignedSpinGroup(group, new THREE.Vector3(-0.08, 1.12, 0.26), 'z')
      for (let b = 0; b < 9; b++) {
        const a = (b / 9) * Math.PI * 2
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.46), mats.stainless)
        bl.position.set(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34)
        bl.rotation.y = -a + 0.38
        imp.add(bl)
      }
      rotors.push({ obj: imp, axis: 'y', speed: 0.13 })
      for (const gr of [0.22, 0.42, 0.6]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(gr, 0.012, 6, 20), mats.stainless)
        ring.position.set(-0.08, 1.12, 0.41)
        group.add(ring)
      }
      const exhaust = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.8, 0.66), mats.machineryBlue)
      exhaust.position.set(0.52, 1.56, 0)
      group.add(exhaust)
      break
    }

    case 'electrical_panel':
    case 'generator':
    case 'transformer': {
      const isGen = arch === 'generator'
      const isTx = arch === 'transformer'
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(isGen ? 2.1 : 1.38, isTx ? 1.48 : 1.95, 0.98),
        isGen ? mats.machineryBlue : mats.darkSteel
      )
      cab.position.set(0, 1.18, 0)
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.55, 0.04), mats.louver)
      door.position.set(0, 1.18, 0.51)
      const hmi = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.25), mats.hmi)
      hmi.position.set(0.24, 1.58, 0.54)
      group.add(cab, door, hmi)
      if (isTx) {
        for (let b = -1; b <= 1; b++) {
          const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.45, 10), mats.ceramic)
          bush.position.set(b * 0.38, 2.15, 0)
          group.add(bush)
        }
      }
      break
    }

    case 'conveyor_line':
    case 'elevator_conveyor':
    case 'starwheel': {
      // Grounded side rails + 4 steel support legs down to the cast-iron skid + side drive motor
      for (const rz of [-0.46, 0.46]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.07), mats.stainless)
        rail.position.set(0, 0.72, rz)
        group.add(rail)
      }
      for (const lx of [-0.95, 0.95]) {
        for (const lz of [-0.42, 0.42]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.52, 8), mats.darkSteel)
          leg.position.set(lx, 0.46, lz)
          group.add(leg)
        }
      }
      const sideMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 10), mats.machineryBlue)
      sideMotor.rotation.x = Math.PI / 2
      sideMotor.position.set(-0.72, 0.58, -0.6)
      group.add(sideMotor)
      for (let r = -4; r <= 4; r++) {
        addSpinningRoller(group, r * 0.24, 0.78, 0, 0.055, 0.86, mats, rotors, 0.1)
      }
      if (machine.asset_code === 'CP-90') {
        // Automatic Pneumatic Reject Mechanism + Reciprocating Pusher + Reject Collection Bin with Rejected Bottles
        const pusherMount = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, 0.32), mats.machineryBlue)
        pusherMount.position.set(-0.25, 1.06, -0.62)
        group.add(pusherMount)
        const pusherRam = new THREE.Group()
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.55, 8), mats.stainless)
        rod.rotation.x = Math.PI / 2
        rod.position.set(-0.25, 0.96, -0.28)
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.05), mats.safetyYellow)
        blade.position.set(-0.25, 0.96, -0.02)
        pusherRam.add(rod, blade)
        group.add(pusherRam)
        rotors.push({ obj: pusherRam, axis: 'x', speed: 0, oscillate: { amp: 0.12, freq: 2.0, phase: 0 } })

        // Reject collection chute & bin right beside rollers containing rejected PET bottles
        const bin = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.52, 0.68), mats.valveRed)
        bin.position.set(0.35, 0.44, 0.86)
        const binRim = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.05, 0.74), mats.safetyYellow)
        binRim.position.set(0.35, 0.7, 0.86)
        group.add(bin, binRim)
        for (const [bx, bz, rot] of [
          [0.05, 0.76, 0.4],
          [0.32, 0.92, -0.5],
          [0.58, 0.78, 0.7],
          [0.64, 0.96, -0.3],
        ] as [number, number, number][]) {
          const rejBottle = createWaterBottleMesh(mats, { stage: 'capped', scale: 0.86 })
          rejBottle.position.set(bx, 0.66, bz)
          rejBottle.rotation.z = rot
          group.add(rejBottle)
        }
      }
      break
    }

    case 'heat_exchanger': {
      // Industrial Plate-and-Frame Heat Exchanger: fixed/movable frames, corrugated SS plate pack, tie bolts & 4 flanged ports
      const frameFront = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.48, 0.78), mats.machineryBlue)
      frameFront.position.set(-0.55, 1.0, 0)
      const frameBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.48, 0.78), mats.machineryBlue)
      frameBack.position.set(0.55, 1.0, 0)
      const carryBar = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.14), mats.castIron)
      carryBar.position.set(0, 1.72, 0)
      group.add(frameFront, frameBack, carryBar)
      for (let p = -4; p <= 4; p++) {
        const plate = new THREE.Mesh(
          new THREE.BoxGeometry(0.045, 1.24, 0.68),
          p % 2 === 0 ? mats.stainless : mats.galvanized
        )
        plate.position.set(p * 0.095, 1.0, 0)
        group.add(plate)
      }
      for (const py of [0.64, 1.38]) {
        for (const pz of [-0.22, 0.22]) {
          const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 10), mats.stainless)
          nozzle.rotation.z = Math.PI / 2
          nozzle.position.set(0.72, py, pz)
          group.add(nozzle)
        }
      }
      addBoltedFlange(group, new THREE.Vector3(0.88, 1.38, 0.22), 'x', 0.085, mats)
      addPressureGauge(group, 0.45, 1.62, 0.36, mats)
      break
    }

    case 'motorized_valve':
    case 'manifold_header': {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 12), mats.pipeSteel)
      pipe.rotation.z = Math.PI / 2
      pipe.position.set(0, 0.92, 0)
      const actuator = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.34), mats.machineryBlue)
      actuator.position.set(0, 1.32, 0)
      // Twin grounded steel pipe stanchion saddles down to cast-iron skid
      for (const sx of [-0.52, 0.52]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.72, 8), mats.darkSteel)
        leg.position.set(sx, 0.54, 0)
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 12), mats.castIron)
        collar.rotation.z = Math.PI / 2
        collar.position.set(sx, 0.92, 0)
        group.add(leg, collar)
      }
      addFlangedValve(group, 0, 0.92, 0, mats)
      addBoltedFlange(group, new THREE.Vector3(-0.74, 0.92, 0), 'x', 0.15, mats)
      addBoltedFlange(group, new THREE.Vector3(0.74, 0.92, 0), 'x', 0.15, mats)
      group.add(pipe, actuator)
      break
    }

    default: {
      // instrument_box / hopper_bin
      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.35, 0.56), mats.stainless)
      pedestal.position.set(0, 0.88, 0)
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), mats.hmi)
      screen.position.set(0, 1.25, 0.29)
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10),
        isFault ? mats.heaterGlow : mats.bottleCap
      )
      beacon.position.set(0, 1.65, 0)
      group.add(pedestal, screen, beacon)
      break
    }
  }

  // Pre-attached fault frame + beacon (toggled dynamically without rebuilding geometry)
  const faultFrame = new THREE.LineSegments(
    new THREE.EdgesGeometry(UNIT_BOX_GEO),
    new THREE.LineBasicMaterial({ color: 0xef4444 })
  )
  faultFrame.scale.set(2.65, 0.1, 1.85)
  faultFrame.position.y = 0.06
  faultFrame.visible = isFault
  group.add(faultFrame)

  const faultBeacon = new THREE.Mesh(FAULT_BEACON_GEO, FAULT_BEACON_MAT)
  faultBeacon.position.set(0, 2.6, 0)
  faultBeacon.visible = isFault
  group.add(faultBeacon)

  const hitbox = new THREE.Mesh(HITBOX_GEO, HITBOX_MAT)
  hitbox.position.set(0, 1.1, 0)
  hitbox.userData.machineId = machine.id
  group.add(hitbox)

  // Flush M12 probes for selected or full-history hero assets
  for (const s of (machine.mounted_sensors || []).slice(0, 4)) {
    const port = getExactSensorPort(s.mount_location, arch)
    const worldTip = port.pos.clone().multiplyScalar(scaleFactor)
    sensorMeshes.push({ sensor: s, worldLocal: worldTip })
  }

  outer.add(group)
  return { group: outer, rotors, sensorMeshes, hitbox, faultBeacon, faultFrame, forkliftHandle, robotHandle }
}
