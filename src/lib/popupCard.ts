// The pop-up card: a folded card on a table that opens flat, with the friends' stamps and names standing in rows in front
// of Mount Fuji. Drawn with three.js, which is why this file is only ever loaded with import() (PopupCard.tsx).
// The card is built in code once: two pages hinged on a spine, and flat cut-outs that stand up as it opens. What differs
// per post is drawn onto textures here (names, the cover's words, the words on the page).
import * as THREE from 'three'
import { STICKER_ART } from './shared'

export type CardFriend = { name: string; sticker: string }
export type CardData = {
  /** The post's name, on the cover. */
  title: string
  /** For whom the letters are: on the page inside. Empty: left out. */
  owner: string
  friends: CardFriend[]
  /** Letters in the post (it can be more than the friends standing). */
  count: number
  /** Words the owner chose from the letters, on paper slips. Empty before New Year. */
  lines: string[]
  /** Before New Year the card opens only part of the way and a seal lies on the page. */
  sealed: boolean
  /** 特別版カード: a gold mark on the cover. */
  special?: boolean
  /** A special card whose words are not chosen yet: empty slips stand where they will go. */
  slots?: boolean
}
export type CardHandle = {
  toggle: () => void
  /** The friend standing at `who` hops, as when tapped; -1: all of them, one after the other. */
  hop: (who: number) => void
  /** The card as it stands now, as a tall picture (1080 × 1920) with the site's name under it. */
  picture: () => Promise<Blob>
  dispose: () => void
}
/** What the card tells the page: it is ready, it was opened or closed, it lies fully open, a friend's piece was tapped. */
export type CardEvents = { ready?: () => void; opened?: () => void; turned?: (open: boolean) => void; friend?: (index: number) => void }

// One page is W wide and D deep; the open card is 2W × D with its spine on the z axis.
const W = 1
const D = 1.48
const TH = 0.014
const ROW = 5
const ROWS = 2
// Every word on the card is in a marker hand, as the pictures are in crayon. The font has one weight.
const FONT = '"Yusei Magic", "Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif'

const art = (name: string) => `/popup/${name}.webp`
/** A stamp's picture: several stored values share one (a 記念切手 and its plain stamp, an emoji of older letters). */
const fileOf = (id: string) => STICKER_ART[id]?.file ?? id
const stamp = (id: string) => `/stickers/hd/${fileOf(id)}.webp`

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const img = new Image()
    img.onload = () => done(img)
    img.onerror = () => done(null)
    img.src = src
  })
}
/** The first of these pictures that loads. */
async function firstImage(...srcs: string[]) {
  for (const s of srcs) {
    const img = await loadImage(s)
    if (img) return img
  }
  return null
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

/** A picture as a die-cut sticker: the white edge a pair of scissors leaves around it. */
function dieCut(img: HTMLImageElement, size: number, edge: number) {
  const scale = Math.min((size - edge * 2) / img.width, (size - edge * 2) / img.height)
  const w = img.width * scale, h = img.height * scale
  const [white, wx] = canvas(size, size)
  wx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
  wx.globalCompositeOperation = 'source-in'
  wx.fillStyle = '#fffdf8'
  wx.fillRect(0, 0, size, size)
  const [out, ox] = canvas(size, size)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    ox.drawImage(white, Math.cos(a) * edge, Math.sin(a) * edge)
  }
  ox.drawImage(white, 0, 0)
  ox.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
  return out
}

function roundRect(x: CanvasRenderingContext2D, l: number, t: number, w: number, h: number, r: number) {
  x.beginPath()
  x.moveTo(l + r, t)
  x.arcTo(l + w, t, l + w, t + h, r)
  x.arcTo(l + w, t + h, l, t + h, r)
  x.arcTo(l, t + h, l, t, r)
  x.arcTo(l, t, l + w, t, r)
  x.closePath()
}

/** Text no wider than `max`, by making it smaller. */
function fit(x: CanvasRenderingContext2D, text: string, _weight: number, size: number, max: number) {
  let s = size
  do { x.font = `400 ${s}px ${FONT}` } while (x.measureText(text).width > max && (s -= 2) > 12)
  return s
}

/** A friend standing: their stamp, and their name on a tag under it. 512 × 720. */
function standee(img: HTMLImageElement | null, name: string) {
  const [c, x] = canvas(512, 720)
  if (img) x.drawImage(dieCut(img, 512, 18), 0, 0)
  // The stalk that joins the stamp and the tag, so the piece is one cut-out.
  x.fillStyle = '#fffdf8'
  x.fillRect(206, 440, 100, 120)
  roundRect(x, 26, 520, 460, 170, 44)
  x.fill()
  roundRect(x, 44, 538, 424, 134, 30)
  x.fillStyle = '#c2421f'
  x.fill()
  x.fillStyle = '#fffdf8'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  fit(x, name, 900, 84, 380)
  x.fillText(name, 256, 608)
  return c
}

/** The inside of the open card, both pages: 2000 × 1480. The pieces stand on its far half; the words are on the near one. */
function insideSheet(d: CardData, paper: HTMLImageElement | null) {
  const [c, x] = canvas(2000, 1480)
  x.fillStyle = '#fbf3df'
  x.fillRect(0, 0, 2000, 1480)
  if (paper) {
    x.globalAlpha = 0.6
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) x.drawImage(paper, i * 1000, j * 1000, 1000, 1000)
    x.globalAlpha = 1
  }
  // A scalloped vermilion edge.
  x.fillStyle = '#dd5530'
  x.fillRect(0, 0, 2000, 44); x.fillRect(0, 1436, 2000, 44); x.fillRect(0, 0, 44, 1480); x.fillRect(1956, 0, 44, 1480)
  x.fillStyle = '#fbf3df'
  for (let i = 0; i <= 2000; i += 80) { x.beginPath(); x.arc(i, 44, 26, 0, Math.PI * 2); x.arc(i, 1436, 26, 0, Math.PI * 2); x.fill() }
  for (let j = 0; j <= 1480; j += 80) { x.beginPath(); x.arc(44, j, 26, 0, Math.PI * 2); x.arc(1956, j, 26, 0, Math.PI * 2); x.fill() }
  x.strokeStyle = '#ebb84a'
  x.lineWidth = 6
  x.strokeRect(84, 84, 1832, 1312)
  // The spine's crease.
  const g = x.createLinearGradient(960, 0, 1040, 0)
  g.addColorStop(0, 'rgba(120,90,40,0)'); g.addColorStop(0.5, 'rgba(120,90,40,0.22)'); g.addColorStop(1, 'rgba(120,90,40,0)')
  x.fillStyle = g
  x.fillRect(960, 0, 80, 1480)

  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillStyle = '#c2421f'
  // A special card keeps room for its words before they are chosen: empty slips where they will go.
  const waiting = !!d.slots && d.lines.length === 0
  const wordy = waiting || (!d.sealed && d.lines.length > 0)
  x.font = `400 ${wordy ? 120 : 150}px ${FONT}`
  x.fillText('あけましておめでとう', 1000, wordy ? 1010 : 1060)
  x.fillStyle = '#1f2433'
  const to = d.owner ? `${d.owner}へ　みんなより` : 'みんなより'
  fit(x, to, 700, wordy ? 60 : 84, 1500)
  x.fillText(to, 1000, wordy ? 1112 : 1200)
  if (waiting) {
    const sw = 580, gap = 36, left = 1000 - (3 * sw + 2 * gap) / 2
    for (let i = 0; i < 3; i++) {
      x.save()
      x.translate(left + i * (sw + gap) + sw / 2, 1262)
      x.rotate((i - 1) * 0.03)
      roundRect(x, -sw / 2, -78, sw, 156, 16)
      x.fillStyle = 'rgba(255,253,248,0.7)'
      x.fill()
      x.setLineDash([18, 14])
      x.strokeStyle = '#ebb84a'; x.lineWidth = 5; x.stroke()
      x.setLineDash([])
      x.fillStyle = '#a07a2a'
      x.font = `400 46px ${FONT}`
      x.fillText(i === 1 ? '元旦にえらぶ言葉' : 'ひとこと', 0, 2)
      x.restore()
    }
    x.fillStyle = '#595e6e'
    x.font = `400 44px ${FONT}`
    x.fillText(d.sealed ? `${d.count}通の年賀状は、1月1日0時に開きます` : '年賀状からえらんだ言葉が、ここにのります', 1000, 1408)
  } else if (d.sealed) {
    x.fillStyle = '#595e6e'
    x.font = `400 58px ${FONT}`
    x.fillText(`${d.count}通の年賀状は、1月1日0時に開きます`, 1000, 1300)
  } else if (d.lines.length) {
    // The chosen words, each on a slip.
    const n = Math.min(d.lines.length, 3)
    const sw = 580, gap = 36, left = 1000 - (n * sw + (n - 1) * gap) / 2
    for (let i = 0; i < n; i++) {
      const l = left + i * (sw + gap)
      x.save()
      x.translate(l + sw / 2, 1272)
      x.rotate((i - (n - 1) / 2) * 0.03)
      roundRect(x, -sw / 2, -84, sw, 168, 16)
      x.fillStyle = '#fffdf8'
      x.shadowColor = 'rgba(80,50,10,0.25)'; x.shadowBlur = 14; x.shadowOffsetY = 5
      x.fill()
      x.shadowColor = 'transparent'
      x.strokeStyle = '#ebb84a'; x.lineWidth = 4; x.stroke()
      x.fillStyle = '#1f2433'
      // Up to two lines of large letters: a slip is read on a phone held at arm's length.
      const text = d.lines[i]
      x.font = `400 58px ${FONT}`
      if (x.measureText(text).width <= sw - 50) x.fillText(text, 0, 2)
      else {
        // Break after a comma or stop when one is near the middle, and never just before one.
        const mid = Math.ceil(text.length / 2)
        const stops = [...text].map((ch, k) => ('、。！？!?,. 　'.includes(ch) ? k + 1 : 0)).filter((k) => k > 2 && k < text.length - 2)
        let cut = stops.sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid))[0] ?? mid
        if (Math.abs(cut - mid) > 4) cut = mid
        while (cut < text.length - 1 && '、。！？!?,.ーっゃゅょ'.includes(text[cut])) cut++
        const two = [text.slice(0, cut), text.slice(cut)]
        fit(x, two[0].length >= two[1].length ? two[0] : two[1], 700, 58, sw - 50)
        x.fillText(two[0], 0, -34)
        x.fillText(two[1], 0, 38)
      }
      x.restore()
    }
  }
  return c
}

/** The cover, 1000 × 1480: the art when there is one, the words always. */
function coverFace(d: CardData, img: HTMLImageElement | null) {
  const [c, x] = canvas(1000, 1480)
  if (img) x.drawImage(img, 0, 0, 1000, 1480)
  else {
    x.fillStyle = '#d24a2a'
    x.fillRect(0, 0, 1000, 1480)
    x.strokeStyle = 'rgba(246,217,138,0.35)'
    x.lineWidth = 3
    for (let j = 0; j < 22; j++) for (let i = 0; i < 12; i++) {
      x.beginPath(); x.arc(i * 100 + (j % 2) * 50, j * 70 + 70, 50, Math.PI, 0); x.stroke()
    }
    roundRect(x, 340, 300, 320, 760, 18)
    x.fillStyle = '#fbf3df'
    x.fill()
    x.strokeStyle = '#ebb84a'; x.lineWidth = 8; x.stroke()
  }
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  if (img) {
    // The drawn cover keeps its upper third clear for the words.
    x.fillStyle = '#fbf1dc'
    x.font = `400 150px ${FONT}`
    x.fillText('謹賀新年', 500, 215)
    fit(x, d.title, 900, 68, 860)
    x.fillText(d.title, 500, 365)
    x.fillStyle = '#f2c35a'
    x.font = `400 46px ${FONT}`
    x.fillText(`2027年 元旦　年賀状 ${d.count}通`, 500, 455)
    if (d.special) {
      // A gold seal in the corner.
      x.save()
      x.translate(888, 112)
      x.rotate(0.2)
      x.fillStyle = '#f2c35a'
      x.beginPath()
      for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, r = i % 2 ? 78 : 88; x.lineTo(Math.cos(a) * r, Math.sin(a) * r) }
      x.closePath(); x.fill()
      x.strokeStyle = '#a8431f'; x.lineWidth = 3
      x.beginPath(); x.arc(0, 0, 66, 0, Math.PI * 2); x.stroke()
      x.fillStyle = '#8f2d12'
      x.font = `400 40px ${FONT}`
      x.fillText('特別版', 0, 2)
      x.restore()
    }
    return c
  }
  x.fillStyle = '#c2421f'
  x.font = `400 150px ${FONT}`
  ;[...'謹賀新年'].forEach((ch, i) => x.fillText(ch, 500, 420 + i * 172))
  x.fillStyle = '#fffdf8'
  x.shadowColor = 'rgba(90,20,0,0.5)'; x.shadowBlur = 12
  fit(x, d.title, 900, 76, 880)
  x.fillText(d.title, 500, 1200)
  x.fillStyle = '#f6d98a'
  x.font = `400 52px ${FONT}`
  x.fillText(`2027年 元旦　年賀状 ${d.count}通`, 500, 1300)
  return c
}

function sealPiece() {
  const [c, x] = canvas(256, 256)
  x.beginPath(); x.arc(128, 128, 112, 0, Math.PI * 2)
  x.fillStyle = '#c2421f'; x.fill()
  x.strokeStyle = '#f6d98a'; x.lineWidth = 8; x.stroke()
  x.fillStyle = '#fffdf8'
  x.font = `400 150px ${FONT}`
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillText('封', 128, 136)
  return c
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const inOut = (v: number) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2)
const outBack = (v: number) => 1 + 2.2 * Math.pow(v - 1, 3) + 1.2 * Math.pow(v - 1, 2)

export async function mountCard(el: HTMLElement, d: CardData, on: CardEvents = {}): Promise<CardHandle> {
  // The font comes in pieces by script: ask for every letter the card will draw before drawing it.
  const words = ['謹賀新年あけましておめでとうへみんなより通の年賀状は月日時に開きます元旦封0123456789', d.title, d.owner ?? '', ...d.lines, ...d.friends.map((f) => f.name)].join('')
  try {
    await import('@fontsource/yusei-magic/400.css')
    await document.fonts.load(`400 40px ${FONT}`, words)
  } catch {}

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  // Pieces are cut at the turning page, as paper folded inside a card is: nothing shows through it.
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  el.appendChild(renderer.domElement)
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab'

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#efe3cd')
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50)

  scene.add(new THREE.HemisphereLight('#fff6e6', '#cdb893', 1.5))
  const sun = new THREE.DirectionalLight('#fff1d6', 2.6)
  sun.position.set(-2.6, 5.2, 3.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 14 })
  sun.shadow.bias = -0.0006
  sun.shadow.radius = 5
  scene.add(sun)

  const aniso = renderer.capabilities.getMaxAnisotropy()
  const tex = (src: TexImageSource & { width: number; height: number }) => {
    const t = src instanceof HTMLCanvasElement ? new THREE.CanvasTexture(src) : new THREE.Texture(src as HTMLImageElement)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = aniso
    t.needsUpdate = true
    return t
  }

  const stickerIds = [...new Set(d.friends.slice(0, ROW * ROWS).map((f) => f.sticker))]
  const [table, paper, cover, backdrop, pine, ume, kado, sheep, ...stamps] = await Promise.all([
    loadImage(art('table')), loadImage(art('paper-inside')), loadImage(art('cover')),
    firstImage(art('backdrop-fuji'), stamp('hatsuhinode')),
    firstImage(art('pine'), stamp('matsu')), firstImage(art('ume'), stamp('ume')),
    firstImage(art('kadomatsu'), stamp('kadomatsu')), firstImage(art('hitsuji'), stamp('hitsuji')),
    // A stamp drawn by hand for the card, where there is one.
    ...stickerIds.map((s) => firstImage(art(`st-${fileOf(s)}`), stamp(s))),
  ])
  const stampOf = new Map(stickerIds.map((s, i) => [s, stamps[i]]))

  // The table.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.MeshStandardMaterial({ color: table ? '#ffffff' : '#eadcc3', roughness: 0.95 }),
  )
  if (table) {
    const t = tex(table)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(32, 32)
    ;(ground.material as THREE.MeshStandardMaterial).map = t
  }
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -TH - 0.001
  ground.receiveShadow = true
  scene.add(ground)

  const card = new THREE.Group()
  scene.add(card)

  const edge = new THREE.MeshStandardMaterial({ color: '#f3e7cf', roughness: 0.9 })
  const inside = insideSheet(d, paper)
  const half = (right: boolean) => {
    const t = tex(inside)
    t.repeat.set(0.5, 1)
    t.offset.x = right ? 0.5 : 0
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 })
  }
  const coverTex = tex(coverFace(d, cover))
  // The cover is the left page's under side, seen once that page lies folded over the right one: turned half round.
  coverTex.center.set(0.5, 0.5)
  coverTex.rotation = Math.PI
  const coverMat = new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.7 })
  const backMat = new THREE.MeshStandardMaterial({ color: '#d24a2a', roughness: 0.8 })

  const page = new THREE.BoxGeometry(W, TH, D)
  const right = new THREE.Mesh(page, [edge, edge, half(true), backMat, edge, edge])
  right.position.set(W / 2, -TH / 2, 0)
  right.receiveShadow = right.castShadow = true
  card.add(right)
  const hinge = new THREE.Group()
  const left = new THREE.Mesh(page, [edge, edge, half(false), coverMat, edge, edge])
  left.position.set(-W / 2, -TH / 2, 0)
  left.receiveShadow = left.castShadow = true
  hinge.add(left)
  card.add(hinge)

  // The pieces: each stands on its foot and lies flat on the page until the card opens. `at` is when in the opening it rises.
  type Move = 'hop' | 'sway' | 'spin' | 'sun'
  const pieces: { g: THREE.Group; m: THREE.Mesh; at: number; move: Move; who: number; ry: number; tapped: number }[] = []
  // The side of the turning page the pieces are on. Set in pose().
  const fold = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  function piece(src: HTMLCanvasElement | HTMLImageElement, w: number, x: number, z: number, at: number, lift = 0, move: Move = 'hop', who = -1) {
    const h = (w * src.height) / src.width
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex(src), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, clippingPlanes: [fold], clipShadows: true }),
    )
    m.position.y = h / 2
    m.castShadow = m.receiveShadow = true
    const g = new THREE.Group()
    // Each piece a hair above the last one, so that two lying on the page do not flicker; its foot is on its step.
    g.position.set(x, 0.001 + pieces.length * 0.0004 + lift, z)
    g.add(m)
    g.visible = false
    card.add(g)
    pieces.push({ g, m, at, move, who, ry: 0, tapped: -1e9 })
    return g
  }
  const cut = (img: HTMLImageElement | null, size = 768, edgePx = 14) => (img ? dieCut(img, size, edgePx) : null)

  const far = cut(backdrop, 1024, 12)
  if (far) piece(far, 1.9, 0, -0.56, 0.3, 0, 'sun')
  const pineC = cut(pine), umeC = cut(ume), kadoC = cut(kado), sheepC = cut(sheep)
  if (pineC) piece(pineC, 0.62, -0.6, -0.46, 0.36, 0, 'sway')
  if (umeC) piece(umeC, 0.56, 0.62, -0.46, 0.36, 0, 'sway')
  if (kadoC) { piece(kadoC, 0.34, -0.84, -0.3, 0.44, 0, 'sway'); piece(kadoC, 0.34, 0.84, -0.3, 0.44, 0, 'sway') }

  const standing = d.friends.slice(0, ROW * ROWS)
  const rows = Math.ceil(standing.length / ROW)
  // With few friends the year's sheep stands among them; with many it gives up its place.
  if (sheepC && rows < 2) piece(sheepC, 0.46, 0, -0.22, 0.4, 0, 'spin')
  // Rows stand on paper steps, each higher than the one before it and its friends between those in front, so that a
  // name at the back is read over the heads of the front row.
  const steps: THREE.Mesh[] = []
  const GAP = 0.22, RISE = 0.27
  const stepFace = new THREE.MeshStandardMaterial({ color: '#dd5530', roughness: 0.85, clippingPlanes: [fold], clipShadows: true })
  const stepEdge = new THREE.MeshStandardMaterial({ color: '#f3e7cf', roughness: 0.9, clippingPlanes: [fold], clipShadows: true })
  for (let r = 0; r < rows; r++) {
    const inRow = standing.slice(r * ROW, (r + 1) * ROW)
    const z = 0.14 - r * GAP
    if (r) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(ROW * 0.37 + 0.12, r * RISE, GAP), [stepEdge, stepEdge, stepEdge, stepEdge, stepFace, stepEdge])
      st.geometry.translate(0, (r * RISE) / 2, 0)
      st.position.set(0, 0.001, z - GAP / 2 + 0.03)
      st.castShadow = st.receiveShadow = true
      st.visible = false
      card.add(st)
      steps.push(st)
    }
    inRow.forEach((f, i) => {
      const x = (i - (inRow.length - 1) / 2) * 0.37 + (r % 2 && inRow.length < ROW ? 0 : r % 2 ? 0.05 : 0)
      const g = piece(standee(stampOf.get(f.sticker) ?? null, f.name), 0.3, x, z, (r ? 0.56 : 0.62) + i * 0.012, r * RISE, 'hop', r * ROW + i)
      pieces[pieces.length - 1].ry = g.rotation.y = (i - (inRow.length - 1) / 2) * -0.05
    })
  }
  let seal: THREE.Mesh | null = null
  if (d.sealed) {
    seal = new THREE.Mesh(new THREE.CircleGeometry(0.13, 48), new THREE.MeshStandardMaterial({ map: tex(sealPiece()), transparent: true, roughness: 0.6 }))
    seal.rotation.x = -Math.PI / 2
    // In the corner, like a stamp pressed over the edge of the words, not on them.
    seal.position.set(0.74, 0.004, 0.5)
    seal.rotation.z = -0.2
    seal.visible = false
    card.add(seal)
  }

  // Gold paper that falls once the card is open.
  const flakes: { m: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3; rest: number }[] = []
  const flakeGeo = new THREE.PlaneGeometry(0.035, 0.022)
  const flakeMats = ['#ebb84a', '#f6d98a', '#dd5530', '#fffdf8'].map((c) => new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, metalness: 0.3, roughness: 0.4 }))
  function throwFlakes(n = 90) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(flakeGeo, flakeMats[i % flakeMats.length])
      m.position.set((Math.random() - 0.5) * 2.6, 1.6 + Math.random() * 1.4, (Math.random() - 0.5) * 1.8)
      m.castShadow = true
      scene.add(m)
      flakes.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 0.3, -0.5 - Math.random() * 0.5, (Math.random() - 0.5) * 0.3), spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6), rest: 0.003 + Math.random() * 0.004 })
    }
  }

  // How far the card is open: 0 folded, 1 flat.
  const full = 1
  let t = 0, goal = 0, from = 0, began = 0, thrown = false
  function pose() {
    const now = performance.now()
    const e = inOut(t)
    // Folded, the cover rests a little open, as a card of stiff paper does.
    hinge.rotation.z = -(Math.PI - 0.07) * (1 - e)
    card.position.x = -W / 2 * (1 - e)
    const a = hinge.rotation.z
    fold.normal.set(-Math.sin(a), Math.cos(a), 0)
    fold.constant = -fold.normal.x * card.position.x - 0.0005
    for (const p of pieces) {
      const v = clamp01((e - p.at) / (full - p.at || 1) / 0.75)
      p.g.visible = v > 0
      const up = outBack(v)
      p.g.rotation.x = (Math.PI / 2) * (1 - up)
      p.g.scale.setScalar(0.55 + 0.45 * Math.min(1, up))
      // A tapped piece answers: a friend hops, a tree sways, the sheep turns round, the sun swells.
      const k = (now - p.tapped) / 900
      let hop = 0, lean = 0, turn = 0, swell = 1
      if (k >= 0 && k < 1) {
        const fade = 1 - k
        if (p.move === 'sway') lean = Math.sin(k * Math.PI * 5) * fade * 0.2
        else if (p.move === 'spin') { hop = Math.sin(k * Math.PI) * 0.16; turn = k * Math.PI * 2 }
        else if (p.move === 'sun') { swell = 1 + Math.sin(k * Math.PI) * 0.07; lean = Math.sin(k * Math.PI * 3) * fade * 0.03 }
        else { hop = Math.abs(Math.sin(k * Math.PI * 2)) * fade * 0.13; lean = Math.sin(k * Math.PI * 4) * fade * 0.12 }
      }
      p.m.position.y = (p.m.geometry as THREE.PlaneGeometry).parameters.height / 2 + hop
      p.m.scale.setScalar(swell)
      p.g.rotation.z = lean
      p.g.rotation.y = p.ry + turn
    }
    for (const st of steps) {
      const v = clamp01((e - 0.34) / 0.2)
      st.visible = v > 0
      st.scale.y = Math.max(0.001, v)
    }
    if (seal) seal.visible = e > 0.6
  }

  // The eye: around the card with a drag.
  let az = 0, elv = 0.62, dist = 5, shut = 3
  function size(_?: unknown, __?: unknown, w = el.clientWidth || 1, h = el.clientHeight || 1) {
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    // Upright (a phone), the open card runs from edge to edge: its width is all the room there is.
    dist = Math.max((camera.aspect < 1 ? 1.1 : 1.35) / (tan * camera.aspect), 4.3)
    // Folded, the whole cover is in view.
    shut = 0.6 * Math.max(1.35 / (tan * camera.aspect), 4.3)
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(size)
  ro.observe(el)
  size()

  let drag: { x: number; y: number; az: number; elv: number; moved: boolean } | null = null
  let idle = 0
  const dom = renderer.domElement
  const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, az, elv, moved: false }; dom.setPointerCapture(e.pointerId); dom.style.cursor = 'grabbing' }
  const move = (e: PointerEvent) => {
    if (!drag) return
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true
    az = Math.min(1.1, Math.max(-1.1, drag.az - dx * 0.006))
    elv = Math.min(1.25, Math.max(0.34, drag.elv + dy * 0.005))
    idle = 0
  }
  const toggle = () => {
    from = t
    goal = goal ? 0 : full
    began = performance.now()
    on.turned?.(goal > 0)
  }
  // A tap opens the folded card. On the open one it is for the piece under the finger; the page's button folds it.
  const ray = new THREE.Raycaster()
  function tap(cx: number, cy: number) {
    if (!goal) return toggle()
    if (t < full) return
    const r = dom.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera)
    const hit = ray.intersectObjects(pieces.map((p) => p.m), false)[0]
    const p = hit && pieces.find((q) => q.m === hit.object)
    if (!p) return
    p.tapped = performance.now()
    if (p.move === 'sun' && !d.sealed) throwFlakes(30)
    if (p.who >= 0) on.friend?.(p.who)
  }
  const up = (e: PointerEvent) => {
    if (drag && !drag.moved && e.type === 'pointerup') tap(e.clientX, e.clientY)
    drag = null
    dom.style.cursor = 'grab'
  }
  dom.addEventListener('pointerdown', down)
  dom.addEventListener('pointermove', move)
  dom.addEventListener('pointerup', up)
  dom.addEventListener('pointercancel', up)

  let raf = 0, last = performance.now(), gone = false
  const target = new THREE.Vector3(0, 0.36, -0.08)
  function frame(now: number) {
    if (gone) return
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (t !== goal) {
      const k = clamp01((now - began) / 1900)
      t = from + (goal - from) * k
      if (k >= 1) {
        t = goal
        if (goal && !thrown && !d.sealed) { thrown = true; throwFlakes() }
        if (goal) on.opened?.()
      }
    }
    pose()
    for (const f of flakes) {
      if (f.m.position.y <= f.rest) continue
      f.m.position.addScaledVector(f.v, dt)
      f.m.position.x += Math.sin(now / 300 + f.spin.x) * dt * 0.15
      f.m.rotation.x += f.spin.x * dt; f.m.rotation.y += f.spin.y * dt; f.m.rotation.z += f.spin.z * dt
      if (f.m.position.y <= f.rest) { f.m.position.y = f.rest; f.m.rotation.set(-Math.PI / 2, 0, f.spin.z) }
    }
    // Left alone, the eye drifts a little from side to side.
    idle += dt
    const sway = !drag && idle > 1.5 ? Math.sin(now / 2600) * 0.1 * Math.min(1, (idle - 1.5) / 2) : 0
    view(sway)
  }
  function view(sway: number) {
    // Folded, the card is looked at from higher up; open, from where the pieces are seen from the front.
    const e = inOut(t)
    const el2 = elv + (1 - e) * 0.35
    // Folded, the cover fills the view and is seen a little from the side.
    const a = az + sway + (1 - e) * 0.22
    const far = shut + (dist - shut) * e
    const look = new THREE.Vector3(target.x, target.y * e, target.z * e)
    camera.position.set(look.x + Math.sin(a) * Math.cos(el2) * far, look.y + Math.sin(el2) * far, look.z + Math.cos(a) * Math.cos(el2) * far)
    camera.lookAt(look)
    renderer.render(scene, camera)
  }
  pose()
  raf = requestAnimationFrame(frame)
  on.ready?.()

  return {
    toggle,
    hop(who) {
      const now = performance.now()
      for (const p of pieces) if (p.who >= 0 && (who < 0 || p.who === who)) p.tapped = who < 0 ? now + p.who * 70 : now
    },
    async picture() {
      const w = 1080, h = 1920
      const ratio = renderer.getPixelRatio()
      renderer.setPixelRatio(1)
      size(0, 0, w, h)
      // Always from the front, wherever the card has been turned to.
      const turned = [az, elv]
      az = 0; elv = 0.62
      view(0)
      ;[az, elv] = turned
      const [c, x] = canvas(w, h)
      x.drawImage(dom, 0, 0, w, h)
      renderer.setPixelRatio(ratio)
      size()
      view(0)
      x.textAlign = 'center'
      x.textBaseline = 'middle'
      x.fillStyle = '#c2421f'
      fit(x, d.title, 400, 76, 920)
      x.fillText(d.title, w / 2, 190)
      x.fillStyle = '#6b5a3c'
      x.font = `400 44px ${FONT}`
      x.fillText(`2027年 元旦　年賀状 ${d.count}通`, w / 2, 280)
      x.fillStyle = '#1f2433'
      x.font = `400 46px ${FONT}`
      x.fillText('あけおめポスト　akeomepost.com', w / 2, h - 130)
      return new Promise<Blob>((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('no picture'))), 'image/png'))
    },
    dispose() {
      gone = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      dom.removeEventListener('pointerdown', down)
      dom.removeEventListener('pointermove', move)
      dom.removeEventListener('pointerup', up)
      dom.removeEventListener('pointercancel', up)
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        m.geometry.dispose()
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
          ;(mat as THREE.MeshStandardMaterial).map?.dispose()
          mat.dispose()
        }
      })
      renderer.dispose()
      dom.remove()
    },
  }
}
