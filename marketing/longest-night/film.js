// 「いちばん長い夜」: every frame is a pure function of the frame number.
// window.FILM.renderFrame(f) draws frame f; render.mjs captures it.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import {
  FPS, W, H, T, FRAMES, STRIKES, strikeCount, kanji, PLACES, CUES,
  clamp, ramp, smooth, smoother, lerp, roomTime, snowTime,
} from '/timing.js'

// ---------------------------------------------------------------- utilities
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const C = {
  ai: '#22355e', ai2: '#1a2848', ai3: '#2e4577', deep: '#121c37', night: '#0b1228',
  shu: '#dd5530', shu2: '#c2421f', shuE: '#8a2b12',
  kin: '#ebb84a', kin2: '#f6d98a', washi: '#f6f1e7', paper: '#fffdf8', ink: '#1f2433',
}
const MINCHO = "'Shippori Mincho', serif"
const MARU = "'Zen Maru Gothic', sans-serif"

const scene = new THREE.Scene()
const FOV = 35
const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 400)
const VH = 2 * Math.tan((FOV * Math.PI) / 360) // visible height per unit of depth

function tex(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  draw(g, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
function plane(map, w, h, x, y, z, o = {}) {
  const m = new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, depthTest: false,
    opacity: o.opacity ?? 1,
    blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    color: new THREE.Color(o.color ?? 0xffffff),
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m)
  mesh.position.set(x, y, z)
  ;(o.parent ?? scene).add(mesh)
  return mesh
}
// Cut-paper shadow under whatever is drawn next.
function shadow(g, blur = 16, oy = 8, a = 0.5) {
  g.shadowColor = `rgba(2,4,14,${a})`
  g.shadowBlur = blur
  g.shadowOffsetY = oy
  g.shadowOffsetX = 0
}
function noShadow(g) {
  g.shadowColor = 'transparent'
  g.shadowBlur = 0
  g.shadowOffsetY = 0
}
function rr(g, x, y, w, h, r) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}
function speckle(g, w, h, n, color, r, seed) {
  const R = rng(seed)
  g.fillStyle = color
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.25 + R() * 0.5
    g.fillRect(R() * w, R() * h, 1 + R() * r * 3, 1 + R() * r)
  }
  g.globalAlpha = 1
}
const glowTex = tex(256, 256, (g) => {
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.35, 'rgba(255,255,255,.42)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 256, 256)
})
const ringTex = tex(256, 256, (g) => {
  g.strokeStyle = '#fff'
  g.lineWidth = 5
  g.shadowColor = '#fff'
  g.shadowBlur = 14
  g.beginPath()
  g.arc(128, 128, 104, 0, 7)
  g.stroke()
})
function loadImg(src) {
  return new Promise((ok, no) => {
    const i = new Image()
    i.onload = () => ok(i)
    i.onerror = no
    i.src = src
  })
}

// Things whose colour moves from night to dawn.
const tints = []
function tint(mesh, night, day = '#ffffff') {
  tints.push({ m: mesh.material, n: new THREE.Color(night), d: new THREE.Color(day) })
  mesh.material.color.set(night)
  return mesh
}

// ---------------------------------------------------------------------- sky
const sky = new THREE.Mesh(
  new THREE.PlaneGeometry(70, 100),
  new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: { uDawn: { value: 0 }, uBlack: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      uniform float uDawn, uBlack; varying vec2 vUv;
      vec3 L(vec3 c){ return pow(c, vec3(2.2)); }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        float y = vUv.y;
        vec3 n = mix(L(vec3(.165,.25,.43)), L(vec3(.043,.07,.157)), smoothstep(.36,.66,y));
        vec3 d = mix(L(vec3(.98,.87,.58)), L(vec3(.95,.56,.36)), smoothstep(.43,.55,y));
        d = mix(d, L(vec3(.30,.36,.58)), smoothstep(.55,.72,y));
        vec3 c = mix(n, d, uDawn);
        vec2 gp = vUv * vec2(300., 430.);
        vec2 cell = floor(gp); vec2 f = fract(gp) - .5;
        float on = step(.992, hash(cell));
        float s = on * smoothstep(.34, .05, length(f)) * smoothstep(.5,.62,y) * (1. - uDawn);
        c += s * vec3(.75,.8,1.) * (.25 + .75 * hash(cell + 3.));
        gl_FragColor = vec4(c * (1. - uBlack), 1.);
      }`,
  }),
)
sky.renderOrder = -10
scene.add(sky)

// --------------------------------------------------------------------- snow
const SNOW_N = 1500
const snowGeo = new THREE.BufferGeometry()
{
  const R = rng(11)
  const seed = new Float32Array(SNOW_N * 3)
  const sz = new Float32Array(SNOW_N)
  for (let i = 0; i < SNOW_N; i++) {
    seed[i * 3] = R(); seed[i * 3 + 1] = R(); seed[i * 3 + 2] = R()
    sz[i] = R()
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SNOW_N * 3), 3))
  snowGeo.setAttribute('seed', new THREE.BufferAttribute(seed, 3))
  snowGeo.setAttribute('aS', new THREE.BufferAttribute(sz, 1))
}
const snowMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false,
  uniforms: { uCam: { value: new THREE.Vector3() }, uT: { value: 0 }, uAmt: { value: 0 }, uPx: { value: H / VH }, uWarm: { value: 0 } },
  vertexShader: `
    uniform vec3 uCam; uniform float uT, uAmt, uPx; attribute vec3 seed; attribute float aS; varying float vA;
    void main(){
      vec3 box = vec3(20., 26., 13.);
      vec3 p = seed * box;
      p.y -= uT * (0.8 + aS * 1.0);
      p.x += sin(uT * 0.7 + seed.z * 40.) * 0.28 - uT * 0.22;
      vec3 c = vec3(uCam.xy, -2.0);
      p = mod(p - c + box * .5, box) - box * .5 + c;
      vec4 mv = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = uPx * (0.028 + aS * 0.05) / -mv.z;
      vA = uAmt * (0.5 + 0.5 * aS);
    }`,
  fragmentShader: `
    varying float vA; uniform float uWarm;
    void main(){
      float d = length(gl_PointCoord - .5);
      float a = smoothstep(.5, .12, d) * vA;
      vec3 c = mix(vec3(.86,.9,1.), vec3(1.,.9,.7), uWarm);
      gl_FragColor = vec4(c, a);
    }`,
})
const snow = new THREE.Points(snowGeo, snowMat)
snow.frustumCulled = false
snow.renderOrder = 50

// ============================================================ build the film
let update = () => {}

async function build() {
  // Fonts first: canvases below draw Japanese text.
  const pre = document.getElementById('preload')
  const all = CUES.map((c) => (c.cols ?? []).join('') + (c.label ?? '') + (c.big ?? '') + (c.note ?? '')).join('') +
    '除夜の鐘〇一二三四五六七八九十百こたつ雪の空日本の上ポストの中元旦あけおめポストプロフィールのリンクから' +
    '今年もありがとう。来年こそ、会おうね。投函するへより封開きます0:00akeomepost.com' +
    'ゆいはるとさくらそうたみおりくひなかいとあおいれんめいゆうとあけましておめでとう今年もよろしくねまた飲もう元気？'
  for (const fam of [[MINCHO, 600], [MINCHO, 800], ["'Zen Kaku Gothic New'", 500], ["'Zen Kaku Gothic New'", 700], [MARU, 700], [MARU, 900]]) {
    const s = document.createElement('span')
    s.style.cssText = `font-family:${fam[0]};font-weight:${fam[1]}`
    s.textContent = all
    pre.appendChild(s)
    await document.fonts.load(`${fam[1]} 40px ${fam[0]}`, all)
  }
  await document.fonts.ready

  const img = {}
  for (const n of ['hitsuji', 'fuji', 'daruma', 'ume', 'tsuru', 'hatsuhinode', 'tangerine']) img[n] = await loadImg(`/stickers/${n}.webp`)

  // ------------------------------------------------------------- the rooms
  function buildRoom(cx, day) {
    const P = day
      ? { wall: '#efe5cf', wall2: '#e3d6b8', post: '#6f4b2d', tatami: '#cbbd8e', tatamiE: '#5b6b3c', top: '#9a6638', futon: C.shu2, futon2: '#f6d98a', mikan: '#f39a2e', mikan2: '#d9741a', leaf: '#4f8a3c' }
      : { wall: '#161d38', wall2: '#111730', post: '#090c1c', tatami: '#12182f', tatamiE: '#0a0e20', top: '#2b2238', futon: '#4a2230', futon2: '#6d5a52', mikan: '#b0652c', mikan2: '#8a4a22', leaf: '#2f4a3a' }
    // back wall
    plane(tex(900, 1300, (g, w, h) => {
      g.fillStyle = P.wall
      g.fillRect(0, 0, w, h)
      speckle(g, w, h, 2600, P.wall2, 2, day ? 5 : 6)
      g.fillStyle = P.post
      shadow(g, 20, 0, 0.5)
      g.fillRect(0, 0, 34, h)
      g.fillRect(w - 34, 0, 34, h)
      g.fillRect(0, 120, w, 30)
    }), 9, 13, cx, 0, -3)

    // window: outside, snow, frame
    const wx = cx - (day ? 1.0 : 0.75), wy = 2.25
    plane(tex(400, 500, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h)
      if (day) {
        gr.addColorStop(0, '#5d79b4'); gr.addColorStop(0.5, '#f0a070'); gr.addColorStop(1, '#f9e2a0')
      } else {
        gr.addColorStop(0, '#16224a'); gr.addColorStop(1, '#2e4577')
      }
      g.fillStyle = gr
      g.fillRect(0, 0, w, h)
      if (day) {
        const sg = g.createRadialGradient(250, 300, 0, 250, 300, 190)
        sg.addColorStop(0, 'rgba(255,220,170,.9)'); sg.addColorStop(1, 'rgba(255,220,170,0)')
        g.fillStyle = sg
        g.fillRect(0, 0, w, h)
        g.fillStyle = '#e8532b'
        g.beginPath(); g.arc(250, 300, 78, 0, 7); g.fill()
        g.fillStyle = '#33497c'
        g.beginPath(); g.moveTo(0, 500); g.lineTo(0, 400); g.lineTo(90, 330); g.lineTo(140, 300); g.lineTo(170, 300); g.lineTo(230, 345); g.lineTo(330, 395); g.lineTo(400, 410); g.lineTo(400, 500); g.fill()
        g.fillStyle = '#fffdf8'
        g.beginPath(); g.moveTo(140, 300); g.lineTo(170, 300); g.lineTo(196, 320); g.lineTo(178, 314); g.lineTo(160, 326); g.lineTo(144, 312); g.lineTo(122, 324); g.fill()
      } else {
        const mg = g.createRadialGradient(290, 120, 0, 290, 120, 150)
        mg.addColorStop(0, 'rgba(240,240,255,.55)'); mg.addColorStop(1, 'rgba(240,240,255,0)')
        g.fillStyle = mg
        g.fillRect(0, 0, w, h)
        g.fillStyle = '#eef0fa'
        g.beginPath(); g.arc(290, 120, 34, 0, 7); g.fill()
        g.fillStyle = '#101a3a'
        g.beginPath(); g.moveTo(0, 500); g.lineTo(0, 420); g.lineTo(60, 380); g.lineTo(130, 420); g.lineTo(180, 395); g.lineTo(250, 360); g.lineTo(330, 410); g.lineTo(400, 390); g.lineTo(400, 500); g.fill()
        g.fillStyle = '#dfe6fb'
        g.fillRect(40, 384, 44, 5); g.fillRect(225, 362, 52, 5)
      }
    }), 2.0, 2.5, wx, wy, -2.97)
    let winSnow = null
    if (!day) {
      const st = tex(256, 256, (g) => {
        const R = rng(3)
        g.fillStyle = '#fff'
        for (let i = 0; i < 46; i++) {
          g.globalAlpha = 0.5 + R() * 0.5
          g.beginPath(); g.arc(R() * 256, R() * 256, 1.5 + R() * 3, 0, 7); g.fill()
        }
      })
      st.wrapS = st.wrapT = THREE.RepeatWrapping
      st.repeat.set(1.6, 2)
      winSnow = plane(st, 2.0, 2.5, wx, wy, -2.96, { opacity: 0.85 })
    }
    plane(tex(480, 590, (g, w, h) => {
      const wood = day ? '#7a5433' : '#0a0e1f'
      shadow(g, 18, 8, 0.55)
      g.strokeStyle = wood
      g.lineWidth = 30
      g.strokeRect(25, 25, w - 50, h - 50)
      noShadow(g)
      g.lineWidth = 9
      g.beginPath()
      g.moveTo(w / 2, 30); g.lineTo(w / 2, h - 30)
      for (const k of [0.34, 0.66]) { g.moveTo(30, h * k); g.lineTo(w - 30, h * k) }
      g.stroke()
      if (!day) { g.fillStyle = 'rgba(160,190,255,.07)'; g.fillRect(40, 40, w - 80, h - 80) }
    }), 2.4, 2.95, wx, wy, -2.9)

    // tatami
    plane(tex(900, 300, (g, w, h) => {
      g.fillStyle = P.tatami
      g.fillRect(0, 0, w, h)
      g.strokeStyle = P.tatamiE
      g.globalAlpha = 0.35
      g.lineWidth = 1
      for (let y = 6; y < h; y += 7) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke() }
      g.globalAlpha = 1
      g.fillStyle = P.tatamiE
      g.fillRect(0, 0, w, 10)
      g.fillRect(430, 0, 14, h)
    }), 9, 3, cx, -3.9, -2.6)

    // kotatsu + mikan
    plane(tex(960, 620, (g, w, h) => {
      shadow(g, 26, 14, 0.5)
      g.fillStyle = P.futon
      g.beginPath(); g.moveTo(130, 130); g.lineTo(830, 130); g.quadraticCurveTo(900, 420, 950, 620); g.lineTo(10, 620); g.quadraticCurveTo(60, 420, 130, 130); g.fill()
      noShadow(g)
      g.save()
      g.clip()
      g.strokeStyle = P.futon2
      g.globalAlpha = day ? 0.55 : 0.3
      g.lineWidth = 3
      for (let y = 190; y < 640; y += 74) for (let x = 20 + ((y / 74) % 2) * 37; x < 960; x += 74) {
        g.beginPath(); g.moveTo(x - 16, y); g.lineTo(x + 16, y); g.moveTo(x, y - 16); g.lineTo(x, y + 16); g.moveTo(x - 11, y - 11); g.lineTo(x + 11, y + 11); g.moveTo(x + 11, y - 11); g.lineTo(x - 11, y + 11); g.stroke()
      }
      g.restore()
      g.globalAlpha = 1
      shadow(g, 16, 8, 0.5)
      g.fillStyle = P.top
      rr(g, 70, 96, 820, 50, 14); g.fill()
      noShadow(g)
      // mikan pile
      const mk = (x, y, r) => {
        shadow(g, 8, 4, 0.4)
        g.fillStyle = P.mikan
        g.beginPath(); g.ellipse(x, y, r, r * 0.9, 0, 0, 7); g.fill()
        noShadow(g)
        g.fillStyle = P.mikan2
        g.beginPath(); g.ellipse(x + r * 0.25, y + r * 0.3, r * 0.6, r * 0.42, 0.5, 0, 7); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1
        g.fillStyle = P.leaf
        g.beginPath(); g.ellipse(x + 4, y - r * 0.86, 9, 4.5, -0.5, 0, 7); g.fill()
      }
      mk(190, 68, 30); mk(250, 68, 30); mk(220, 24, 28)
    }), 4.8, 3.1, cx - 0.1, -2.95, -1.6)

    const out = { winSnow }

    if (!day) {
      // the light the phone throws on the wall
      out.pool = plane(glowTex, 9, 9, cx + 0.35, -0.9, -2.85, { add: true, color: '#3d5fb8', opacity: 0.5 })
      const ph = new THREE.Group()
      ph.position.set(cx + 0.35, -1.62, 1.6)
      ph.rotation.z = -0.05
      scene.add(ph)
      // hand behind the phone
      plane(tex(420, 560, (g) => {
        shadow(g, 18, 8, 0.5)
        g.fillStyle = '#7a5d5c'
        for (let i = 0; i < 4; i++) { rr(g, 0, 150 + i * 62, 120, 50, 25); g.fill() }
      }), 2.1, 2.8, -0.2, -0.9, -0.05, { parent: ph })
      plane(glowTex, 4.6, 5.8, 0, 0, -0.02, { parent: ph, add: true, color: '#7e9bf0', opacity: 0.3 })
      const screen = (pressed) => tex(520, 1040, (g, w, h) => {
        shadow(g, 22, 10, 0.6)
        g.fillStyle = '#080a12'
        rr(g, 8, 8, w - 16, h - 16, 62); g.fill()
        noShadow(g)
        g.save()
        rr(g, 24, 24, w - 48, h - 48, 48); g.clip()
        g.fillStyle = C.washi
        g.fillRect(0, 0, w, h)
        g.fillStyle = C.deep
        g.fillRect(0, 0, w, 128)
        g.fillStyle = C.shu; g.fillRect(0, 128, w, 4)
        g.fillStyle = C.kin; g.fillRect(0, 136, w, 4)
        g.font = `900 34px ${MARU}`
        g.textAlign = 'center'
        g.fillStyle = C.washi
        const a = 'あけおめ', b = 'ポスト'
        const wa = g.measureText(a).width, wb = g.measureText(b).width
        g.textAlign = 'left'
        g.fillText(a, w / 2 - (wa + wb) / 2, 96)
        g.fillStyle = C.kin
        g.fillText(b, w / 2 - (wa + wb) / 2 + wa, 96)
        // the card
        g.shadowColor = 'rgba(31,36,51,.22)'; g.shadowBlur = 18; g.shadowOffsetY = 8
        g.fillStyle = C.paper
        rr(g, 56, 182, w - 112, 520, 22); g.fill()
        noShadow(g)
        g.strokeStyle = '#e3dacb'; g.lineWidth = 2
        rr(g, 72, 198, w - 144, 488, 14); g.stroke()
        g.fillStyle = '#8a8fa0'
        g.font = `700 22px ${MARU}`
        g.fillText('はるかのポストへ', 96, 250)
        g.fillStyle = C.ink
        g.font = `700 35px ${MARU}`
        g.fillText('今年もありがとう。', 96, 334)
        g.fillText('来年こそ、', 96, 392)
        g.fillText('会おうね。', 96, 450)
        g.drawImage(img.hitsuji, 300, 480, 150, 150)
        g.fillStyle = '#595e6e'
        g.font = `700 24px ${MARU}`
        g.fillText('ゆい より', 96, 640)
        // the button
        const by = pressed ? 778 : 770
        g.fillStyle = C.shuE
        rr(g, 76, 778, w - 152, 104, 52); g.fill()
        g.fillStyle = pressed ? C.shu2 : C.shu
        rr(g, 76, by, w - 152, 96, 48); g.fill()
        g.fillStyle = '#fff'
        g.font = `900 44px ${MARU}`
        g.textAlign = 'center'
        g.fillText('投函する', w / 2, by + 63)
        g.fillStyle = '#595e6e'
        g.font = `700 22px ${MARU}`
        g.fillText('元旦 0:00 に開きます', w / 2, 936)
        g.restore()
      })
      const s0 = screen(false), s1 = screen(true)
      out.phone = plane(s0, 1.34, 2.68, 0, 0, 0, { parent: ph, color: '#dedede' })
      out.s0 = s0
      out.s1 = s1
      // the ripple that the freeze catches
      out.ripple = plane(ringTex, 1, 1, 0, -0.78, 0.02, { parent: ph, add: true, color: C.kin2, opacity: 0 })
      out.thumb = plane(tex(160, 520, (g) => {
        shadow(g, 14, 6, 0.5)
        g.fillStyle = '#a57a70'
        rr(g, 28, 20, 104, 560, 52); g.fill()
        noShadow(g)
        g.fillStyle = '#c3a09a'
        rr(g, 46, 34, 68, 64, 30); g.fill()
      }), 0.56, 1.82, 0, 0, 0.05, { parent: ph })
      out.thumb.rotation.z = 0.42
    } else {
      // warm light from the window
      plane(glowTex, 9, 9, wx + 0.3, wy - 0.4, -2.88, { add: true, color: '#ffb070', opacity: 0.22 })
      const cardTex = (sticker, lines, from, hero) => tex(440, 650, (g, w, h) => {
        shadow(g, 16, 8, 0.4)
        g.fillStyle = C.paper
        rr(g, 14, 12, w - 28, h - 32, 16); g.fill()
        noShadow(g)
        g.strokeStyle = hero ? C.shu : '#e3dacb'; g.lineWidth = hero ? 5 : 3
        rr(g, 30, 28, w - 60, h - 64, 10); g.stroke()
        g.drawImage(img[sticker], w / 2 - 105, 62, 210, 210)
        g.fillStyle = C.ink
        g.textAlign = 'center'
        g.font = `700 ${hero ? 34 : 36}px ${MARU}`
        lines.forEach((l, i) => g.fillText(l, w / 2, 350 + i * 56))
        g.fillStyle = C.shu2
        g.font = `700 28px ${MARU}`
        g.fillText(from + ' より', w / 2, 560)
      })
      const defs = [
        ['hitsuji', ['今年もありがとう。', '来年こそ、', '会おうね。'], 'ゆい', true],
        ['daruma', ['元気？', 'また飲もう！'], 'そうた'],
        ['fuji', ['あけおめ！', '今年もよろしくね'], 'さくら'],
        ['tsuru', ['あけまして', 'おめでとう'], 'はると'],
      ]
      out.cards = defs.map((d, i) => {
        const m = plane(cardTex(...d), 1.95, 2.88, 0, 0, 0, { color: '#e2ded5' })
        m.userData.base = new THREE.Vector3(cx + 0.25 - i * 0.05, -1.25 + i * 0.05, 1.55 + i * 0.03)
        m.userData.rot = (i - 1.5) * 0.035
        return m
      })
    }
    return out
  }
  const room1 = buildRoom(0, false)
  const room2 = buildRoom(-84, true)

  // ------------------------------------------------- 2: roofs under the snow
  function roofRow(seed, body, roofC, snowC, lit) {
    return tex(2000, 1300, (g, w, h) => {
      const R = rng(seed)
      let x = -60
      while (x < w + 60) {
        const hw = 190 + R() * 150
        const top = 60 + R() * 110
        const eave = top + 110 + R() * 30
        shadow(g, 18, -4, 0.45)
        g.fillStyle = body
        g.fillRect(x + 22, eave - 4, hw - 44, h)
        g.fillStyle = roofC
        g.beginPath()
        g.moveTo(x - 16, eave + 6); g.quadraticCurveTo(x + hw * 0.16, eave - 30, x + hw * 0.3, top)
        g.lineTo(x + hw * 0.7, top); g.quadraticCurveTo(x + hw * 0.84, eave - 30, x + hw + 16, eave + 6)
        g.closePath(); g.fill()
        noShadow(g)
        // snow lying on the roof: the roof shape again, slid down inside itself
        const roofPath = (dy) => {
          g.beginPath()
          g.moveTo(x - 16, eave + 6 + dy); g.quadraticCurveTo(x + hw * 0.16, eave - 30 + dy, x + hw * 0.3, top + dy)
          g.lineTo(x + hw * 0.7, top + dy); g.quadraticCurveTo(x + hw * 0.84, eave - 30 + dy, x + hw + 16, eave + 6 + dy)
          g.closePath()
        }
        g.save()
        roofPath(0); g.clip()
        g.fillStyle = snowC
        g.fillRect(x - 30, top - 10, hw + 60, eave - top + 30)
        g.fillStyle = roofC
        roofPath(30); g.fill()
        g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2
        for (let i = 1; i < 9; i++) { g.beginPath(); g.moveTo(x + (hw * i) / 9, top + 30); g.lineTo(x + (hw * i) / 9 + (i - 4.5) * 9, eave + 30); g.stroke() }
        g.restore()
        if (lit && R() < 0.75) {
          const wxp = x + hw * (0.3 + R() * 0.3), wyp = eave + 50 + R() * 30
          const hg = g.createRadialGradient(wxp + 22, wyp + 26, 10, wxp + 22, wyp + 26, 120)
          hg.addColorStop(0, 'rgba(255,196,110,.34)'); hg.addColorStop(1, 'rgba(255,196,110,0)')
          g.fillStyle = hg
          g.fillRect(wxp - 100, wyp - 96, 244, 244)
          g.fillStyle = '#ffc96e'
          g.fillRect(wxp, wyp, 44, 52)
          g.fillStyle = body
          g.fillRect(wxp + 20, wyp, 4, 52); g.fillRect(wxp, wyp + 24, 44, 4)
        }
        x += hw - 10 + R() * 60
      }
    })
  }
  plane(tex(2000, 400, (g, w, h) => {
    g.fillStyle = '#263a6b'
    g.beginPath(); g.moveTo(0, h)
    const R = rng(21)
    let y = 200
    for (let x = 0; x <= w; x += 50) { y = clamp(y + (R() - 0.5) * 90, 40, 300); g.lineTo(x, y) }
    g.lineTo(w, h); g.fill()
  }), 44, 9, -13.5, 6.4, -22)
  plane(glowTex, 7, 7, -15.6, 10.9, -30, { add: true, color: '#b9c8ff', opacity: 0.4 })
  plane(tex(256, 256, (g) => { g.fillStyle = '#f2f1ea'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill() }), 2.1, 2.1, -15.6, 10.9, -29.9)
  plane(roofRow(31, '#1b2b56', '#22366a', '#8f9dcc', false), 20, 13, -15.5, 0.9, -10)
  plane(roofRow(32, '#142046', '#192a58', '#a3b0dc', true), 20, 13, -15.8, -0.6, -6)
  plane(roofRow(33, '#0b1330', '#0f1a3e', '#bcc7ea', true), 20, 13, -15.6, -2.0, -2.2)

  // -------------------------------------------------- 3: above the islands
  const MAPC = new THREE.Vector3(-28.0, 18.6, -6)
  const MK = 0.5, MROT = (18 * Math.PI) / 180
  const proj = (lon, lat) => {
    const u = (lon - 137.2) * 0.8, v = lat - 37.8
    return [(u * Math.cos(MROT) - v * Math.sin(MROT)) * MK, (u * Math.sin(MROT) + v * Math.cos(MROT)) * MK]
  }
  const ISLANDS = [
    [[140.0, 41.5], [140.3, 42.3], [139.8, 42.6], [140.4, 43.3], [141.3, 43.2], [141.7, 44.3], [141.7, 45.4], [142.5, 45.0], [143.8, 44.2], [144.4, 44.0], [145.3, 44.3], [145.1, 43.8], [145.8, 43.4], [144.4, 43.0], [143.3, 42.0], [142.0, 42.6], [141.0, 42.3], [140.5, 42.5], [141.1, 41.8], [140.4, 41.4]],
    [[140.35, 41.15], [141.0, 41.5], [141.45, 41.4], [141.5, 40.5], [142.05, 39.6], [141.6, 38.3], [141.0, 38.2], [141.0, 37.0], [140.6, 36.3], [140.85, 35.7], [140.4, 35.2], [139.85, 34.9], [139.75, 35.55], [139.65, 35.15], [139.15, 35.25], [139.1, 34.7], [138.8, 34.6], [138.75, 35.1], [138.2, 34.6], [137.0, 34.6], [136.9, 35.0], [136.6, 34.7], [136.9, 34.3], [136.3, 33.9], [135.8, 33.45], [135.1, 33.9], [135.15, 34.3], [135.4, 34.65], [134.7, 34.75], [133.9, 34.5], [132.5, 34.3], [132.1, 33.9], [131.0, 33.95], [130.9, 34.3], [131.4, 34.45], [132.6, 35.4], [133.3, 35.6], [134.2, 35.55], [135.2, 35.75], [136.0, 35.65], [136.1, 36.3], [136.75, 36.9], [136.85, 37.4], [137.35, 37.5], [137.0, 36.85], [137.5, 36.95], [138.6, 37.4], [139.05, 37.95], [139.8, 38.8], [139.75, 39.9], [140.0, 40.5], [139.9, 40.65]],
    [[132.0, 33.35], [132.75, 33.95], [133.6, 34.05], [134.2, 34.35], [134.65, 34.2], [134.75, 33.8], [134.2, 33.3], [133.55, 33.5], [133.0, 32.75], [132.5, 32.95], [132.4, 33.35]],
    [[130.95, 33.95], [131.7, 33.6], [131.9, 33.0], [131.7, 32.5], [131.4, 31.4], [130.9, 31.05], [130.65, 31.55], [130.2, 31.25], [130.2, 32.1], [130.55, 32.6], [130.2, 32.75], [129.75, 32.6], [129.6, 33.2], [129.9, 33.5], [130.4, 33.6]],
    [[138.25, 38.3], [138.55, 38.05], [138.45, 37.82], [138.2, 38.0]], // 佐渡
    [[134.75, 34.6], [135.0, 34.5], [134.9, 34.22], [134.68, 34.3]], // 淡路
  ]
  const CITIES = [[141.35, 43.06], [144.38, 42.98], [140.74, 40.82], [140.87, 38.27], [139.04, 37.9], [139.7, 35.68], [138.19, 36.65], [138.38, 34.98], [136.9, 35.18], [136.63, 36.56], [135.5, 34.69], [135.77, 35.01], [133.05, 35.47], [132.46, 34.39], [133.53, 33.56], [130.4, 33.59], [130.56, 31.6], [131.61, 33.24], [140.1, 39.72], [141.15, 39.7]]
  const mapW = 14, mapH = 18, mpx = 120
  plane(tex(mapW * mpx, mapH * mpx, (g, w, h) => {
    g.fillStyle = '#0d1630'
    g.fillRect(0, 0, w, h)
    // 青海波
    g.strokeStyle = '#1a2850'
    g.lineWidth = 2.5
    const s = 46
    for (let r = 0; r * s * 0.5 < h + s; r++) for (let x = (r % 2) * s * 0.5 - s; x < w + s; x += s) {
      const y = r * s * 0.5
      for (const rad of [8, 15, 22]) { g.beginPath(); g.arc(x, y, rad, Math.PI, 0); g.stroke() }
    }
    const P = ([lon, lat]) => { const [x, y] = proj(lon, lat); return [w / 2 + x * mpx, h / 2 - y * mpx] }
    for (const isl of ISLANDS) {
      g.beginPath()
      isl.forEach((p, i) => { const [x, y] = P(p); i ? g.lineTo(x, y) : g.moveTo(x, y) })
      g.closePath()
      g.lineJoin = 'round'
      shadow(g, 26, 14, 0.75)
      g.fillStyle = '#31497f'
      g.fill()
      noShadow(g)
      g.strokeStyle = '#31497f'; g.lineWidth = 10; g.stroke()
      g.strokeStyle = 'rgba(235,184,74,.55)'; g.lineWidth = 2; g.stroke()
    }
    for (const c of CITIES) {
      const [x, y] = P(c)
      const gr = g.createRadialGradient(x, y, 0, x, y, 34)
      gr.addColorStop(0, 'rgba(255,214,140,.75)'); gr.addColorStop(1, 'rgba(255,214,140,0)')
      g.fillStyle = gr
      g.fillRect(x - 34, y - 34, 68, 68)
      g.fillStyle = '#fff3d0'
      g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill()
    }
    // the sheet melts into the night sky at its edges
    g.globalCompositeOperation = 'destination-out'
    const F = 300
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, F, 0, 0, 0, F, h], [w, 0, w - F, 0, w - F, 0, F, h], [0, 0, 0, F, 0, 0, w, F], [0, h, 0, h - F, 0, h - F, w, F]]) {
      const fg = g.createLinearGradient(x0, y0, x1, y1)
      fg.addColorStop(0, 'rgba(0,0,0,1)'); fg.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = fg
      g.fillRect(rx, ry, rw, rh)
    }
    g.globalCompositeOperation = 'source-over'
  }), mapW, mapH, MAPC.x, MAPC.y, MAPC.z)
  const cityW = CITIES.map((c) => { const [x, y] = proj(...c); return new THREE.Vector3(MAPC.x + x, MAPC.y + y, MAPC.z + 0.2) })

  // the river of letters
  const STREAM_N = 260
  const streamGeo = new THREE.BufferGeometry()
  streamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STREAM_N * 3), 3))
  streamGeo.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(STREAM_N), 1))
  streamGeo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(STREAM_N), 1))
  const streamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: H / VH } },
    vertexShader: `uniform float uPx; attribute float aA, aS; varying float vA;
      void main(){ vec4 mv = viewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * aS / -mv.z; vA = aA; }`,
    fragmentShader: `varying float vA;
      void main(){ vec2 q = gl_PointCoord - .5; float d = length(q);
        float core = smoothstep(.16,.04,max(abs(q.x)*1.0, abs(q.y)*1.5));
        float halo = smoothstep(.5,.0,d);
        gl_FragColor = vec4(vec3(1.,.82,.5) * (halo*.5 + core*1.4) * vA, 1.); }`,
  })
  const stream = new THREE.Points(streamGeo, streamMat)
  stream.frustumCulled = false
  stream.renderOrder = 30
  scene.add(stream)
  const streamP = []
  {
    const R = rng(77)
    for (let i = 0; i < STREAM_N; i++) {
      const c = cityW[Math.floor(R() * cityW.length)]
      streamP.push({
        a: c.clone().add(new THREE.Vector3((R() - 0.5) * 0.3, (R() - 0.5) * 0.3, 0)),
        b: new THREE.Vector3(c.x + 1.5 + R() * 2.5, c.y + 2.5 + R() * 2.5, -3.5 + R() * 2),
        c: new THREE.Vector3(-35.5 + (R() - 0.5) * 2.2, 10.5 + (R() - 0.5) * 2.4, -3 + (R() - 0.5)),
        d: new THREE.Vector3(-42 + (R() - 0.5) * 5, 4 + (R() - 0.5) * 6, -2.9),
        t0: T.s3 + 0.5 + R() * 6.6, dur: 3.2 + R() * 1.6, s: 0.1 + R() * 0.12,
      })
    }
  }

  // ------------------------------------------------- 4: the wall of letters
  const CW = 0.8, CH = 0.95, COLS = 46, ROWS = 9
  const WX0 = -70.4, WY0 = -0.5, WZ = -3
  const wallW = COLS * CW, wallH = ROWS * CH
  const cellX = (c) => WX0 + (c + 0.5) * CW
  const cellY = (r) => WY0 + (r + 0.5) * CH
  // snowy ground
  tint(plane(tex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#c9d2ea')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  }), 60, 6, -52, -3.4, -2.6), '#56679c', '#fff4e4')
  const woodT = tex(200, 238, (g, w, h) => {
    g.fillStyle = '#8b5f3c'
    g.fillRect(0, 0, w, h)
    speckle(g, w, h, 260, '#6f4827', 3, 9)
    const gr = g.createLinearGradient(0, 16, 0, h - 16)
    gr.addColorStop(0, '#1c110b'); gr.addColorStop(0.35, '#33200f'); gr.addColorStop(1, '#3d2714')
    g.fillStyle = gr
    rr(g, 15, 15, w - 30, h - 30, 8); g.fill()
    g.fillStyle = 'rgba(255,225,180,.16)'
    g.fillRect(0, 0, w, 4)
    g.fillStyle = 'rgba(0,0,0,.28)'
    g.fillRect(0, h - 5, w, 5)
  })
  woodT.wrapS = woodT.wrapT = THREE.RepeatWrapping
  woodT.repeat.set(COLS, ROWS)
  tint(plane(woodT, wallW, wallH, WX0 + wallW / 2, WY0 + wallH / 2, WZ), '#5a6ea8', '#fff0de')
  const capT = tex(200, 150, (g, w, h) => {
    g.fillStyle = '#2a3350'
    g.beginPath(); g.moveTo(0, 150); g.lineTo(0, 80); g.lineTo(w, 80); g.lineTo(w, 150); g.fill()
    g.fillStyle = '#1b2238'
    for (let x = 0; x < w; x += 25) g.fillRect(x + 10, 84, 5, 66)
    g.fillStyle = '#ffffff'
    g.beginPath(); g.moveTo(0, 96); g.lineTo(0, 40)
    g.bezierCurveTo(40, 22, 70, 46, 100, 34); g.bezierCurveTo(140, 20, 170, 46, 200, 40)
    g.lineTo(200, 96); g.bezierCurveTo(170, 108, 150, 88, 120, 98); g.bezierCurveTo(80, 110, 40, 86, 0, 96); g.fill()
  })
  capT.wrapS = THREE.RepeatWrapping
  capT.repeat.set(COLS / 2, 1)
  tint(plane(capT, wallW + 0.6, 1.25, WX0 + wallW / 2, WY0 + wallH + 0.42, WZ + 0.15), '#8090c8', '#fff6ea')

  const NAMES = ['ゆい', 'はると', 'さくら', 'そうた', 'みお', 'りく', 'ひな', 'かいと', 'あおい', 'れん', 'めい', 'ゆうと']
  const SEALS = [C.shu, C.shu2, '#c9962f', C.shu, '#b23a3a', C.shu2]
  const envT = NAMES.map((name, i) => tex(200, 238, (g, w, h) => {
    g.save()
    g.translate(w / 2, 96)
    g.rotate(((i % 5) - 2) * 0.035)
    shadow(g, 10, 6, 0.55)
    g.fillStyle = i % 4 === 3 ? '#f3e7d0' : C.paper
    rr(g, -62, -44, 124, 88, 6); g.fill()
    noShadow(g)
    g.strokeStyle = 'rgba(31,36,51,.22)'; g.lineWidth = 2
    g.beginPath(); g.moveTo(-62, -42); g.lineTo(0, 8); g.lineTo(62, -42); g.stroke()
    g.fillStyle = SEALS[i % SEALS.length]
    g.beginPath(); g.arc(0, 8, 13, 0, 7); g.fill()
    g.restore()
    shadow(g, 6, 3, 0.5)
    g.fillStyle = '#efe3c8'
    rr(g, 52, 172, 96, 34, 5); g.fill()
    noShadow(g)
    g.fillStyle = C.ink
    g.font = `700 21px ${MARU}`
    g.textAlign = 'center'
    g.fillText(name, w / 2, 197)
  }))
  const STK = ['hitsuji', 'fuji', 'daruma', 'ume', 'tsuru', 'hatsuhinode']
  const openT = STK.map((s, i) => tex(200, 238, (g, w, h) => {
    shadow(g, 10, 6, 0.4)
    g.fillStyle = C.paper
    rr(g, 44, 26, 112, 166, 8); g.fill()
    noShadow(g)
    g.strokeStyle = i % 2 ? C.kin : C.shu; g.lineWidth = 3
    rr(g, 52, 34, 96, 150, 5); g.stroke()
    g.drawImage(img[s], 62, 44, 76, 76)
    g.fillStyle = 'rgba(31,36,51,.55)'
    for (let k = 0; k < 3; k++) g.fillRect(66, 134 + k * 14, 68 - k * 14, 4)
  }))

  const HERO = { c: Math.round((-42 - WX0) / CW - 0.5), r: 4 }
  const cells = []
  {
    const R = rng(404)
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const x = cellX(c), y = cellY(r)
      const m = plane(envT[Math.floor(R() * envT.length)], CW, CH, x, y, WZ + 0.1)
      m.visible = false
      const hero = c === HERO.c && r === HERO.r
      const nearHero = Math.abs(c - HERO.c) <= 1 && Math.abs(r - HERO.r) <= 1
      cells.push({
        m, x, y, hero, r1: R(), r2: R(), r3: R(), r4: R(),
        arrive: hero ? T.land : R() < (nearHero ? 0.6 : Math.abs(x + 55.6) < 5 ? 0.3 : 0.52) ? -1 : Infinity,
        open: Infinity, env: m.material.map, card: openT[Math.floor(R() * openT.length)],
      })
    }
    // every strike from the 6th on fills one more cell near the bell
    const free = cells.filter((k) => k.arrive === Infinity && k.x > -64.5 && k.x < -50.5)
    for (const k of free) k.d = Math.hypot(k.x + 55.6, (k.y - 5.2) * 0.8) + R() * 1.6
    free.sort((a, b) => a.d - b.d)
    for (let n = 6; n <= 107 && n - 6 < free.length; n++) free[n - 6].arrive = STRIKES[n]
    for (const k of cells) {
      if (k.arrive === Infinity) continue
      k.open = T.dawn + 0.12 + Math.hypot(k.x + 58.5, (k.y - 4) * 1.1) * 0.085 + k.r1 * 0.3
    }
  }
  const sealT = tex(256, 256, (g) => {
    g.fillStyle = C.shu
    g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill()
    g.strokeStyle = C.paper; g.lineWidth = 7
    g.beginPath(); g.arc(128, 128, 92, 0, 7); g.stroke()
    g.fillStyle = C.paper
    g.font = `800 124px ${MINCHO}`
    g.textAlign = 'center'
    g.fillText('封', 128, 172)
  })
  const heroCell = cells.find((k) => k.hero)
  heroCell.env = envT[0]
  const seal = plane(sealT, 0.42, 0.42, heroCell.x + 0.02, heroCell.y + 0.1, WZ + 0.2, { opacity: 0 })
  const sealGlow = plane(glowTex, 3.4, 3.4, heroCell.x, heroCell.y + 0.1, WZ + 0.18, { add: true, color: C.kin2, opacity: 0 })
  const arriveGlow = Array.from({ length: 10 }, () => plane(glowTex, 2.2, 2.2, 0, 0, WZ + 0.22, { add: true, color: '#ffd890', opacity: 0 }))

  // ---------------------------------------------------------- 5: the bell
  const BX = -56, BY = 6.95
  const beam = tint(plane(tex(1200, 130, (g, w, h) => {
    shadow(g, 16, 10, 0.55)
    g.fillStyle = '#5b3d26'
    g.fillRect(0, 44, w, 62)
    noShadow(g)
    speckle(g, w, 106, 300, '#3e2817', 4, 14)
    g.fillStyle = '#3a2616'
    g.fillRect(0, 44, 26, 62); g.fillRect(w - 26, 44, 26, 62)
    g.fillStyle = 'rgba(255,225,180,.18)'
    g.fillRect(0, 44, w, 5)
  }), 4.9, 1.62, BX + 0.75, BY + 0.2, 0.8), '#6878b4', '#fff2e2')
  const bellG = new THREE.Group()
  bellG.position.set(BX, BY - 0.25, 0.8)
  bellG.scale.setScalar(0.85)
  scene.add(bellG)
  const bell = tint(plane(tex(560, 860, (g, w, h) => {
    const cx = w / 2
    // rope and crown
    g.strokeStyle = '#c9a25a'; g.lineWidth = 14
    g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, 96); g.stroke()
    shadow(g, 20, 12, 0.6)
    g.strokeStyle = '#3d5248'; g.lineWidth = 24
    g.beginPath(); g.arc(cx, 132, 40, Math.PI, 0); g.stroke()
    g.fillStyle = '#34483f'
    g.beginPath()
    g.moveTo(cx - 150, 196)
    g.quadraticCurveTo(cx, 120, cx + 150, 196)
    g.bezierCurveTo(cx + 206, 260, cx + 196, 560, cx + 232, 790)
    g.quadraticCurveTo(cx + 236, 826, cx + 200, 830)
    g.lineTo(cx - 200, 830)
    g.quadraticCurveTo(cx - 236, 826, cx - 232, 790)
    g.bezierCurveTo(cx - 196, 560, cx - 206, 260, cx - 150, 196)
    g.fill()
    noShadow(g)
    g.save(); g.clip()
    g.fillStyle = 'rgba(190,220,205,.14)'
    g.fillRect(cx - 240, 0, 150, h)
    g.fillStyle = 'rgba(0,0,0,.24)'
    g.fillRect(cx + 110, 0, 200, h)
    g.strokeStyle = C.kin; g.lineWidth = 7
    for (const y of [300, 316, 560, 576, 760]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke() }
    g.lineWidth = 5
    for (const x of [cx - 70, cx + 70]) { g.beginPath(); g.moveTo(x, 316); g.lineTo(x, 560); g.stroke() }
    g.fillStyle = C.kin
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      g.beginPath(); g.arc(cx - 46 + c * 31, 228 + r * 20, 5.5, 0, 7); g.fill()
    }
    // 撞座
    g.strokeStyle = C.kin; g.lineWidth = 6
    g.beginPath(); g.arc(cx + 150, 668, 40, 0, 7); g.stroke()
    g.beginPath(); g.arc(cx + 150, 668, 18, 0, 7); g.fill()
    g.restore()
    // snow on the shoulder
    g.fillStyle = '#fff'
    g.beginPath(); g.moveTo(cx - 140, 200); g.quadraticCurveTo(cx, 126, cx + 140, 200); g.quadraticCurveTo(cx + 60, 176, cx, 186); g.quadraticCurveTo(cx - 70, 172, cx - 140, 200); g.fill()
  }), 2.0, 3.07, 0, -1.55, 0, { parent: bellG }), '#8a9bd0', '#fff0dc')
  // the striker: a log on two ropes, swinging from the beam
  const strikerG = new THREE.Group()
  strikerG.position.set(BX + 1.66, BY - 0.25, 0.9)
  strikerG.scale.setScalar(0.8)
  scene.add(strikerG)
  tint(plane(tex(620, 760, (g, w, h) => {
    g.strokeStyle = '#c9a25a'; g.lineWidth = 9
    for (const x of [190, 470]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 650); g.stroke() }
    shadow(g, 16, 10, 0.6)
    g.fillStyle = '#7a5433'
    rr(g, 10, 630, 600, 92, 30); g.fill()
    noShadow(g)
    g.fillStyle = '#5c3d22'
    g.beginPath(); g.ellipse(34, 676, 22, 44, 0, 0, 7); g.fill()
    g.fillStyle = '#fff'
    rr(g, 60, 622, 520, 22, 11); g.fill()
  }), 2.2, 2.7, 0, -1.35, 0, { parent: strikerG }), '#7f90c8', '#fff0dc')
  const rings = Array.from({ length: 12 }, () => plane(ringTex, 1, 1, BX + 0.55, BY - 2.29, 1.0, { add: true, color: C.kin2, opacity: 0 }))

  // fast strikes would pile rings into a disc: draw one ring per ~0.22 s
  const ringStrikes = []
  for (let k = 6; k <= 108; k++) if (k === 108 || !ringStrikes.length || STRIKES[k] - ringStrikes[ringStrikes.length - 1] >= 0.22) ringStrikes.push(STRIKES[k])

  // ----------------------------------------------------- 6: the first sun
  const SUNX = -61, SUNZ = -22
  const sunGlow = plane(glowTex, 34, 34, SUNX, 0, SUNZ - 0.5, { add: true, color: '#ff9a55', opacity: 0 })
  const sun = new THREE.Mesh(new THREE.CircleGeometry(5.0, 96), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    uniforms: { uA: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uA; varying vec2 vUv; vec3 L(vec3 c){ return pow(c, vec3(2.2)); }
      void main(){ float d = length(vUv - vec2(.44,.6)) / .75;
        vec3 c = mix(L(vec3(1.,.62,.36)), L(vec3(.87,.29,.14)), smoothstep(0.,1.,d));
        float e = smoothstep(.5,.488,length(vUv-.5));
        gl_FragColor = vec4(c * 1.05, e * uA); }`,
  }))
  sun.position.set(SUNX, 0, SUNZ)
  scene.add(sun)
  const mount = (seed, col, snowCap, peak) => tex(2400, 700, (g, w, h) => {
    const R = rng(seed)
    const pts = []
    let y = 430
    for (let x = 0; x <= w; x += 60) { y = clamp(y + (R() - 0.5) * 110, 300, 560); pts.push([x, y]) }
    if (peak) {
      for (const p of pts) {
        const d = Math.abs(p[0] - peak) / 520
        if (d < 1) p[1] = Math.min(p[1], lerp(90, 520, Math.pow(d, 0.72)))
      }
    }
    shadow(g, 30, -6, 0.35)
    g.fillStyle = col
    g.beginPath(); g.moveTo(0, h); pts.forEach((p) => g.lineTo(p[0], p[1])); g.lineTo(w, h); g.fill()
    noShadow(g)
    if (peak) {
      g.fillStyle = snowCap
      g.beginPath(); g.moveTo(peak - 132, 232)
      g.lineTo(peak - 40, 96); g.lineTo(peak + 40, 96); g.lineTo(peak + 132, 232)
      g.lineTo(peak + 90, 196); g.lineTo(peak + 52, 250); g.lineTo(peak + 12, 200); g.lineTo(peak - 30, 256); g.lineTo(peak - 76, 204)
      g.closePath(); g.fill()
    }
    g.globalCompositeOperation = 'destination-out'
    for (const [x0, x1] of [[0, 260], [w, w - 260]]) {
      const fg = g.createLinearGradient(x0, 0, x1, 0)
      fg.addColorStop(0, 'rgba(0,0,0,1)'); fg.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = fg
      g.fillRect(Math.min(x0, x1), 0, 260, h)
    }
    g.globalCompositeOperation = 'source-over'
  })
  tint(plane(mount(51, '#4a63a0', '#fff', 0), 36, 10.5, -61, 10.2, -16), '#3a4a80', '#ffe4d2')
  tint(plane(mount(52, '#2c427a', '#ffffff', 980), 30, 8.75, -60.5, 9.2, -12), '#3c4c84', '#ffffff')

  // gold leaf
  const LEAF_N = 1100
  const leafGeo = new THREE.BufferGeometry()
  {
    const R = rng(909)
    const p = new Float32Array(LEAF_N * 3), s = new Float32Array(LEAF_N * 4)
    for (let i = 0; i < LEAF_N; i++) {
      p[i * 3] = -70 + R() * 23; p[i * 3 + 1] = -0.5 + R() * 9; p[i * 3 + 2] = -2.6 + R() * 1
      s[i * 4] = R(); s[i * 4 + 1] = R(); s[i * 4 + 2] = R(); s[i * 4 + 3] = R()
    }
    leafGeo.setAttribute('position', new THREE.BufferAttribute(p, 3))
    leafGeo.setAttribute('seed', new THREE.BufferAttribute(s, 4))
  }
  const leafMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: -1 }, uPx: { value: H / VH } },
    vertexShader: `uniform float uT, uPx; attribute vec4 seed; varying float vA; varying float vR;
      void main(){
        float t = uT - seed.x * 1.6 - length(position.xy - vec2(-58.5, 4.)) * .08;
        float a = max(t, 0.);
        vec3 p = position;
        p.y += a * (1.0 + seed.y * 1.6) + sin(a * (1.5 + seed.z * 2.) + seed.w * 6.3) * .35;
        p.x += sin(a * (.8 + seed.w) + seed.y * 6.3) * (.5 + seed.z) + a * (seed.z - .5) * .8;
        p.z += a * (1.2 + seed.w * 2.6);
        vec4 mv = viewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float fl = .55 + .45 * sin(a * (9. + seed.y * 14.) + seed.z * 6.3);
        gl_PointSize = uPx * (.045 + seed.w * .085) * fl / max(-mv.z, 1.);
        vA = step(0., t) * smoothstep(0., .3, a) * (1. - smoothstep(4.2, 6.6, a)) * (.35 + .65 * fl);
        vR = seed.x * 6.3 + a * 2.;
      }`,
    fragmentShader: `varying float vA; varying float vR;
      void main(){ vec2 q = gl_PointCoord - .5; float c = cos(vR), s = sin(vR); q = mat2(c,-s,s,c) * q;
        float m = step(abs(q.x), .3) * step(abs(q.y), .2);
        gl_FragColor = vec4(vec3(1.,.74,.3) * m * vA * 1.25, 1.); }`,
  })
  const leaf = new THREE.Points(leafGeo, leafMat)
  leaf.frustumCulled = false
  leaf.renderOrder = 40
  scene.add(leaf)
  scene.add(snow)

  // ------------------------------------------------- the letter we follow
  const heroG = new THREE.Group()
  heroG.renderOrder = 60
  scene.add(heroG)
  const heroGlow = plane(glowTex, 3.0, 3.0, 0, 0, -0.02, { parent: heroG, add: true, color: '#e8a850', opacity: 0.5 })
  const note = plane(tex(440, 600, (g, w, h) => {
    shadow(g, 14, 8, 0.4)
    g.fillStyle = C.paper
    rr(g, 16, 14, w - 32, h - 36, 14); g.fill()
    noShadow(g)
    g.strokeStyle = '#e3dacb'; g.lineWidth = 3
    rr(g, 32, 30, w - 64, h - 68, 8); g.stroke()
    g.fillStyle = C.ink
    g.font = `700 38px ${MARU}`
    g.textAlign = 'center'
    g.fillText('今年もありがとう。', w / 2, 170)
    g.fillText('来年こそ、', w / 2, 232)
    g.fillText('会おうね。', w / 2, 294)
    g.drawImage(img.hitsuji, w / 2 - 80, 340, 160, 160)
  }), 1.0, 1.36, 0, 0, 0, { parent: heroG, color: '#e4e4e4' })
  const envHero = plane(tex(440, 320, (g, w, h) => {
    shadow(g, 14, 8, 0.45)
    g.fillStyle = C.paper
    rr(g, 20, 18, w - 40, h - 46, 12); g.fill()
    noShadow(g)
    g.strokeStyle = 'rgba(31,36,51,.25)'; g.lineWidth = 4
    g.beginPath(); g.moveTo(22, 22); g.lineTo(w / 2, 170); g.lineTo(w - 22, 22); g.stroke()
    g.fillStyle = C.shu
    g.beginPath(); g.arc(w / 2, 170, 34, 0, 7); g.fill()
    g.strokeStyle = C.kin; g.lineWidth = 5
    rr(g, 20, 18, w - 40, h - 46, 12); g.stroke()
  }), 1.0, 0.727, 0, 0, 0.01, { parent: heroG, color: '#d9d4c8' })
  for (const m of [heroGlow, note, envHero]) m.renderOrder = 60
  // [t, x, y, z, scale]
  const HK = [
    [T.tap, 0.33, -0.55, 1.62, 0.25],
    [T.freeze, 0.3, 0.62, 1.8, 1.0],
    [T.resume, 0.3, 0.62, 1.8, 1.0],
    [5.1, 0.05, 1.25, 1.5, 0.9],
    [6.0, -0.85, 2.3, -2.8, 0.36],
    [6.3, -4.2, 3.4, -3.4, 0.32],
    [7.0, -10.2, 5.6, -1.5, 0.62],
    [8.2, -15.3, 6.4, -1.0, 0.8],
    [9.4, -18.2, 8.6, -1.5, 0.7],
    [10.9, -24.2, 15.4, -2.2, 0.6],
    [12.6, -27.2, 17.6, -4.4, 0.5],
    [15.6, -28.6, 18.3, -4.4, 0.5],
    [16.9, -33.4, 13.2, -3.6, 0.55],
    [18.0, -40.2, 5.6, -2.6, 0.62],
    [T.land, heroCell.x, heroCell.y + 0.1, WZ + 0.12, 0.5],
  ]
  function cr(p0, p1, p2, p3, u) {
    const u2 = u * u, u3 = u2 * u
    return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  }
  function heroAt(t) {
    let i = 0
    while (i < HK.length - 2 && t >= HK[i + 1][0]) i++
    const a = HK[i], b = HK[i + 1]
    const p0 = HK[Math.max(i - 1, 0)], p3 = HK[Math.min(i + 2, HK.length - 1)]
    let u = clamp((t - a[0]) / (b[0] - a[0]))
    if (i === 0) u = 1 - Math.pow(1 - u, 2.2)
    if (i >= HK.length - 3) u = smooth(u)
    const still = a[1] === b[1] && a[2] === b[2]
    const o = [0, 0, 0, 0]
    for (let k = 1; k <= 4; k++) o[k - 1] = still ? a[k] : (i === 0 || i === 2) ? lerp(a[k], b[k], smooth(u)) : cr(p0[k], a[k], b[k], p3[k], u)
    return o
  }

  // --------------------------------------------------- 8: who comes after
  const sheepG = new THREE.Group()
  scene.add(sheepG)
  const groundGlow = plane(glowTex, 6, 1.3, -98, -2.5, 0, { add: true, color: '#ffcf8a', opacity: 0 })
  const lastLetter = plane(envHero.material.map, 0.56, 0.41, -98.2, -2.3, 0.1, { opacity: 0, color: '#d9d4c8' })
  lastLetter.position.y = -2.36
  const sheep = plane(tex(320, 320, (g) => g.drawImage(img.hitsuji, 0, 0, 320, 320)), 1.15, 1.15, 0, 0, 0.2, { parent: sheepG })

  // ----------------------------------------------------------------- text
  const ui = document.getElementById('ui')
  const scrim = document.createElement('div')
  scrim.style.cssText = 'position:absolute;right:0;top:0;width:700px;height:1400px;opacity:0;background:linear-gradient(to left, rgba(5,8,22,.86) 0%, rgba(5,8,22,.7) 50%, rgba(5,8,22,0) 100%);-webkit-mask-image:linear-gradient(to bottom, transparent 0%, #000 12%, #000 62%, transparent 100%);mask-image:linear-gradient(to bottom, transparent 0%, #000 12%, #000 62%, transparent 100%)'
  ui.appendChild(scrim)
  const cues = CUES.map((c) => {
    const el = document.createElement('div')
    el.className = 'cue ' + c.kind + (c.kind === 'display' || c.kind === 'small' ? ' v' : '')
    el.style.top = c.y + 'px'
    const halo = c.glow ?? 'rgba(4,7,20,.9)'
    el.style.textShadow = `0 0 14px ${halo}, 0 0 34px ${halo}, 0 0 64px ${halo}`
    if (c.color) el.style.color = c.color
    let chars = []
    if (c.kind === 'display' || c.kind === 'small') {
      el.style.right = W - c.x + 'px'
      if (c.size) el.style.fontSize = c.size + 'px'
      for (const col of c.cols) {
        const d = document.createElement('div')
        d.className = 'col'
        for (const ch of col) {
          const s = document.createElement('span')
          s.className = 'ch'
          s.textContent = ch
          d.appendChild(s)
          chars.push(s)
        }
        el.appendChild(d)
      }
    } else if (c.kind === 'stat') {
      el.style.left = c.x + 'px'
      el.innerHTML = `<div class="label">${c.label}</div><div class="big">${c.big}</div>${c.note ? `<div class="note">${c.note}</div>` : ''}`
    } else if (c.kind === 'card') {
      el.style.left = c.x + 'px'
      el.innerHTML = `<div class="brand">${LOGO}<span>あけおめ<em>ポスト</em></span></div><div class="cord"></div><div class="url">akeomepost.com</div><div class="bio">プロフィールのリンクから</div>`
    }
    el.style.opacity = 0
    ui.appendChild(el)
    return { c, el, chars }
  })
  const numEl = document.getElementById('num')
  const placeEl = document.getElementById('place')
  const spineEl = document.getElementById('spine')

  function updateText(t) {
    let sc = 0
    for (const { c } of cues) if (c.scrim) sc = Math.max(sc, smooth(ramp(t, c.t0 - 0.3, c.t0 + 0.3)) * (1 - ramp(t, c.t1, c.t1 + 0.4)))
    scrim.style.opacity = sc
    for (const { c, el, chars } of cues) {
      if (t < c.t0 - 0.01 || t > c.t1 + 0.5) { el.style.opacity = 0; continue }
      const out = 1 - ramp(t, c.t1, c.t1 + 0.3)
      if (c.kind === 'display' || c.kind === 'small') {
        el.style.opacity = out * (c.kind === 'small' ? 0.92 : 1)
        const step = c.step ?? (c.kind === 'small' ? 0.045 : 0.07)
        chars.forEach((s, i) => {
          const k = c.instant ? 1 : smooth(ramp(t, c.t0 + i * step, c.t0 + i * step + 0.28))
          s.style.opacity = k
          s.style.transform = `translateY(${(1 - k) * 14}px)`
        })
      } else if (c.kind === 'stat') {
        const k = smooth(ramp(t, c.t0, c.t0 + 0.45))
        const dim = c.dimAt ? lerp(1, 0.5, smooth(ramp(t, c.dimAt, c.dimAt + 0.5))) : 1
        el.style.opacity = k * out * dim
        el.style.transform = `translateX(-50%) translateY(${(1 - k) * 22}px)`
      } else {
        const k = smooth(ramp(t, c.t0, c.t0 + 0.7))
        el.style.opacity = k * out
      }
    }
    numEl.textContent = kanji(strikeCount(t))
    // the numeral swells a little on every strike
    const n = strikeCount(t)
    const since = n ? t - STRIKES[n] : 9
    numEl.style.transform = `scale(${1 + 0.16 * Math.exp(-since * 7)})`
    let place = PLACES[0][1]
    for (const [pt, name] of PLACES) if (t >= pt) place = name
    placeEl.textContent = place
    spineEl.style.opacity = (1 - ramp(t, T.s8 - 0.3, T.s8 + 0.5)) * 1
    const day = ramp(t, T.s7 - 0.4, T.s7 + 0.6) * (1 - ramp(t, T.s8 - 0.5, T.s8))
    spineEl.style.color = day > 0.5 ? C.ink : ''
    numEl.style.color = day > 0.5 ? C.ink : n === 108 ? '#fffdf8' : ''
    numEl.style.fontSize = numEl.textContent.length >= 3 ? '60px' : ''
    spineEl.style.textShadow = day > 0.5 ? '0 0 16px rgba(255,253,248,.9)' : '0 0 14px rgba(4,7,20,.85), 0 0 30px rgba(4,7,20,.7)'
    spineEl.querySelector('.tag').style.color = day > 0.5 ? C.shuE : ''
  }

  // --------------------------------------------------------------- camera
  // [t, x, y, distance]
  const CAM = [
    [0, 0.12, -0.35, 13.0],
    [4.4, 0.08, -0.2, 12.3],
    [6.1, -13.2, 7.1, 14],
    [9.0, -14.3, 7.4, 14],
    [10.7, -27.3, 17.0, 14],
    [16.5, -28.0, 17.1, 13.6],
    [18.3, -42, 3.8, 12],
    [22.2, -42, 3.85, 11.5],
    [23.6, -55.6, 6.7, 12.6],
    [T.silence, -55.9, 6.9, 16.5],
    [T.dawn, -56.3, 7.1, 17],
    [34.0, -61, 10.3, 21],
    [39.3, -61, 10.8, 21.8],
    [40.8, -84, -0.25, 13.4],
    [45.7, -84, -0.1, 12.9],
    [47.0, -98, 0, 14],
    [T.end, -98, 0, 14],
  ]
  function camAt(t) {
    let i = 0
    while (i < CAM.length - 2 && t >= CAM[i + 1][0]) i++
    const a = CAM[i], b = CAM[i + 1]
    let u = clamp((t - a[0]) / (b[0] - a[0]))
    const travel = Math.hypot(b[1] - a[1], b[2] - a[2]) > 3
    if (travel) u = smoother(u)
    return [lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u)]
  }

  // ----------------------------------------------------------- per frame
  const tmpC = new THREE.Color()
  update = (t) => {
    const [cx, cy, cd] = camAt(t)
    // a small sideways lean while travelling, so the layers slide past each other
    camera.position.set(cx, cy, cd)
    camera.lookAt(cx, cy, 0)
    sky.position.set(cx, cy, -45)

    const dawn = smooth(ramp(t, T.dawn, T.dawn + 2.6))
    const black = smooth(ramp(t, T.s8 - 0.9, T.s8 + 0.2))
    sky.material.uniforms.uDawn.value = dawn
    sky.material.uniforms.uBlack.value = black
    for (const k of tints) k.m.color.copy(tmpC.copy(k.n).lerp(k.d, dawn))

    // snow
    snowMat.uniforms.uCam.value.set(cx, cy, cd)
    snowMat.uniforms.uT.value = snowTime(t)
    snowMat.uniforms.uAmt.value = smooth(ramp(t, T.s2 - 0.3, T.s2 + 1.0)) * lerp(1, 0.4, dawn) * (1 - ramp(t, T.s7 - 0.3, T.s7 + 0.5))
    snowMat.uniforms.uWarm.value = dawn

    // ---- 1: the room
    const rt = roomTime(t)
    room1.winSnow.material.map.offset.set(rt * 0.03, rt * 0.16)
    const press = t >= T.tap - 0.02
    room1.phone.material.map = press ? room1.s1 : room1.s0
    const reach = smooth(ramp(rt, 0.25, T.tap)) * (1 - smooth(ramp(rt, T.freeze + 0.15, T.freeze + 0.7)))
    room1.thumb.position.set(lerp(0.78, 0.36, reach), lerp(-1.95, -1.52, reach), 0.05)
    room1.thumb.rotation.z = lerp(0.5, 0.36, reach)
    const rip = clamp(rt - T.tap, 0, 9)
    room1.ripple.material.opacity = t < T.tap ? 0 : 0.9 * Math.exp(-rip * 1.1) * (1 - ramp(t, T.resume, T.resume + 0.5))
    room1.ripple.scale.setScalar(0.3 + rip * 6.5)
    room1.pool.material.opacity = 0.5 + 0.03 * Math.sin(rt * 5)

    // ---- the letter
    const [hx, hy, hz, hs] = heroAt(t)
    const heroOn = t >= T.tap && t < T.land
    heroG.visible = heroOn
    if (heroOn) {
      heroG.position.set(hx, hy, hz)
      heroG.scale.setScalar(hs)
      const fold = smooth(ramp(t, T.resume + 0.05, T.resume + 0.6))
      note.material.opacity = 1 - smooth(ramp(fold, 0.45, 0.7))
      note.scale.y = lerp(1, 0.55, fold)
      envHero.material.opacity = smooth(ramp(fold, 0.4, 0.7))
      const flying = ramp(t, T.resume + 0.6, 6)
      heroG.rotation.z = lerp(-0.08, 0.12 + 0.14 * Math.sin(t * 2.1), flying)
      heroGlow.material.opacity = 0.14 + 0.2 * flying
    }

    // ---- 3: letters rising from every town
    {
      const pos = streamGeo.attributes.position.array, aA = streamGeo.attributes.aA.array, aS = streamGeo.attributes.aS.array
      for (let i = 0; i < STREAM_N; i++) {
        const p = streamP[i]
        const u = (t - p.t0) / p.dur
        if (u <= 0 || u >= 1 || t < T.s3 - 0.5) { aA[i] = 0; continue }
        const e = u * u * (3 - 2 * u)
        // a -> b -> c -> d
        const k = e * 3
        let A, B, f
        if (k < 1) { A = p.a; B = p.b; f = k } else if (k < 2) { A = p.b; B = p.c; f = k - 1 } else { A = p.c; B = p.d; f = k - 2 }
        // smooth through with a quadratic blend of neighbours
        const q0 = p.a, q1 = p.b, q2 = p.c, q3 = p.d
        const w0 = (1 - e) ** 3, w1 = 3 * e * (1 - e) ** 2, w2 = 3 * e * e * (1 - e), w3 = e ** 3
        pos[i * 3] = q0.x * w0 + q1.x * w1 + q2.x * w2 + q3.x * w3
        pos[i * 3 + 1] = q0.y * w0 + q1.y * w1 + q2.y * w2 + q3.y * w3
        pos[i * 3 + 2] = q0.z * w0 + q1.z * w1 + q2.z * w2 + q3.z * w3
        aA[i] = smooth(ramp(u, 0, 0.12)) * (1 - smooth(ramp(u, 0.86, 1)))
        aS[i] = p.s
      }
      streamGeo.attributes.position.needsUpdate = true
      streamGeo.attributes.aA.needsUpdate = true
      streamGeo.attributes.aS.needsUpdate = true
    }

    // ---- 4-6: the wall
    let gi = 0
    for (const g of arriveGlow) g.material.opacity = 0
    const wallNear = cx < -30 && cx > -76
    for (const k of cells) {
      const m = k.m
      if (!wallNear || t < k.arrive) { m.visible = false; continue }
      m.visible = true
      const age = t - k.arrive
      const openAge = t - k.open
      if (openAge < 0) {
        m.material.map = k.env
        const pop = k.arrive < 0 ? 1 : 1 + 0.35 * Math.exp(-age * 9)
        m.position.set(k.x, k.y, WZ + 0.1)
        m.rotation.z = 0
        m.scale.setScalar(pop)
        m.material.opacity = k.arrive < 0 ? 1 : ramp(age, 0, 0.12)
        m.material.color.copy(tmpC.set('#7f92cc').lerp(new THREE.Color('#ffffff'), dawn))
        if (k.arrive > 0 && age < 0.7 && gi < arriveGlow.length) {
          const g = arriveGlow[gi++]
          g.position.set(k.x, k.y + 0.1, WZ + 0.22)
          g.material.opacity = 0.75 * Math.exp(-age * 5)
        }
      } else {
        // out of the envelope and up into the morning
        m.material.map = k.card
        const a = openAge
        const up = a * (1.4 + k.r2 * 1.6) + 0.4 * a * a
        m.position.set(
          k.x + Math.sin(a * (0.7 + k.r3) + k.r4 * 6.3) * (0.3 + k.r2 * 0.5) + a * (k.x > -61 ? 1 : -1) * (0.4 + k.r4 * 0.9),
          k.y + up,
          WZ + 0.3 + Math.min(a * (1.0 + k.r3 * 2.4), 8),
        )
        m.rotation.z = Math.sin(a * (1.2 + k.r2) + k.r1 * 6.3) * 0.5
        m.scale.setScalar(1 + 0.5 * smooth(ramp(a, 0, 0.5)))
        m.material.opacity = 1 - ramp(a, 2.6, 3.4)
        m.material.color.set('#dcd7cc')
        if (m.material.opacity <= 0) m.visible = false
      }
    }
    const st = t - T.stamp
    seal.material.opacity = st < 0 ? 0 : ramp(st, 0, 0.08) * (t < heroCell.open ? 1 : 0)
    seal.scale.setScalar(st < 0 ? 1 : 1 + 2.2 * Math.pow(1 - ramp(st, 0, 0.16), 2))
    seal.rotation.z = -0.14
    sealGlow.material.opacity = st < 0 ? 0 : 0.5 * Math.exp(-st * 3.2)

    // ---- 5: the bell
    {
      const n = strikeCount(t)
      const last = n >= 6 ? STRIKES[n] : -9
      const next = n < 108 ? STRIKES[Math.max(n + 1, 6)] : 1e9
      const s = t - last
      let th = 0.16
      if (t < T.dawn + 2.5) {
        if (n < 6) {
          th = lerp(0.16, -0.07, Math.pow(ramp(t, next - 0.45, next), 2.2))
        } else if (n === 107) {
          th = lerp(-0.07, 0.2, smooth(ramp(s, 0, 0.5)))
          th = lerp(th, -0.07, Math.pow(ramp(t, T.dawn - 0.5, T.dawn), 2.4))
        } else if (n === 108) {
          th = lerp(-0.07, 0.12, smooth(ramp(s, 0, 0.8)))
        } else {
          const I = next - last
          const amp = 0.23 * clamp(I / 0.8, 0.12, 1)
          th = -0.07 + amp * Math.sin(Math.PI * clamp(s / I))
        }
      }
      strikerG.rotation.z = th
      const I2 = n >= 6 && n < 107 ? next - last : 2
      bellG.rotation.z = n >= 6 ? 0.035 * Math.sin(s * 5.2) * Math.exp(-s * 0.9) + (I2 < 0.25 ? 0.012 * Math.sin(t * 46) : 0) : 0
      let ri = 0
      for (const r of rings) r.material.opacity = 0
      for (let k = ringStrikes.length - 1; k >= 0 && ri < rings.length; k--) {
        const a = t - ringStrikes[k]
        if (a < 0) continue
        if (a > 1.3) break
        const r = rings[ri++]
        const big = ringStrikes[k] === T.dawn ? 3 : 1
        r.scale.setScalar((0.5 + a * 6) * big)
        r.material.opacity = 0.4 * Math.pow(1 - a / 1.3, 2)
      }
    }

    // the bell tower stays behind when the camera leaves for the sunrise
    const tower = 1 - smooth(ramp(t, T.dawn + 0.5, T.dawn + 1.5))
    beam.material.opacity = tower
    bell.material.opacity = tower
    strikerG.children[0].material.opacity = tower

    // ---- 6: sunrise
    const rise = smooth(ramp(t, T.dawn + 0.1, T.dawn + 3.4))
    sun.position.y = lerp(6.5, 14.5, rise)
    sun.material.uniforms.uA.value = ramp(t, T.dawn, T.dawn + 0.4)
    sunGlow.position.y = sun.position.y
    sunGlow.material.opacity = 0.55 * rise
    leafMat.uniforms.uT.value = t - T.dawn

    // ---- 7: the letters in the morning
    {
      const lt = t - T.s7
      room2.cards.forEach((m, i) => {
        const b = m.userData.base
        // cards 3, 2, 1 leave in turn; card 0 (the one we followed) stays
        const leave = i === 0 ? Infinity : 1.5 + (3 - i) * 1.25
        const a = lt - leave
        const k = smooth(ramp(a, 0, 0.7))
        m.position.set(b.x + k * 2.6, b.y + k * 1.2 - 0.25 * Math.sin(k * Math.PI), b.z + i * 0.001)
        m.rotation.z = m.userData.rot - k * 0.6
        m.material.opacity = 1 - ramp(a, 0.35, 0.7)
        m.renderOrder = 20 + i
        const lift = i === 0 ? smooth(ramp(lt, 4.5, 5.3)) : 0
        m.scale.setScalar(1 + lift * 0.07)
      })
    }

    // ---- 8: the one who waited
    {
      const a = t - T.sheep
      const on = a > -0.6
      groundGlow.material.opacity = on ? 0.1 * smooth(ramp(a, -0.6, 0.4)) * (1 - ramp(t, T.fade, T.end - 0.2)) : 0
      lastLetter.material.opacity = on ? smooth(ramp(a, -0.6, 0.2)) : 0
      // in from the right in four hops, a bow, then off to the left with the letter
      const walkIn = ramp(a, 0, 1.3), bow = a > 1.3 && a < 2.1 ? Math.sin(ramp(a, 1.3, 2.1) * Math.PI) : 0
      const walkOut = ramp(a, 2.1, 3.3)
      const x = lerp(-94.6, -97.45, walkIn) + lerp(0, -4.2, walkOut * walkOut)
      const hop = a < 1.3 ? Math.abs(Math.sin(walkIn * Math.PI * 4)) * 0.16 : a > 2.1 ? Math.abs(Math.sin(walkOut * Math.PI * 5)) * 0.16 : 0
      sheepG.position.set(x, -2.0 + hop, 0)
      sheepG.rotation.z = bow * 0.3
      sheepG.visible = a > 0 && a < 3.35
      if (a > 1.7) {
        lastLetter.position.set(x - 0.5, -2.18 + hop - bow * 0.1, 0.3)
        lastLetter.rotation.z = 0.25
      } else {
        lastLetter.position.set(-98.2, -2.36, 0.1)
        lastLetter.rotation.z = -0.08
      }
      if (a > 3.2) lastLetter.material.opacity = 0
    }

    // ---- look
    const fz = smooth(ramp(t, T.freeze, T.freeze + 0.08)) * (1 - smooth(ramp(t, T.resume - 0.1, T.resume + 0.5)))
    post.uniforms.uFreeze.value = fz
    post.uniforms.uFlash.value =
      0.2 * Math.exp(-Math.max(t - T.freeze, 0) * 9) * (t >= T.freeze ? 1 : 0) +
      0.3 * Math.exp(-Math.max(t - T.dawn, 0) * 9) * (t >= T.dawn ? 1 : 0)
    post.uniforms.uFade.value = 1 - smooth(ramp(t, T.fade, T.end - 0.1))
    post.uniforms.uVig.value = lerp(0.5, 0.22, dawn * (1 - black))
    bloom.strength = lerp(0.22, 0.08, dawn)
    updateText(t)
    ui.style.opacity = post.uniforms.uFade.value
  }
}

const LOGO = `<svg viewBox="0 0 120 120"><defs><linearGradient id="lg-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e4577"/><stop offset="1" stop-color="#22355e"/></linearGradient><radialGradient id="lg-sun" cx=".42" cy=".3" r=".75"><stop offset="0" stop-color="#ffd0a0"/><stop offset=".4" stop-color="#f58250"/><stop offset="1" stop-color="#c2421f"/></radialGradient><clipPath id="lg-tile"><rect x="8" y="6" width="104" height="100" rx="26"/></clipPath></defs><rect x="8" y="14" width="104" height="100" rx="26" fill="#0c1430"/><rect x="8" y="6" width="104" height="100" rx="26" fill="url(#lg-sky)"/><g clip-path="url(#lg-tile)"><circle cx="60" cy="68" r="40" fill="#f58250" opacity=".22"/><circle cx="60" cy="68" r="28" fill="url(#lg-sun)"/><rect x="8" y="68" width="104" height="40" fill="#1a2848"/><path d="M44 74h32M50 80h20M55 86h10" stroke="#f58250" stroke-width="3.5" stroke-linecap="round" opacity=".75"/><path d="M8 80 q13 -8 26 0 t26 0 t26 0 t26 0" fill="none" stroke="#4b67a6" stroke-width="5" stroke-linecap="round"/><path d="M8 95 q13 -8 26 0 t26 0 t26 0 t26 0" fill="none" stroke="#3b5288" stroke-width="5" stroke-linecap="round"/></g><rect x="11.5" y="9.5" width="97" height="93" rx="23" fill="none" stroke="#ebb84a" stroke-width="3"/></svg>`

// ------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(1)
renderer.setSize(W, H, false)
renderer.setClearColor(0x000000, 1)
document.getElementById('stage').prepend(renderer.domElement)

const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType })
const composer = new EffectComposer(renderer, rt)
composer.setSize(W, H)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.22, 0.7, 0.92)
composer.addPass(bloom)
const post = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uFade: { value: 1 }, uFlash: { value: 0 }, uFreeze: { value: 0 }, uVig: { value: 0.5 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uFade, uFlash, uFreeze, uVig; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(.2126,.7152,.0722));
      c = mix(c, vec3(l) * vec3(.86,.96,1.16), uFreeze * .6);
      // washi: long fibres both ways and a fine tooth
      vec2 p = vUv * vec2(1080., 1920.);
      float f = noise(p * vec2(.016,.42)) * .5 + noise(p * vec2(.36,.02) + 9.) * .5;
      float g = hash(floor(p));
      c *= 1. + .1 * (f - .5) + .035 * (g - .5);
      c += (f - .5) * .0035;
      vec2 q = vUv - .5;
      float v = smoothstep(.86, .22, length(q * vec2(1., .8)));
      c *= mix(1. - uVig, 1., v);
      c += uFlash * vec3(1., .86, .62);
      gl_FragColor = vec4(max(c, 0.) * uFade, 1.);
    }`,
})
composer.addPass(post)
composer.addPass(new OutputPass())

function renderAt(t) {
  update(t)
  composer.render()
}

window.FILM = {
  frames: FRAMES, fps: FPS, ready: false,
  renderFrame(f) { renderAt(f / FPS) },
}
build().then(() => {
  const q = new URLSearchParams(location.search)
  const stage = document.getElementById('stage')
  if (q.has('play') || q.has('t')) {
    const fit = () => { const s = Math.min(innerWidth / W, innerHeight / H); stage.style.transform = `scale(${s})` }
    fit()
    addEventListener('resize', fit)
  }
  if (q.has('play')) {
    const t0 = performance.now() - (parseFloat(q.get('play')) || 0) * 1000
    const loop = () => { renderAt(((performance.now() - t0) / 1000) % T.end); requestAnimationFrame(loop) }
    loop()
  } else {
    renderAt(parseFloat(q.get('t')) || 0)
  }
  window.FILM.ready = true
}).catch((e) => { console.error(e); window.FILM.error = String(e && e.stack || e) })
