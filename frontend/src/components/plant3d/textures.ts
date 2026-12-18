import * as THREE from 'three'

export interface PlantTextureSet {
  concreteColor: THREE.CanvasTexture
  concreteRoughness: THREE.CanvasTexture
  bumpTex: THREE.CanvasTexture
  wallRibTex: THREE.CanvasTexture
  louverTex: THREE.CanvasTexture
  gaugeTex: THREE.CanvasTexture
  hmiTex: THREE.CanvasTexture
  shadowTex: THREE.CanvasTexture
  gratingTex: THREE.CanvasTexture
}

export interface SharedPBRMaterials {
  machineryBlue: THREE.MeshStandardMaterial
  machineryBlueAccent: THREE.MeshStandardMaterial
  castIron: THREE.MeshStandardMaterial
  darkSteel: THREE.MeshStandardMaterial
  stainless: THREE.MeshStandardMaterial
  galvanized: THREE.MeshStandardMaterial
  darkCavity: THREE.MeshStandardMaterial
  concretePad: THREE.MeshStandardMaterial
  plinthDark: THREE.MeshStandardMaterial
  safetyYellow: THREE.MeshStandardMaterial
  valveRed: THREE.MeshStandardMaterial
  copper: THREE.MeshStandardMaterial
  ceramic: THREE.MeshStandardMaterial
  louver: THREE.MeshStandardMaterial
  grating: THREE.MeshStandardMaterial
  glassGuard: THREE.MeshPhysicalMaterial
  hmi: THREE.MeshBasicMaterial
  gaugeFace: THREE.MeshBasicMaterial
  pipeSteel: THREE.MeshStandardMaterial
  pipeAir: THREE.MeshStandardMaterial
  cableTray: THREE.MeshStandardMaterial
  powerBus: THREE.MeshStandardMaterial
  wallPanel: THREE.MeshStandardMaterial
  contactShadow: THREE.MeshBasicMaterial
  petPlastic: THREE.MeshPhysicalMaterial
  waterFill: THREE.MeshStandardMaterial
  bottleCap: THREE.MeshStandardMaterial
  bottleLabel: THREE.MeshStandardMaterial
  shrinkFilm: THREE.MeshPhysicalMaterial
  heaterGlow: THREE.MeshBasicMaterial
  uvGlow: THREE.MeshBasicMaterial
  cartonTray: THREE.MeshStandardMaterial
}

function createConcreteTextures(): {
  color: THREE.CanvasTexture
  roughness: THREE.CanvasTexture
} {
  const size = 512
  const cCanvas = document.createElement('canvas')
  cCanvas.width = size
  cCanvas.height = size
  const cCtx = cCanvas.getContext('2d')!

  const rCanvas = document.createElement('canvas')
  rCanvas.width = size
  rCanvas.height = size
  const rCtx = rCanvas.getContext('2d')!

  cCtx.fillStyle = '#cbd5e1'
  cCtx.fillRect(0, 0, size, size)
  rCtx.fillStyle = '#b4b4b4'
  rCtx.fillRect(0, 0, size, size)

  // Multi-scale light-epoxy industrial concrete variation
  for (let i = 0; i < 45; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    const rad = 28 + Math.random() * 75
    const dark = Math.random() > 0.45
    const grad = cCtx.createRadialGradient(x, y, 4, x, y, rad)
    grad.addColorStop(0, dark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(226, 232, 240, 0.35)')
    grad.addColorStop(1, 'rgba(203, 213, 225, 0)')
    cCtx.fillStyle = grad
    cCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2)

    const rGrad = rCtx.createRadialGradient(x, y, 4, x, y, rad)
    rGrad.addColorStop(0, dark ? 'rgba(135,135,135,0.35)' : 'rgba(220,220,220,0.3)')
    rGrad.addColorStop(1, 'rgba(180,180,180,0)')
    rCtx.fillStyle = rGrad
    rCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }

  // Fine mineral aggregate speckle
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    const s = 185 + Math.floor(Math.random() * 35)
    cCtx.fillStyle = `rgb(${s}, ${s + 4}, ${s + 8})`
    cCtx.fillRect(x, y, 1.5, 1.5)
  }

  // Clean expansion-joint seams
  cCtx.strokeStyle = '#94a3b8'
  cCtx.lineWidth = 2.0
  for (let g = 0; g <= size; g += 128) {
    cCtx.beginPath()
    cCtx.moveTo(g, 0)
    cCtx.lineTo(g, size)
    cCtx.stroke()
    cCtx.beginPath()
    cCtx.moveTo(0, g)
    cCtx.lineTo(size, g)
    cCtx.stroke()
  }

  const color = new THREE.CanvasTexture(cCanvas)
  color.wrapS = THREE.RepeatWrapping
  color.wrapT = THREE.RepeatWrapping
  color.repeat.set(7, 5)
  color.colorSpace = THREE.SRGBColorSpace

  const roughness = new THREE.CanvasTexture(rCanvas)
  roughness.wrapS = THREE.RepeatWrapping
  roughness.wrapT = THREE.RepeatWrapping
  roughness.repeat.set(7, 5)

  return { color, roughness }
}

function createCastIronBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 7000; i++) {
    const v = 96 + Math.floor(Math.random() * 64)
    ctx.fillStyle = `rgb(${v},${v},${v})`
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

function createWallRibTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#dce4ee'
  ctx.fillRect(0, 0, 256, 256)
  // Light corrugated cleanroom cladding ribs
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = '#e8eef5'
    ctx.fillRect(x, 0, 7, 256)
    ctx.fillStyle = '#cbd5e1'
    ctx.fillRect(x + 7, 0, 3, 256)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(16, 2)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createGratingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#161e29'
  ctx.fillRect(0, 0, 128, 128)
  ctx.strokeStyle = '#536275'
  ctx.lineWidth = 3
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 128)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(128, i)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 2)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62)
  grad.addColorStop(0, 'rgba(0,0,0,0.82)')
  grad.addColorStop(0.58, 'rgba(0,0,0,0.42)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(canvas)
}

function createGaugeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#e8eef5'
  ctx.beginPath()
  ctx.arc(64, 64, 58, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#1f2937'
  ctx.lineWidth = 7
  ctx.stroke()
  ctx.strokeStyle = '#dc2626'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(64, 64, 42, -0.45, 0.7)
  ctx.stroke()
  ctx.strokeStyle = '#111827'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(64, 64)
  ctx.lineTo(95, 39)
  ctx.stroke()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createLouverTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#202b38'
  ctx.fillRect(0, 0, 128, 128)
  ctx.fillStyle = '#080d14'
  for (let y = 8; y < 122; y += 8) {
    ctx.fillRect(8, y, 112, 4)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createHmiPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 96
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#0b1422'
  ctx.fillRect(0, 0, 128, 96)
  ctx.strokeStyle = '#384b63'
  ctx.lineWidth = 4
  ctx.strokeRect(2, 2, 124, 92)
  ctx.fillStyle = '#22c878'
  ctx.fillRect(14, 18, 42, 8)
  ctx.fillStyle = '#23a9f2'
  ctx.fillRect(14, 34, 88, 6)
  ctx.fillRect(14, 48, 72, 6)
  ctx.fillStyle = '#f28a13'
  ctx.fillRect(14, 64, 54, 10)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function createPlantTextures(): PlantTextureSet {
  const { color: concreteColor, roughness: concreteRoughness } = createConcreteTextures()
  return {
    concreteColor,
    concreteRoughness,
    bumpTex: createCastIronBumpTexture(),
    wallRibTex: createWallRibTexture(),
    louverTex: createLouverTexture(),
    gaugeTex: createGaugeTexture(),
    hmiTex: createHmiPanelTexture(),
    shadowTex: createContactShadowTexture(),
    gratingTex: createGratingTexture(),
  }
}

export function createSharedPBRMaterials(tex: PlantTextureSet): SharedPBRMaterials {
  return {
    machineryBlue: new THREE.MeshStandardMaterial({
      color: 0x164a85,
      bumpMap: tex.bumpTex,
      bumpScale: 0.015,
      metalness: 0.48,
      roughness: 0.42,
    }),
    machineryBlueAccent: new THREE.MeshStandardMaterial({
      color: 0x1d5ca0,
      bumpMap: tex.bumpTex,
      bumpScale: 0.01,
      metalness: 0.44,
      roughness: 0.45,
    }),
    castIron: new THREE.MeshStandardMaterial({
      color: 0x26313f,
      bumpMap: tex.bumpTex,
      bumpScale: 0.025,
      metalness: 0.62,
      roughness: 0.54,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x1c2530,
      bumpMap: tex.bumpTex,
      bumpScale: 0.018,
      metalness: 0.68,
      roughness: 0.48,
    }),
    stainless: new THREE.MeshStandardMaterial({
      color: 0x9aa9b8,
      bumpMap: tex.bumpTex,
      bumpScale: 0.008,
      metalness: 0.88,
      roughness: 0.28,
    }),
    galvanized: new THREE.MeshStandardMaterial({
      color: 0x6f7e8f,
      bumpMap: tex.bumpTex,
      bumpScale: 0.014,
      metalness: 0.74,
      roughness: 0.4,
    }),
    darkCavity: new THREE.MeshStandardMaterial({
      color: 0x070c12,
      metalness: 0.25,
      roughness: 0.92,
    }),
    concretePad: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      bumpMap: tex.bumpTex,
      bumpScale: 0.022,
      metalness: 0.04,
      roughness: 0.88,
    }),
    plinthDark: new THREE.MeshStandardMaterial({
      color: 0xb4c2d3,
      bumpMap: tex.bumpTex,
      bumpScale: 0.018,
      metalness: 0.08,
      roughness: 0.82,
    }),
    safetyYellow: new THREE.MeshStandardMaterial({
      color: 0xd99414,
      metalness: 0.26,
      roughness: 0.42,
    }),
    valveRed: new THREE.MeshStandardMaterial({
      color: 0xb42828,
      metalness: 0.3,
      roughness: 0.44,
    }),
    copper: new THREE.MeshStandardMaterial({
      color: 0xb56d3b,
      metalness: 0.84,
      roughness: 0.32,
    }),
    ceramic: new THREE.MeshStandardMaterial({
      color: 0x6c4230,
      metalness: 0.15,
      roughness: 0.25,
    }),
    louver: new THREE.MeshStandardMaterial({
      map: tex.louverTex,
      metalness: 0.46,
      roughness: 0.56,
    }),
    grating: new THREE.MeshStandardMaterial({
      map: tex.gratingTex,
      metalness: 0.65,
      roughness: 0.5,
    }),
    glassGuard: new THREE.MeshPhysicalMaterial({
      color: 0x9ec5e6,
      transparent: true,
      opacity: 0.24,
      roughness: 0.12,
      metalness: 0.1,
      reflectivity: 0.7,
    }),
    petPlastic: new THREE.MeshPhysicalMaterial({
      color: 0xdcf4ff,
      transparent: true,
      opacity: 0.56,
      roughness: 0.08,
      metalness: 0.05,
      reflectivity: 0.85,
    }),
    waterFill: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.76,
      roughness: 0.1,
      metalness: 0.05,
    }),
    bottleCap: new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.34,
      metalness: 0.1,
    }),
    bottleLabel: new THREE.MeshStandardMaterial({
      color: 0x1e40af,
      roughness: 0.36,
      metalness: 0.18,
    }),
    shrinkFilm: new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.34,
      roughness: 0.14,
      metalness: 0.05,
    }),
    heaterGlow: new THREE.MeshBasicMaterial({
      color: 0xf97316,
    }),
    uvGlow: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
    }),
    cartonTray: new THREE.MeshStandardMaterial({
      color: 0x9c7b56,
      roughness: 0.86,
      metalness: 0.02,
    }),
    hmi: new THREE.MeshBasicMaterial({ map: tex.hmiTex }),
    gaugeFace: new THREE.MeshBasicMaterial({ map: tex.gaugeTex }),
    pipeSteel: new THREE.MeshStandardMaterial({
      color: 0x8d9cab,
      bumpMap: tex.bumpTex,
      bumpScale: 0.007,
      metalness: 0.84,
      roughness: 0.3,
    }),
    pipeAir: new THREE.MeshStandardMaterial({
      color: 0x6c7c8e,
      bumpMap: tex.bumpTex,
      bumpScale: 0.008,
      metalness: 0.78,
      roughness: 0.36,
    }),
    cableTray: new THREE.MeshStandardMaterial({
      color: 0x2e3a48,
      metalness: 0.72,
      roughness: 0.48,
    }),
    powerBus: new THREE.MeshStandardMaterial({
      color: 0x526173,
      metalness: 0.6,
      roughness: 0.46,
    }),
    wallPanel: new THREE.MeshStandardMaterial({
      map: tex.wallRibTex,
      metalness: 0.45,
      roughness: 0.62,
    }),
    contactShadow: new THREE.MeshBasicMaterial({
      map: tex.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.88,
    }),
  }
}

export function disposeTextureSet(tex: PlantTextureSet): void {
  Object.values(tex).forEach((t) => t.dispose())
}

export function disposeMaterials(mats: SharedPBRMaterials): void {
  Object.values(mats).forEach((m) => m.dispose())
}
