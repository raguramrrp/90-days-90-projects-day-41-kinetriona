import * as THREE from 'three'
import type { Plant3DMachine, RotorSpec } from './machines'
import {
  addBoltedFlange,
  createContinuousBottleUnit,
  createSixPackCaseMesh,
  createWaterBottleMesh,
  getMachinePipePort,
  type BottleStage,
} from './machines'
import type { SharedPBRMaterials } from './textures'

export type ConnectionLayer = 'all' | 'fluid' | 'mech' | 'air' | 'power'

export interface FlowMoverSpec {
  mesh: THREE.Object3D
  curve: THREE.CurvePath<THREE.Vector3>
  t: number
  speed: number
  orientToCurve?: boolean
  sourceCode?: string
  active?: boolean
  onProgress?: (t: number) => void
}

const RING_GEO_CACHE = new Map<number, THREE.TorusGeometry>()
const PULSE_MAT_CACHE = new Map<number, THREE.MeshBasicMaterial>()
const CONVEYOR_UNIT_BOX = new THREE.BoxGeometry(1, 1, 1)
const STANCHION_UNIT_CYL = new THREE.CylinderGeometry(0.036, 0.044, 1, 7)
const FOOT_PLATE_GEO = new THREE.BoxGeometry(0.18, 0.03, 0.18)

function addGroundedPipeSupport(parent: THREE.Group, x: number, yTop: number, z: number, mats: SharedPBRMaterials): void {
  if (yTop < 0.25) return
  const post = new THREE.Mesh(STANCHION_UNIT_CYL, mats.darkSteel)
  post.scale.set(1, yTop, 1)
  post.position.set(x, yTop * 0.5, z)
  const foot = new THREE.Mesh(FOOT_PLATE_GEO, mats.castIron)
  foot.position.set(x, 0.015, z)
  parent.add(post, foot)
}

function getSharedRingGeo(radius: number): THREE.TorusGeometry {
  const key = Math.round(radius * 1000)
  let geo = RING_GEO_CACHE.get(key)
  if (!geo) {
    geo = new THREE.TorusGeometry(radius, 0.016, 6, 12)
    RING_GEO_CACHE.set(key, geo)
  }
  return geo
}

function getSharedPulseMat(colorHex: number): THREE.MeshBasicMaterial {
  let mat = PULSE_MAT_CACHE.get(colorHex)
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 })
    PULSE_MAT_CACHE.set(colorHex, mat)
  }
  return mat
}

function buildSmoothOrthogonalPipe(
  parent: THREE.Group,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  rackY: number,
  radius: number,
  mat: THREE.Material
): THREE.CurvePath<THREE.Vector3> | null {
  const w1 = new THREE.Vector3(p1.x, rackY, p1.z)
  const w2 = new THREE.Vector3(p2.x, rackY, p1.z)
  const w3 = new THREE.Vector3(p2.x, rackY, p2.z)
  const pts = [p1, w1, w2, w3, p2]
  const path = new THREE.CurvePath<THREE.Vector3>()
  const bend = 0.24

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const len = a.distanceTo(b)
    if (len < 0.04) continue
    const dir = new THREE.Vector3().subVectors(b, a).normalize()
    const start = i === 0 ? a : a.clone().addScaledVector(dir, Math.min(bend, len * 0.3))
    const end = i === pts.length - 2 ? b : b.clone().addScaledVector(dir, -Math.min(bend, len * 0.3))
    if (start.distanceTo(end) > 0.02) {
      path.add(new THREE.LineCurve3(start, end))
    }
    if (i < pts.length - 2) {
      const next = pts[i + 2]
      const nextLen = b.distanceTo(next)
      if (nextLen > 0.04) {
        const nextDir = new THREE.Vector3().subVectors(next, b).normalize()
        const cornerEnd = b.clone().addScaledVector(nextDir, Math.min(bend, nextLen * 0.3))
        path.add(new THREE.QuadraticBezierCurve3(end, b.clone(), cornerEnd))
      }
    }
  }

  if (path.curves.length === 0) return null
  const geo = new THREE.TubeGeometry(path, 14, radius, 6, false)
  const pipeMesh = new THREE.Mesh(geo, mat)
  parent.add(pipeMesh)
  return path
}

function addPipeFlowRing(
  parent: THREE.Group,
  path: THREE.CurvePath<THREE.Vector3>,
  radius: number,
  colorHex: number,
  speed: number,
  sourceCode: string,
  active: boolean,
  movers: FlowMoverSpec[]
): void {
  const ring = new THREE.Mesh(getSharedRingGeo(radius), getSharedPulseMat(colorHex))
  ring.visible = active
  parent.add(ring)
  movers.push({ mesh: ring, curve: path, t: 0.25, speed, orientToCurve: true, sourceCode, active })
}

function addConveyorSegment(
  parent: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
  mats: SharedPBRMaterials
): THREE.CurvePath<THREE.Vector3> | null {
  const dist = start.distanceTo(end)
  if (dist < 0.2) return null
  const mid = start.clone().lerp(end, 0.5)
  const angleY = Math.atan2(end.z - start.z, end.x - start.x)

  const segGroup = new THREE.Group()
  segGroup.position.set(mid.x, 0.5, mid.z)
  segGroup.rotation.y = -angleY

  for (const rz of [-0.28, 0.28]) {
    const rail = new THREE.Mesh(CONVEYOR_UNIT_BOX, mats.stainless)
    rail.scale.set(dist, 0.09, 0.045)
    rail.position.set(0, 0, rz)
    segGroup.add(rail)
  }
  const bed = new THREE.Mesh(CONVEYOR_UNIT_BOX, mats.castIron)
  bed.scale.set(dist, 0.04, 0.52)
  bed.position.set(0, -0.04, 0)
  segGroup.add(bed)

  const belt = new THREE.Mesh(CONVEYOR_UNIT_BOX, mats.stainless)
  belt.scale.set(dist * 0.99, 0.025, 0.44)
  belt.position.set(0, 0.035, 0)
  segGroup.add(belt)

  // Grounded tubular conveyor support H-legs down to factory floor (y = 0)
  const legCount = Math.max(2, Math.round(dist / 2.6) + 1)
  for (let i = 0; i < legCount; i++) {
    const lx = -dist * 0.45 + (i / Math.max(1, legCount - 1)) * dist * 0.9
    for (const lz of [-0.24, 0.24]) {
      const leg = new THREE.Mesh(STANCHION_UNIT_CYL, mats.darkSteel)
      leg.scale.set(0.8, 0.48, 0.8)
      leg.position.set(lx, -0.26, lz)
      segGroup.add(leg)
    }
  }
  parent.add(segGroup)

  const path = new THREE.CurvePath<THREE.Vector3>()
  path.add(
    new THREE.LineCurve3(
      new THREE.Vector3(start.x, 0.58, start.z),
      new THREE.Vector3(end.x, 0.58, end.z)
    )
  )
  return path
}

export function buildPlantConnections(
  worldGroup: THREE.Group,
  machineMap: Map<string, Plant3DMachine>,
  layoutToWorld: (lx: number | null, ly: number | null) => THREE.Vector3,
  mats: SharedPBRMaterials,
  connLayer: ConnectionLayer,
  _rotors: RotorSpec[]
): FlowMoverSpec[] {
  const movers: FlowMoverSpec[] = []
  void _rotors

  // 1. Water Treatment, Chemical Dosing, RO, CIP, UV/Ozone & Sanitary Filling Header (ZONES 01 -> 05 -> 07/08 + ZONE 15 Cooling/Fire/Drain)
  if (connLayer === 'all' || connLayer === 'fluid') {
    const waterChain: [string, string, number, THREE.Material, number, boolean, number][] = [
      // ZONE 01: Raw Water Intake & Collection
      ['RW-P01', 'RW-V08', 1.45, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['RW-V08', 'RW-LN07', 1.5, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['RW-LN07', 'RW-V09', 1.5, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['RW-V09', 'TK-101', 1.85, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['RW-P02', 'RW-T05', 1.75, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['RW-T05', 'RW-P03', 1.65, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['RW-P03', 'RW-V10', 1.55, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['RW-V10', 'RW-S11', 1.6, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['RW-S11', 'TK-101', 1.95, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['RW-S11', 'RW-FM12', 1.25, mats.pipeSteel, 0x38bdf8, false, 0.028],
      ['RW-P03', 'RW-PG13', 1.15, mats.pipeSteel, 0x38bdf8, false, 0.028],
      ['TK-101', 'RW-LC06', 1.35, mats.powerBus, 0x23a9f2, false, 0.026],

      // ZONE 02: Pretreatment & Chemical Dosing & Backwash
      ['TK-101', 'P-101', 1.95, mats.pipeSteel, 0x23a9f2, true, 0.062],
      ['P-101', 'PT-MX15', 1.65, mats.pipeSteel, 0x23a9f2, true, 0.062],
      ['PT-MX15', 'PT-TK19', 1.75, mats.pipeSteel, 0x23a9f2, true, 0.062],
      ['PT-TK19', 'PT-TK20', 1.95, mats.pipeSteel, 0x23a9f2, true, 0.062],
      ['PT-TK20', 'PT-F21', 1.95, mats.pipeSteel, 0x23a9f2, true, 0.062],
      ['PT-F21', 'PT-F22', 1.95, mats.pipeSteel, 0x23a9f2, true, 0.06],
      ['PT-F22', 'PT-F25', 1.95, mats.pipeSteel, 0x23a9f2, true, 0.06],
      ['PT-F25', 'PT-F26', 1.95, mats.pipeSteel, 0x23a9f2, true, 0.06],
      ['PT-F26', 'PT-CF30', 1.85, mats.pipeSteel, 0x23a9f2, true, 0.06],
      // Parallel Sand/Dual Media filter branch
      ['PT-F21', 'PT-F23', 1.85, mats.pipeSteel, 0x23a9f2, false, 0.052],
      ['PT-F23', 'PT-F24', 1.85, mats.pipeSteel, 0x23a9f2, false, 0.052],
      ['PT-F24', 'PT-F25', 1.85, mats.pipeSteel, 0x23a9f2, false, 0.052],
      // Chemical dosing lines (copper/chemical tubing)
      ['PT-DS16', 'PT-DP17', 0.95, mats.copper, 0xf3a51b, false, 0.032],
      ['PT-DS16', 'PT-DP18', 0.95, mats.copper, 0xf3a51b, false, 0.032],
      ['PT-DP17', 'PT-MX15', 1.15, mats.copper, 0xf3a51b, true, 0.03],
      ['PT-DP18', 'PT-MX15', 1.25, mats.copper, 0xf3a51b, false, 0.03],
      // Brine regeneration & backwash lines
      ['PT-TK28', 'PT-P29', 1.45, mats.pipeAir, 0xf3a51b, false, 0.045],
      ['PT-P29', 'PT-F26', 1.55, mats.pipeAir, 0xf3a51b, false, 0.045],
      ['PT-F21', 'PT-BW27', 1.65, mats.pipeAir, 0x38bdf8, false, 0.045],
      ['PT-CF30', 'PT-DP31', 1.15, mats.powerBus, 0x23a9f2, false, 0.025],

      // ZONE 03: Reverse Osmosis & CIP
      ['PT-CF30', 'P-104', 1.85, mats.pipeSteel, 0x23a9f2, true, 0.064],
      ['P-104', 'RO-CF37', 1.75, mats.pipeSteel, 0x23a9f2, true, 0.062],
      ['RO-CF37', 'RO-V34', 1.85, mats.pipeSteel, 0x23a9f2, true, 0.062],
      ['RO-V34', 'RO-E35', 1.75, mats.pipeSteel, 0x22c878, false, 0.056],
      ['RO-V34', 'RO-SK36', 1.85, mats.stainless, 0x22c878, true, 0.062],
      ['RO-SK36', 'RO-FM39', 1.55, mats.stainless, 0x22c878, true, 0.048],
      ['RO-FM39', 'RO-V47', 1.65, mats.stainless, 0x22c878, true, 0.058],
      ['RO-V47', 'UV-49', 1.95, mats.stainless, 0x22c878, true, 0.06],
      // RO Recirculation, Concentrate Reject & Safety Relief
      ['P-103', 'RO-V34', 1.65, mats.pipeSteel, 0x38bdf8, true, 0.052],
      ['RO-SK36', 'RO-CV38', 1.55, mats.pipeAir, 0xf3a51b, false, 0.048],
      ['RO-CV38', 'RO-FM40', 1.3, mats.pipeAir, 0xf3a51b, false, 0.042],
      ['RO-V34', 'RO-V48', 1.45, mats.copper, 0xef4444, false, 0.04],
      // CIP Loop
      ['RO-CIP42', 'RO-CIP43', 1.25, mats.copper, 0xf3a51b, false, 0.045],
      ['RO-CIP43', 'RO-CIP44', 1.45, mats.copper, 0xf3a51b, true, 0.048],
      ['RO-CIP44', 'RO-CIP45', 1.45, mats.copper, 0xf3a51b, false, 0.048],
      ['RO-CIP45', 'RO-V34', 1.65, mats.copper, 0xf3a51b, true, 0.048],
      ['RO-V34', 'RO-CIP46', 1.35, mats.copper, 0xf3a51b, false, 0.042],
      ['RO-CIP46', 'RO-CIP43', 1.35, mats.copper, 0xf3a51b, false, 0.042],

      // ZONE 04: UV Sterilization, Ozone Injection/Destruct & Polishing Filters
      ['UV-49', 'O3-51', 1.85, mats.stainless, 0x38bdf8, true, 0.06],
      ['O3-50', 'O3-51', 1.5, mats.pipeAir, 0x38bdf8, true, 0.046],
      ['O3-51', 'O3-52', 2.05, mats.stainless, 0x38bdf8, true, 0.06],
      ['O3-52', 'O3-53', 1.85, mats.galvanized, 0xf3a51b, true, 0.048],
      ['O3-52', 'FT-54', 1.95, mats.stainless, 0x22c878, true, 0.06],
      ['FT-54', 'FT-55', 1.75, mats.stainless, 0x22c878, true, 0.058],
      ['FT-55', 'TW-T56', 2.05, mats.stainless, 0x22c878, true, 0.06],

      // ZONE 05: Treated Water Storage, Sanitary Header, Plate Heat Exchanger & Transfer
      ['TW-T56', 'P-102', 2.05, mats.stainless, 0x22c878, true, 0.064],
      ['P-102', 'TW-LN58', 1.95, mats.stainless, 0x23a9f2, true, 0.062],
      ['TW-LN58', 'TW-V59', 1.7, mats.stainless, 0x23a9f2, true, 0.06],
      ['TW-V59', 'FP-82', 2.25, mats.stainless, 0x23a9f2, true, 0.062],
      ['TW-V59', 'RN-74', 2.45, mats.stainless, 0x38bdf8, false, 0.046],
      ['P-102', 'HX-101', 1.55, mats.stainless, 0x38bdf8, true, 0.048],
      ['HX-101', 'TW-T56', 1.75, mats.stainless, 0x22c878, false, 0.044],

      // ZONE 08: Sanitary Filling Feed
      ['FP-82', 'FL-81', 1.95, mats.stainless, 0x23a9f2, true, 0.062],
      ['FL-81', 'G-401', 1.95, mats.stainless, 0x23a9f2, true, 0.062],
      ['FL-81', 'FL-78', 1.95, mats.stainless, 0x23a9f2, false, 0.05],
      ['G-401', 'FL-80', 1.35, mats.stainless, 0x23a9f2, false, 0.044],

      // ZONE 15: Cooling Tower, Chiller, Plate HX, Fire Protection & Sump Drain
      ['UT-118', 'UT-120', 1.65, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['UT-120', 'CH-119', 1.75, mats.pipeAir, 0x38bdf8, true, 0.06],
      ['CH-119', 'HVAC-01', 1.85, mats.pipeSteel, 0x38bdf8, false, 0.048],
      ['CH-119', 'BC-69', 2.55, mats.pipeAir, 0x38bdf8, false, 0.048],
      ['BC-69', 'BM-63', 1.55, mats.pipeAir, 0x38bdf8, false, 0.044],
      ['CH-119', 'HX-101', 2.7, mats.pipeAir, 0x38bdf8, false, 0.042],
      ['TK-101', 'UT-133', 2.65, mats.valveRed, 0xef4444, false, 0.05],
      ['UT-135', 'UT-118', 1.6, mats.pipeAir, 0x38bdf8, false, 0.042],
    ]
    for (const [srcCode, dstCode, rackY, mat, pulseHex, hasRing, radius] of waterChain) {
      const src = machineMap.get(srcCode)
      const dst = machineMap.get(dstCode)
      if (!src || !dst) continue
      const p1 = getMachinePipePort(src, layoutToWorld(src.layout_x, src.layout_y))
      const p2 = getMachinePipePort(dst, layoutToWorld(dst.layout_x, dst.layout_y))
      const topY = Math.max(rackY, p1.y + 0.16, p2.y + 0.16)
      const path = buildSmoothOrthogonalPipe(worldGroup, p1, p2, topY, radius, mat)
      if (radius >= 0.04) {
        addBoltedFlange(worldGroup, p1, 'y', Math.min(0.085, radius + 0.02), mats)
        addBoltedFlange(worldGroup, p2, 'y', Math.min(0.085, radius + 0.02), mats)
      }
      if (p1.distanceTo(p2) > 2.4 && radius >= 0.04) {
        addGroundedPipeSupport(worldGroup, (p1.x + p2.x) * 0.5, topY, p2.z, mats)
      }
      const isRun = (src.twin_state || src.operating_status) !== 'offline' && src.twin_state !== 'FAULT' && src.twin_state !== 'EMERGENCY_STOP'
      if (path && hasRing) {
        addPipeFlowRing(worldGroup, path, radius + 0.022, pulseHex, 0.004, srcCode, isRun, movers)
      }
    }
  }

  // 2. Compressed Air, PET Blow Molding Supply & Exhaust Ventilation
  if (connLayer === 'all' || connLayer === 'air') {
    const airChain: [string, string, number, THREE.Material, number, boolean][] = [
      ['C-310', 'TK-301', 2.05, mats.pipeAir, 0x22c878, true],
      ['C-311', 'DRY-301', 2.05, mats.pipeAir, 0x22c878, true],
      ['TK-301', 'DRY-301', 2.05, mats.pipeAir, 0x22c878, true],
      ['DRY-301', 'AF-68', 2.05, mats.pipeAir, 0x22c878, true],
      ['AF-68', 'BM-63', 2.15, mats.pipeAir, 0x22c878, true],
      ['AF-68', 'RN-76', 2.2, mats.pipeAir, 0x38bdf8, false],
      ['RN-76', 'RN-74', 1.85, mats.pipeAir, 0x38bdf8, false],
      ['UT-117', 'UT-121', 2.05, mats.pipeAir, 0x22c878, true],
      ['TRB-601', 'F-115', 2.65, mats.galvanized, 0xf28a13, true],
      ['CV-501', 'F-112', 2.95, mats.galvanized, 0x38bdf8, true],
    ]
    for (const [srcCode, dstCode, rackY, mat, pulseHex, hasRing] of airChain) {
      const src = machineMap.get(srcCode)
      const dst = machineMap.get(dstCode)
      if (!src || !dst) continue
      const p1 = getMachinePipePort(src, layoutToWorld(src.layout_x, src.layout_y))
      const p2 = getMachinePipePort(dst, layoutToWorld(dst.layout_x, dst.layout_y))
      const topY = Math.max(rackY, p1.y + 0.18, p2.y + 0.18)
      const path = buildSmoothOrthogonalPipe(worldGroup, p1, p2, topY, 0.068, mat)
      if (p1.distanceTo(p2) > 2.4) {
        addGroundedPipeSupport(worldGroup, (p1.x + p2.x) * 0.5, topY, p2.z, mats)
      }
      if (path && hasRing) {
        const isAirActive = src.twin_state !== 'OFFLINE' && src.twin_state !== 'EMERGENCY_STOP'
        addPipeFlowRing(worldGroup, path, 0.09, pulseHex, 0.0045, srcCode, isAirActive, movers)
      }
    }
  }

  // 3. ONE CONTINUOUS Unbroken End-to-End Bottling Production Curve (Zero Disappearing / Zero Teleporting!)
  if (connLayer === 'all' || connLayer === 'mech') {
    const mainStations = [
      'BM-60', 'BM-61', 'BM-62', 'BM-63',
      'BT-70', 'BI-71', 'BA-72',
      'RN-73', 'RN-74', 'RN-77',
      'FL-78', 'G-401',
      'CP-86', 'CP-87', 'CP-88', 'CP-89',
      'LB-91', 'LB-92', 'LB-98', 'CV-501',
      'PK-100', 'TRB-601', 'PK-105', 'PK-106', 'PK-108',
      'PL-109', 'PL-110', 'PL-111', 'PL-112', 'WH-113',
    ]

    const mainPts: { code: string; pos: THREE.Vector3; cumLen: number }[] = []
    let totalLen = 0
    for (const code of mainStations) {
      const m = machineMap.get(code)
      if (!m) continue
      const p = layoutToWorld(m.layout_x, m.layout_y)
      if (mainPts.length > 0) {
        totalLen += mainPts[mainPts.length - 1].pos.distanceTo(p)
      }
      mainPts.push({ code, pos: p, cumLen: totalLen })
    }

    const mainCurve = new THREE.CurvePath<THREE.Vector3>()
    const stageT: Record<string, number> = {}
    for (let i = 0; i < mainPts.length; i++) {
      stageT[mainPts[i].code] = totalLen > 0 ? mainPts[i].cumLen / totalLen : 0
      if (i > 0) {
        const a = mainPts[i - 1].pos
        const b = mainPts[i].pos
        addConveyorSegment(worldGroup, a, b, mats)
        mainCurve.add(
          new THREE.LineCurve3(
            new THREE.Vector3(a.x, 0.58, a.z),
            new THREE.Vector3(b.x, 0.58, b.z)
          )
        )
      }
    }

    if (mainCurve.curves.length > 0) {
      const blowT = stageT['BM-63'] ?? 0.08
      const rinseT = stageT['RN-74'] ?? 0.28
      const fillT = stageT['G-401'] ?? 0.42
      const capT = stageT['CP-86'] ?? 0.52
      const labelT = stageT['LB-91'] ?? 0.62
      const codeT = stageT['LB-92'] ?? 0.68
      const packT = stageT['PK-100'] ?? 0.78

      const streamCount = 46
      const fillerActive = (() => {
        const g = machineMap.get('G-401')
        return Boolean(g && g.operating_status !== 'offline' && g.twin_state !== 'OFFLINE' && g.twin_state !== 'EMERGENCY_STOP' && g.twin_state !== 'FAULT')
      })()

      for (let i = 0; i < streamCount; i++) {
        const t0 = i / streamCount
        const { root, stages } = createContinuousBottleUnit(mats, 0.88)
        let activeStage = ''
        const setStageForT = (tVal: number) => {
          let nextStage: keyof typeof stages = 'preform'
          if (tVal < blowT) nextStage = 'preform'
          else if (tVal < rinseT) nextStage = 'empty'
          else if (tVal < fillT) nextStage = 'rinsed'
          else if (tVal < capT) nextStage = 'filled'
          else if (tVal < labelT) nextStage = 'capped'
          else if (tVal < codeT) nextStage = 'labeled'
          else if (tVal < packT) nextStage = 'coded'
          else nextStage = 'sixpack'
          if (nextStage !== activeStage) {
            activeStage = nextStage
            for (const key of Object.keys(stages) as (keyof typeof stages)[]) {
              stages[key].visible = key === nextStage
            }
          }
        }
        setStageForT(t0)
        root.visible = fillerActive
        worldGroup.add(root)
        movers.push({
          mesh: root,
          curve: mainCurve,
          t: t0,
          speed: 0.00055,
          orientToCurve: false,
          sourceCode: 'G-401',
          active: fillerActive,
          onProgress: setStageForT,
        })
      }
    }

    // Secondary branch chutes & spurs (stage-accurate products ONLY, zero fan-out collisions in Zone 10!)
    const branchSpurs: [string, string, BottleStage | 'sixpack', number][] = [
      ['RN-73', 'RN-75', 'empty', 1],
      ['RN-75', 'RN-77', 'rinsed', 1],
      ['CP-83', 'CP-84', 'preform', 0],
      ['CP-84', 'CP-85', 'preform', 0],
      ['CP-85', 'CP-86', 'preform', 0],
      ['CP-89', 'CP-90', 'capped', 2],
      ['PK-103', 'PK-100', 'coded', 1],
      ['PK-100', 'PK-102', 'sixpack', 1],
      ['PK-102', 'PK-105', 'sixpack', 1],
      ['PK-104', 'PK-105', 'sixpack', 1],
      ['PK-105', 'PK-107', 'sixpack', 1],
      ['PK-107', 'PK-108', 'sixpack', 1],
    ]

    for (const [srcCode, dstCode, stage, count] of branchSpurs) {
      const src = machineMap.get(srcCode)
      const dst = machineMap.get(dstCode)
      if (!src || !dst) continue
      const p1 = layoutToWorld(src.layout_x, src.layout_y)
      const p2 = layoutToWorld(dst.layout_x, dst.layout_y)
      const active =
        src.operating_status !== 'offline' &&
        src.twin_state !== 'OFFLINE' &&
        src.twin_state !== 'IDLE' &&
        src.twin_state !== 'FAULT' &&
        src.twin_state !== 'EMERGENCY_STOP'
      const segPath = addConveyorSegment(worldGroup, p1, p2, mats)
      if (segPath && count > 0) {
        for (let k = 0; k < count; k++) {
          const item =
            stage === 'sixpack'
              ? createSixPackCaseMesh(mats, 0.65)
              : createWaterBottleMesh(mats, { stage, scale: 0.84 })
          item.visible = active
          worldGroup.add(item)
          movers.push({
            mesh: item,
            curve: segPath,
            t: (k + 0.5) / count,
            speed: 0.0028,
            orientToCurve: false,
            sourceCode: srcCode,
            active,
          })
        }
      }
    }
  }

  // 4. Overhead Power Bus, Motor Drive Couplings & Safety/RFID Control Conduits
  if (connLayer === 'power' || connLayer === 'all') {
    const powerLinks: [string, string, number, number][] = [
      // Zone 15 Main Switchgear / UPS / PLC / E-Stop
      ['GEN-01', 'TX-101', 2.3, 0.045],
      ['TX-101', 'EL-122', 2.3, 0.045],
      ['EL-122', 'EL-123', 2.3, 0.045],
      ['EL-123', 'EL-124', 2.3, 0.045],
      ['EL-124', 'EL-125', 2.3, 0.045],
      ['EL-125', 'EL-126', 2.3, 0.045],
      ['EL-126', 'EL-127', 2.3, 0.045],
      ['EL-122', 'EL-128', 2.1, 0.04],
      ['EL-128', 'EL-126', 2.1, 0.036],
      ['EL-126', 'UT-134', 1.85, 0.03],
      // Dedicated Drive Motor Couplings & Control Links
      ['M-208', 'P-103', 0.9, 0.042],
      ['M-209', 'P-102', 0.95, 0.042],
      ['M-204', 'G-401', 0.95, 0.042],
      // Dispatch RFID Gate Control Conduit
      ['DP-115', 'DP-116', 1.85, 0.03],
      // Zone 10 Overhead Label Supply & Inkjet/Laser Coding Head Signal Conduits (clean, no colliding fan-out belts!)
      ['LB-93', 'LB-94', 1.55, 0.028],
      ['LB-94', 'LB-91', 1.75, 0.028],
      ['LB-92', 'LB-95', 1.75, 0.028],
      ['LB-92', 'LB-96', 1.65, 0.028],
      ['LB-92', 'LB-97', 1.65, 0.028],
      // Zone 11 Grouping Diverter Signal Link
      ['CV-501', 'PK-103', 1.65, 0.028],
    ]
    for (const [srcCode, dstCode, rackY, radius] of powerLinks) {
      const src = machineMap.get(srcCode)
      const dst = machineMap.get(dstCode)
      if (!src || !dst) continue
      const p1 = getMachinePipePort(src, layoutToWorld(src.layout_x, src.layout_y))
      const p2 = getMachinePipePort(dst, layoutToWorld(dst.layout_x, dst.layout_y))
      const topY = Math.max(rackY, p1.y + 0.14, p2.y + 0.14)
      buildSmoothOrthogonalPipe(worldGroup, p1, p2, topY, radius, mats.powerBus)
    }

    // Painted Yellow Floor Shuttle Aisle Track for Electric Forklift WH-114 (WH-113 Rack <-> DP-115 Loading Bay)
    const wh = machineMap.get('WH-113')
    const dp = machineMap.get('DP-115')
    if (wh && dp) {
      const pWh = layoutToWorld(wh.layout_x, wh.layout_y)
      const pDp = layoutToWorld(dp.layout_x, dp.layout_y)
      const aisleZ = pWh.z + 2.05
      const span = Math.abs(pDp.x - pWh.x) + 1.2
      const midX = (pWh.x + pDp.x) * 0.5
      for (const dz of [-0.55, 0.55]) {
        const lane = new THREE.Mesh(CONVEYOR_UNIT_BOX, mats.safetyYellow)
        lane.scale.set(span, 0.015, 0.06)
        lane.position.set(midX, 0.018, aisleZ + dz)
        worldGroup.add(lane)
      }
      const dashes = Math.max(4, Math.round(span / 1.1))
      for (let i = 0; i < dashes; i++) {
        const dx = pWh.x - 0.3 + (i / Math.max(1, dashes - 1)) * (pDp.x - pWh.x + 0.6)
        const dash = new THREE.Mesh(CONVEYOR_UNIT_BOX, mats.safetyYellow)
        dash.scale.set(0.45, 0.014, 0.05)
        dash.position.set(dx, 0.018, aisleZ)
        worldGroup.add(dash)
      }
    }
  }

  return movers
}
