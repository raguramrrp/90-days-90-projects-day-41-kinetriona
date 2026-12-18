import * as THREE from 'three'
import type { PlantTextureSet, SharedPBRMaterials } from './textures'

function addPipeHandrail(
  parent: THREE.Object3D,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  baseY: number,
  height: number,
  mat: THREE.Material
): void {
  const start = new THREE.Vector3(x1, baseY, z1)
  const end = new THREE.Vector3(x2, baseY, z2)
  const len = start.distanceTo(end)
  if (len < 0.2) return

  const dir = new THREE.Vector3().subVectors(end, start).normalize()
  const posts = Math.max(2, Math.round(len / 2.2) + 1)

  for (let i = 0; i < posts; i++) {
    const t = i / (posts - 1)
    const px = THREE.MathUtils.lerp(x1, x2, t)
    const pz = THREE.MathUtils.lerp(z1, z2, t)
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, height, 6), mat)
    post.position.set(px, baseY + height / 2, pz)
    parent.add(post)
  }

  for (const hFrac of [0.52, 0.98]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, len, 6), mat)
    rail.position.copy(start).addScaledVector(dir, len * 0.5)
    rail.position.y = baseY + height * hFrac
    rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
    parent.add(rail)
  }
}

function addWarrenTruss(
  parent: THREE.Object3D,
  x1: number,
  x2: number,
  z: number,
  yBottom: number,
  depth: number,
  mat: THREE.Material
): void {
  const span = Math.abs(x2 - x1)
  const cx = (x1 + x2) / 2
  const yTop = yBottom + depth

  const bottomChord = new THREE.Mesh(new THREE.BoxGeometry(span, 0.14, 0.18), mat)
  bottomChord.position.set(cx, yBottom, z)
  const topChord = new THREE.Mesh(new THREE.BoxGeometry(span, 0.14, 0.18), mat)
  topChord.position.set(cx, yTop, z)
  parent.add(bottomChord, topChord)

  const bays = Math.max(6, Math.round(span / 3.2))
  const step = span / bays
  const minX = Math.min(x1, x2)
  for (let i = 0; i <= bays; i++) {
    const vx = minX + i * step
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, depth, 0.12), mat)
    strut.position.set(vx, yBottom + depth / 2, z)
    parent.add(strut)

    if (i < bays) {
      const a = new THREE.Vector3(vx, i % 2 === 0 ? yBottom : yTop, z)
      const b = new THREE.Vector3(vx + step, i % 2 === 0 ? yTop : yBottom, z)
      const d = b.distanceTo(a)
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.08, d, 0.09), mat)
      diag.position.copy(a).lerp(b, 0.5)
      diag.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(b, a).normalize())
      parent.add(diag)
    }
  }
}

export function buildFactoryArchitecture(
  scene: THREE.Scene,
  tex: PlantTextureSet,
  mats: SharedPBRMaterials
): void {
  const arch = new THREE.Group()

  // 1. Industrial Reinforced Concrete Floor Slab (72m x 46m)
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(76, 48),
    new THREE.MeshStandardMaterial({
      map: tex.concreteColor,
      roughnessMap: tex.concreteRoughness,
      roughness: 0.72,
      metalness: 0.14,
    })
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  arch.add(floor)

  // Distinct industrial floor bay aprons (Water Treatment Gallery, Packaging Hall, Utilities, Palletizing/Dispatch)
  const bayAprons = [
    { x: -1.5, z: -9.8, w: 56.0, d: 9.2 },   // ZONES 01-05 Water Intake, Pretreatment, RO, UV/Ozone, Treated Tank
    { x: -1.0, z: -0.2, w: 57.5, d: 7.4 },   // ZONES 06-11 Blow Molding -> Rinsing -> Filling -> Capping -> Labeling -> Shrink
    { x: -11.5, z: 10.6, w: 34.0, d: 7.8 },  // ZONE 15 Utilities, Cooling, Chillers & MCC/VFD/PLC Electrical
    { x: 17.5, z: 10.6, w: 22.0, d: 7.8 },   // ZONES 12-14 Palletizing, Finished Storage & Truck Loading Dispatch
  ]
  for (const bay of bayAprons) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(bay.w, 0.04, bay.d), mats.plinthDark)
    slab.position.set(bay.x, 0.02, bay.z)
    slab.receiveShadow = true
    arch.add(slab)
  }

  // Painted yellow aisle safety strips & drainage trenches
  for (const az of [-4.6, 5.2]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(58, 0.08), mats.safetyYellow)
    strip.rotation.x = -Math.PI / 2
    strip.position.set(0, 0.014, az)
    arch.add(strip)
  }
  const drainGrate = new THREE.Mesh(new THREE.BoxGeometry(54, 0.025, 0.42), mats.grating)
  drainGrate.position.set(-1.5, 0.015, -5.2)
  arch.add(drainGrate)

  // 2. Back & Side Corrugated Cladding Walls + Structural Steel H-Columns
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(76, 12.0), mats.wallPanel)
  backWall.position.set(0, 6.0, -18.5)
  backWall.receiveShadow = true
  arch.add(backWall)

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(48, 12.0), mats.wallPanel)
  leftWall.rotation.y = Math.PI / 2
  leftWall.position.set(-34.0, 6.0, 0)
  leftWall.receiveShadow = true
  arch.add(leftWall)

  // Green industrial emergency exit doors along perimeter walls
  const exitMat = new THREE.MeshBasicMaterial({ color: 0x22c878 })
  for (const [ex, ez, rotY] of [
    [-26, -18.4, 0],
    [22, -18.4, 0],
    [-33.9, 6.0, Math.PI / 2],
  ] as [number, number, number][]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.5, 0.14), mats.darkSteel)
    door.position.set(ex, 1.25, ez)
    door.rotation.y = rotY
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.24), exitMat)
    sign.position.set(ex, 2.75, ez + (rotY === 0 ? 0.09 : 0))
    sign.rotation.y = rotY
    arch.add(door, sign)
  }

  for (const gy of [3.2, 6.4, 9.2]) {
    const backGirt = new THREE.Mesh(new THREE.BoxGeometry(72, 0.16, 0.24), mats.darkSteel)
    backGirt.position.set(0, gy, -18.35)
    const leftGirt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 44), mats.darkSteel)
    leftGirt.position.set(-33.85, gy, 0)
    arch.add(backGirt, leftGirt)
  }

  for (const cx of [-33, -22, -11, 0, 11, 22, 33]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.46, 11.2, 0.46), mats.darkSteel)
    col.position.set(cx, 5.6, -18.2)
    col.castShadow = true
    arch.add(col)
  }
  for (const cz of [-10, 0, 10]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.46, 11.2, 0.46), mats.darkSteel)
    col.position.set(-33.6, 5.6, cz)
    arch.add(col)
  }

  // 3. Overhead Warren Steel Roof Trusses & Suspended High-Bay Lighting
  addWarrenTruss(arch, -33, 33, -15.5, 7.6, 1.25, mats.darkSteel)
  addWarrenTruss(arch, -33, 33, -5.2, 7.8, 1.25, mats.darkSteel)
  addWarrenTruss(arch, -33, 33, 5.2, 7.8, 1.25, mats.darkSteel)

  const lightEmissive = new THREE.MeshBasicMaterial({ color: 0xffe9c8 })
  for (const lz of [-10.0, 0.0, 10.0]) {
    for (const lx of [-24, -12, 0, 12, 24]) {
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.44), mats.darkSteel)
      fixture.position.set(lx, 7.35, lz)
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.3), lightEmissive)
      lens.rotation.x = Math.PI / 2
      lens.position.set(lx, 7.27, lz)
      arch.add(fixture, lens)
    }
  }

  // 4. Overhead Utility Pipe Bridge & Main Cable Tray Backbone + Grounded H-Frames
  for (const [py, pr, pMat] of [
    [5.8, 0.24, mats.galvanized],
    [4.95, 0.16, mats.pipeSteel],
    [4.3, 0.13, mats.pipeAir],
    [3.75, 0.12, mats.powerBus],
  ] as [number, number, THREE.Material][]) {
    const rackPipe = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 60.0, 12), pMat)
    rackPipe.rotation.z = Math.PI / 2
    rackPipe.position.set(-1.5, py, -15.2)
    arch.add(rackPipe)
  }
  for (const bx of [-24, -8, 8, 24]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.0, 0.18), mats.darkSteel)
    post.position.set(bx, 3.0, -15.2)
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.9), mats.darkSteel)
    cross.position.set(bx, 3.65, -15.2)
    arch.add(post, cross)
  }

  // Water-treatment elevated catwalk & walkway safety handrails
  const waterCatwalk = new THREE.Mesh(new THREE.BoxGeometry(26.0, 0.12, 1.4), mats.grating)
  waterCatwalk.position.set(-12.0, 2.55, -13.2)
  arch.add(waterCatwalk)
  addPipeHandrail(arch, -25.0, -12.55, 1.0, -12.55, 2.61, 0.88, mats.safetyYellow)
  addPipeHandrail(arch, -28.0, 5.2, -5.0, 5.2, 0.02, 0.88, mats.safetyYellow)
  addPipeHandrail(arch, 6.0, 5.2, 26.0, 5.2, 0.02, 0.88, mats.safetyYellow)

  scene.add(arch)
}
