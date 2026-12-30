// The score for 「いちばん長い夜」, synthesized from the timing table: temple bell,
// koto, shakuhachi, taiko, hyoshigi, suzu. No samples, no narration.
//   node audio.mjs  ->  out/score.wav (48 kHz stereo, about -14 LUFS)
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { T, STRIKES } from './timing.js'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(DIR, 'out')
const SR = 48000
const N = Math.ceil(T.end * SR)
const TAU = Math.PI * 2

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const R = rng(2027)
const noise = () => R() * 2 - 1
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))

// Two mixes: everything before the 108th strike (ducked for the silence), and everything from it on.
const mk = () => ({ L: new Float32Array(N), R: new Float32Array(N), S: new Float32Array(N) })
const A = mk(), B = mk()
let bus = A
const pans = (pan) => [Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)]
function writer(t0, pan = 0, send = 0.3) {
  const i0 = Math.round(t0 * SR)
  const [l, r] = pans(pan)
  const b = bus
  return (k, v) => {
    const i = i0 + k
    if (i < 0 || i >= N) return
    b.L[i] += v * l
    b.R[i] += v * r
    b.S[i] += v * send
  }
}
function biquadBP(fc, q) {
  const w = (TAU * fc) / SR, al = Math.sin(w) / (2 * q), c = Math.cos(w)
  const a0 = 1 + al
  return { b0: al / a0, b2: -al / a0, a1: (-2 * c) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 }
}
function bpRun(f, x) {
  const y = f.b0 * x + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2
  f.x2 = f.x1; f.x1 = x; f.y2 = f.y1; f.y1 = y
  return y
}

// ---------------------------------------------------------------- instruments
const BELL = [[0.5, 0.5, 1.0], [1, 1, 0.9], [1.19, 0.5, 0.7], [1.5, 0.3, 0.6], [2, 0.45, 0.5], [2.51, 0.26, 0.4], [2.66, 0.2, 0.34], [3.01, 0.18, 0.28], [4.16, 0.12, 0.2], [5.43, 0.08, 0.14]]
function bell(t0, { f = 110, gain = 0.5, decay = 6, bright = 1, pan = 0, send = 0.5 } = {}) {
  const w = writer(t0, pan, send)
  const len = Math.min(Math.round(decay * 1.3 * SR), N)
  BELL.forEach(([ratio, amp, dm], pi) => {
    const a = amp * Math.pow(bright, pi / 2.5) * gain
    const tau = decay * dm * 0.22
    const n = Math.min(len, Math.round(tau * 7 * SR))
    for (const det of [-0.33, 0.33]) {
      const om = (TAU * (f * ratio + det * (1 + pi * 0.4))) / SR
      const ph = pi * 1.7 + det
      for (let k = 0; k < n; k++) {
        const t = k / SR
        w(k, 0.5 * a * Math.sin(om * k + ph) * Math.exp(-t / tau) * (1 - Math.exp(-t * 500)))
      }
    }
  })
  // the log meeting the bronze
  let lp = 0
  for (let k = 0; k < SR * 0.05; k++) {
    lp += 0.12 * (noise() - lp)
    w(k, lp * gain * 0.9 * bright * Math.exp(-k / (SR * 0.012)))
  }
}
function koto(t0, f, { gain = 0.3, pan = 0, send = 0.35, bright = 0.6, t60 = 3.2 } = {}) {
  const w = writer(t0, pan, send)
  const Lf = SR / f
  const L = Math.floor(Lf)
  const frac = Lf - L
  const buf = new Float32Array(L + 1)
  let lp = 0
  for (let i = 0; i <= L; i++) { lp += bright * (noise() - lp); buf[i] = lp }
  // plucked near the bridge: comb out some harmonics
  const pick = Math.max(1, Math.round(L * 0.13))
  const init = Float32Array.from(buf)
  for (let i = 0; i <= L; i++) buf[i] = init[i] - 0.8 * init[(i + pick) % (L + 1)]
  const damp = Math.pow(10, (-3 * Lf) / (SR * t60))
  const n = Math.round(t60 * 1.3 * SR)
  let idx = 0, prev = 0
  for (let k = 0; k < n; k++) {
    const cur = buf[idx]
    const nxt = buf[(idx + 1) % (L + 1)]
    const out = cur * (1 - frac) + nxt * frac
    buf[idx] = damp * (0.5 * cur + 0.5 * prev)
    prev = cur
    idx = (idx + 1) % (L + 1)
    w(k, out * gain * 1.6)
  }
}
function shaku(t0, dur, f, { gain = 0.12, pan = 0, send = 0.5 } = {}) {
  const w = writer(t0, pan, send)
  const bp = biquadBP(f * 2.1, 3)
  let ph = 0, fl = 0
  const n = Math.round((dur + 0.4) * SR)
  for (let k = 0; k < n; k++) {
    const t = k / SR
    const scoop = -0.028 * Math.exp(-t / 0.07)
    const vib = 0.006 * clamp((t - dur * 0.35) / (dur * 0.4)) * Math.sin(TAU * 5.1 * t)
    ph += (TAU * f * (1 + scoop + vib)) / SR
    fl += 0.0008 * (noise() - fl)
    const env = clamp(t / 0.14) * clamp((dur + 0.4 - t) / 0.4) * (0.85 + 6 * fl)
    const tone = Math.sin(ph) + 0.32 * Math.sin(2 * ph + 0.4) + 0.16 * Math.sin(3 * ph) + 0.05 * Math.sin(4 * ph)
    const breath = bpRun(bp, noise()) * (0.9 + 2.2 * Math.exp(-t / 0.09))
    w(k, (tone * 0.75 + breath * 0.55) * env * gain)
  }
}
function clack(t0, { gain = 0.5, pan = 0, f = 1180, send = 0.5 } = {}) {
  const w = writer(t0, pan, send)
  for (let k = 0; k < SR * 0.16; k++) {
    const t = k / SR
    const body = Math.sin(TAU * f * t) * Math.exp(-t / 0.018) + 0.6 * Math.sin(TAU * f * 1.83 * t) * Math.exp(-t / 0.012) + 0.35 * Math.sin(TAU * f * 2.74 * t) * Math.exp(-t / 0.008)
    w(k, (body * 0.6 + noise() * Math.exp(-t / 0.0025) * 0.8) * gain)
  }
}
function taiko(t0, { gain = 0.5, f = 82, pan = 0, send = 0.4, len = 0.22 } = {}) {
  const w = writer(t0, pan, send)
  let ph = 0, lp = 0
  for (let k = 0; k < SR * len * 5; k++) {
    const t = k / SR
    ph += (TAU * f * (1 + 0.9 * Math.exp(-t / 0.03))) / SR
    lp += 0.2 * (noise() - lp)
    const v = Math.sin(ph) * Math.exp(-t / len) + lp * 1.4 * Math.exp(-t / 0.012)
    w(k, Math.tanh(v * 1.6) * gain * 0.8)
  }
}
function whoosh(t0, dur, { gain = 0.15, f0 = 400, f1 = 2400, pan0 = 0, pan1 = 0, send = 0.3 } = {}) {
  const i0 = Math.round(t0 * SR), n = Math.round(dur * SR)
  let bp = biquadBP(f0, 1.4)
  for (let k = 0; k < n; k++) {
    const u = k / n
    if (k % 64 === 0) {
      const f = f0 * Math.pow(f1 / f0, Math.sin(u * Math.PI))
      const nb = biquadBP(f, 1.4)
      Object.assign(bp, { b0: nb.b0, b2: nb.b2, a1: nb.a1, a2: nb.a2 })
    }
    const v = bpRun(bp, noise()) * Math.pow(Math.sin(u * Math.PI), 2) * gain * 3
    const [l, r] = pans(pan0 + (pan1 - pan0) * u)
    const i = i0 + k
    if (i >= 0 && i < N) { bus.L[i] += v * l; bus.R[i] += v * r; bus.S[i] += v * send }
  }
}
function paper(t0, { gain = 0.2, dur = 0.2, pan = 0, send = 0.2 } = {}) {
  const w = writer(t0, pan, send)
  let prev = 0, env = 0, target = 1
  for (let k = 0; k < SR * dur; k++) {
    const t = k / SR
    if (k % 190 === 0) target = R() * R() * 2
    env += 0.02 * (target - env)
    const x = noise()
    const hp = x - prev
    prev = x
    w(k, hp * env * gain * Math.sin((Math.PI * t) / dur))
  }
}
function ping(t0, f, { gain = 0.08, pan = 0, decay = 0.5, send = 0.6 } = {}) {
  const w = writer(t0, pan, send)
  for (let k = 0; k < SR * decay * 5; k++) {
    const t = k / SR
    w(k, (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2.01 * t) * Math.exp(-t / (decay * 0.4))) * Math.exp(-t / decay) * (1 - Math.exp(-t * 900)) * gain)
  }
}
function suzu(t0, { gain = 0.1, pan = 0, dur = 0.2, send = 0.4 } = {}) {
  const w = writer(t0, pan, send)
  const fs_ = [2637, 3340, 4186, 5010, 6272, 7458].map((f) => f * (0.98 + R() * 0.04))
  let gate = 1
  for (let k = 0; k < SR * dur * 5; k++) {
    const t = k / SR
    if (k % 620 === 0) gate = 0.35 + R() * 0.65
    let v = 0
    for (let j = 0; j < fs_.length; j++) v += Math.sin(TAU * fs_[j] * t + j) / (1 + j * 0.35)
    w(k, v * gate * Math.exp(-t / dur) * gain * 0.4)
  }
}
function pad(t0, t1, freqs, { gain = 0.05, fi = 1.5, fo = 1.2, send = 0.5 } = {}) {
  const w = writer(t0, 0, send)
  const n = Math.round((t1 - t0) * SR)
  freqs.forEach((f, j) => {
    for (const det of [-0.6, 0.6]) {
      const om = (TAU * (f + det)) / SR
      for (let k = 0; k < n; k++) {
        const t = k / SR
        const env = clamp(t / fi) * clamp((t1 - t0 - t) / fo)
        w(k, Math.sin(om * k + j) * env * env * gain * (0.8 + 0.2 * Math.sin(TAU * 0.13 * t + j)) / (1 + j * 0.25))
      }
    }
  })
}
function bed(t0, t1, { gain = 0.03, fc = 420, q = 0.8, fi = 1, fo = 1, wob = 0.25 } = {}) {
  const i0 = Math.round(t0 * SR), n = Math.round((t1 - t0) * SR)
  const bpL = biquadBP(fc, q), bpR = biquadBP(fc * 1.12, q)
  for (let k = 0; k < n; k++) {
    const t = k / SR
    const env = clamp(t / fi) * clamp((t1 - t0 - t) / fo) * (1 + wob * Math.sin(TAU * 0.21 * t)) * gain * 4
    const i = i0 + k
    if (i >= N) break
    bus.L[i] += bpRun(bpL, noise()) * env
    bus.R[i] += bpRun(bpR, noise()) * env
  }
}

// ---------------------------------------------------------------------- notes
const D3 = 146.83, Eb3 = 155.56, G3 = 196, A3 = 220, Bb3 = 233.08, B3 = 246.94
const D4 = 293.66, Eb4 = 311.13, E4 = 329.63, Fs4 = 369.99, G4 = 392, A4 = 440, Bb4 = 466.16, B4 = 493.88
const D5 = 587.33, E5 = 659.26, Fs5 = 739.99, A5 = 880, B5 = 987.77, D6 = 1174.66

// ------------------------------------------------------------ 1: the room
bus = A
{ // the hum of a warm room, cut dead by the clack
  const n = Math.round(T.freeze * SR)
  let br = 0
  for (let k = 0; k < n; k++) {
    const t = k / SR
    br += 0.02 * (noise() - br)
    const cut = clamp((T.freeze - t) / 0.004)
    const v = (0.02 * Math.sin(TAU * 60 * t) + 0.012 * Math.sin(TAU * 120 * t) + 0.006 * Math.sin(TAU * 180 * t) + br * 0.35) * cut
    A.L[k] += v; A.R[k] += v
  }
}
koto(0.02, D4, { gain: 0.32, pan: -0.2 })
koto(0.42, A3, { gain: 0.22, pan: 0.2 })
clack(T.tap, { gain: 0.1, f: 2300, send: 0.1 }) // the tap on the glass
clack(T.freeze, { gain: 0.7, send: 0.8 }) // 拍子木: time stops
ping(T.freeze + 0.02, D6, { gain: 0.035, decay: 1.6 })
{ // a low drone under the whole journey, until the silence
  const i0 = Math.round(T.freeze * SR), i1 = Math.round((T.silence + 0.3) * SR)
  for (let i = i0; i < i1; i++) {
    const t = i / SR
    const g = 0.03 + 0.05 * clamp((t - T.freeze) / 8) + 0.07 * clamp((t - T.s5) / (T.silence - T.s5))
    const v = (Math.sin(TAU * 73.42 * t) + 0.6 * Math.sin(TAU * 73.9 * t) + 0.45 * Math.sin(TAU * 110 * t) + 0.2 * Math.sin(TAU * 146.83 * t + 1)) * g * clamp((t - T.freeze) / 0.6) * 0.5
    A.L[i] += v; A.R[i] += v
  }
}
koto(T.freeze + 0.75, D5, { gain: 0.12, pan: 0.3, t60: 2 })
koto(3.35, A4, { gain: 0.16, pan: -0.2 })
koto(3.95, Bb4, { gain: 0.14, pan: 0.2 })
paper(T.resume + 0.05, { gain: 0.3, dur: 0.5 }) // folded into an envelope
whoosh(5.0, 1.3, { gain: 0.11, f0: 500, f1: 2600, pan0: 0.2, pan1: -0.7 })

// the first five strikes come from far away and get nearer
const FAR = [0, 0.13, 0.17, 0.22, 0.3, 0.5]
for (let k = 1; k <= 5; k++) bell(STRIKES[k], { f: 104, gain: FAR[k], decay: 5 + k * 0.4, bright: 0.45 + k * 0.1, pan: -0.5 + k * 0.08, send: 0.9 - k * 0.07 })

// ---------------------------------------------------- 2: over the roofs
bed(5.2, 17.6, { gain: 0.022, fc: 380, fi: 1.5, fo: 1.2 }) // wind
;[[5.6, D4], [6.15, A4], [6.7, Bb4], [7.4, A4], [8.0, G4], [8.55, Eb4], [9.1, D4]].forEach(([t, f], i) => koto(t, f, { gain: 0.26, pan: (i % 2 ? 0.25 : -0.25) }))
shaku(6.3, 2.5, A4, { gain: 0.085, pan: 0.3 })

// ------------------------------------------------- 3: above the islands
{
  const pat = [D3, A3, D4, Eb4, G4, A4, Bb4, A4, G4, Eb4, D4, A3]
  let i = 0
  for (let t = 9.9; t < 16.7; t += 0.34, i++) koto(t, pat[i % pat.length], { gain: 0.17 + 0.05 * Math.sin(i * 0.5), pan: Math.sin(i * 1.3) * 0.4, t60: 2.4 })
  const hi = [D6, 1244.5, 1568, 1760, 1864.7, 2349.3]
  for (let j = 0; j < 46; j++) ping(10.3 + R() * 7.2, hi[Math.floor(R() * hi.length)], { gain: 0.012 + R() * 0.014, pan: R() * 1.6 - 0.8, decay: 0.35 })
}
shaku(11.9, 2.7, D5, { gain: 0.075, pan: -0.3 })
shaku(14.9, 1.7, Bb4, { gain: 0.07, pan: -0.3 })

// --------------------------------------------------------- 4: the wall
whoosh(17.0, 1.7, { gain: 0.1, f0: 2200, f1: 500, pan0: 0.6, pan1: 0 })
;[Bb4, A4, G4, Eb4, D4].forEach((f, i) => koto(17.75 + i * 0.11, f, { gain: 0.2, pan: 0.4 - i * 0.2, t60: 2 }))
clack(T.land, { gain: 0.22, f: 520, send: 0.4 })
paper(T.land, { gain: 0.25, dur: 0.22 })
taiko(T.stamp, { gain: 0.5, f: 70, len: 0.16 }) // the seal
clack(T.stamp, { gain: 0.14, f: 800, send: 0.3 })
;[[20.7, D4], [21.5, Eb4], [22.1, D3]].forEach(([t, f]) => koto(t, f, { gain: 0.22 }))

// --------------------------------------------- 5: one hundred and eight
whoosh(22.3, 1.4, { gain: 0.07, f0: 600, f1: 1600, pan0: 0.5, pan1: -0.3 })
for (let k = 6; k <= 107; k++) {
  const gap = STRIKES[Math.min(k + 1, 107)] - STRIKES[k] || 0.02
  const dense = clamp(gap / 0.7)
  const prog = (STRIKES[k] - T.s5) / (T.silence - T.s5)
  bell(STRIKES[k], { f: 104, gain: 0.16 + 0.34 * dense, decay: clamp(gap * 5, 0.5, 6), bright: 0.9 + 0.4 * prog, pan: -0.15, send: 0.5 })
  if (k % 2 === 0 || gap > 0.3) ping(STRIKES[k] + 0.06, [D6, 1568, 1760, 2349.3][k % 4], { gain: 0.014 + 0.012 * prog, pan: (k % 5) / 2.5 - 0.8, decay: 0.3 })
}
{ // taiko under the count: single beats, then a roll that climbs into the silence
  for (let k = 6; k <= 107; k++) {
    const gap = STRIKES[Math.min(k + 1, 107)] - STRIKES[k]
    if (gap > 0.24) taiko(STRIKES[k] + gap * 0.5, { gain: 0.16, f: 76 })
  }
  let t = T.silence - 3.2, i = 0
  while (t < T.silence - 0.06) {
    const u = (t - (T.silence - 3.2)) / 3.2
    taiko(t, { gain: 0.07 + 0.42 * u * u, f: 74 + (i % 2) * 6, pan: i % 2 ? 0.25 : -0.25, len: 0.12 })
    t += 0.17 - 0.09 * u
    i++
  }
  taiko(T.silence - 0.03, { gain: 0.8, f: 62, len: 0.2 })
}

// ------------------------------------------------- 6: the 108th strike
bus = B
bell(T.dawn, { f: 98, gain: 0.95, decay: 9, bright: 1.25, send: 0.7 })
taiko(T.dawn, { gain: 0.7, f: 58, len: 0.3 })
;[D4, E4, Fs4, A4, B4, D5, E5, Fs5, A5, B5, D6].forEach((f, i) => koto(T.dawn + 0.1 + i * 0.055, f, { gain: 0.2, pan: -0.6 + i * 0.12, bright: 0.8, t60: 2.6 }))
;[D3, A3, D4, Fs4, A4, D5].forEach((f, i) => koto(T.dawn + 0.85 + i * 0.035, f, { gain: 0.3, pan: -0.3 + i * 0.12, bright: 0.8, t60: 4 }))
pad(T.dawn, T.s8 + 0.5, [146.83, 220, 293.66, 369.99, 440], { gain: 0.03, fi: 1.6, fo: 1.6 })
shaku(T.dawn + 1.5, 1.2, A4, { gain: 0.1, pan: 0.2 })
shaku(T.dawn + 2.75, 0.55, B4, { gain: 0.1, pan: 0.2 })
shaku(T.dawn + 3.35, 1.7, D5, { gain: 0.11, pan: 0.2 })
shaku(T.dawn + 5.2, 0.5, B4, { gain: 0.09, pan: 0.2 })
shaku(T.dawn + 5.75, 1.4, A4, { gain: 0.09, pan: 0.2 })
{
  const mel = [D4, Fs4, A4, B4, A4, Fs4, E4, D4, Fs4, A4, D5, B4]
  mel.forEach((f, i) => koto(T.dawn + 1.9 + i * 0.44, f, { gain: 0.2, pan: i % 2 ? 0.35 : -0.35, t60: 2.6 }))
  const hi = [D6, 1318.5, 1480, 1760, 1975.5, 2349.3]
  for (let j = 0; j < 54; j++) ping(T.dawn + 0.2 + R() * 5.2, hi[Math.floor(R() * hi.length)], { gain: 0.01 + R() * 0.016, pan: R() * 1.8 - 0.9, decay: 0.3 })
  for (let j = 0; j < 14; j++) paper(T.dawn + 0.25 + R() * 2.2, { gain: 0.07, dur: 0.16, pan: R() * 1.6 - 0.8 })
}

// -------------------------------------------------- 7: the next morning
whoosh(T.s7 - 0.7, 1.4, { gain: 0.05, f0: 700, f1: 1500, pan0: 0.5, pan1: -0.4 })
;[[0.4, D4], [1.0, A4], [1.6, Fs4], [2.2, E4], [3.1, D4], [3.7, B3], [4.3, D4], [4.9, A3], [5.5, D3]].forEach(([t, f], i) => koto(T.s7 + t, f, { gain: 0.24, pan: i % 2 ? 0.2 : -0.2 }))
for (const dt of [1.5, 2.75, 4.0]) paper(T.s7 + dt + 0.05, { gain: 0.22, dur: 0.3, pan: 0.3 })

// ------------------------------------------- 8: the one who waited
koto(T.s8 + 0.8, D3, { gain: 0.2, t60: 4 })
koto(49.05, A3, { gain: 0.16, pan: -0.2 })
koto(49.7, D4, { gain: 0.16, pan: 0.2 })
;[D3, A3, D4, Fs4].forEach((f, i) => koto(T.card + i * 0.06, f, { gain: 0.2, pan: -0.2 + i * 0.13, t60: 4 }))
ping(T.card + 0.3, D6, { gain: 0.02, decay: 1.2 })
for (let k = 1; k <= 4; k++) { // the sheep hops in, a shrine bell at its neck
  suzu(T.sheep + 0.325 * k, { gain: 0.11, pan: 0.6 - k * 0.12 })
  taiko(T.sheep + 0.325 * k, { gain: 0.05, f: 140, len: 0.05, send: 0.1 })
}
paper(T.sheep + 1.65, { gain: 0.16, dur: 0.22 })
suzu(T.sheep + 1.5, { gain: 0.08, dur: 0.35 }) // the bow
suzu(T.sheep + 1.75, { gain: 0.06, dur: 0.3 })
for (let k = 1; k <= 5; k++) suzu(T.sheep + 2.1 + 0.24 * k, { gain: 0.1 * (1 - k * 0.13), pan: 0.1 - k * 0.18 })
koto(T.fade - 0.25, D5, { gain: 0.12, t60: 2 })

// --------------------------------------------------------------- reverb
function reverb(b, wet) {
  const combs = [1687, 1601, 2053, 2251, 1783, 1933], aps = [347, 113, 37]
  for (const [ch, off] of [[b.L, 0], [b.R, 29]]) {
    const acc = new Float32Array(N)
    for (const d0 of combs) {
      const d = d0 + off, buf = new Float32Array(d)
      let idx = 0, lp = 0
      for (let i = 0; i < N; i++) {
        const y = buf[idx]
        lp += 0.32 * (y - lp)
        buf[idx] = b.S[i] + lp * 0.87
        idx = (idx + 1) % d
        acc[i] += y
      }
    }
    for (const d0 of aps) {
      const d = d0 + off, buf = new Float32Array(d)
      let idx = 0
      for (let i = 0; i < N; i++) {
        const x = acc[i], y = buf[idx]
        buf[idx] = x + y * 0.5
        acc[i] = y - x * 0.5
        idx = (idx + 1) % d
      }
    }
    for (let i = 0; i < N; i++) ch[i] += acc[i] * wet
  }
}
reverb(A, 0.085)
reverb(B, 0.085)

// The silence before the last strike: everything before it drops away.
const mixL = new Float32Array(N), mixR = new Float32Array(N)
for (let i = 0; i < N; i++) {
  const t = i / SR
  const duck = 1 - 0.965 * clamp((t - T.silence) / 0.16) - 0.035 * clamp((t - T.dawn) / 0.5)
  const fade = clamp((T.end - 0.08 - t) / (T.end - 0.08 - T.fade))
  mixL[i] = (A.L[i] * duck + B.L[i]) * fade
  mixR[i] = (A.R[i] * duck + B.R[i]) * fade
}

// ------------------------------------------------------- write + loudness
fs.mkdirSync(OUT, { recursive: true })
const raw = path.join(OUT, 'score-raw.wav')
const final = path.join(OUT, 'score.wav')
const KNEE = 0.4, CEIL = 0.6 // soft clip: nothing leaves above CEIL, so AAC overshoot stays under 0 dBFS
const clip = (x) => {
  const a = Math.abs(x)
  return a <= KNEE ? x : Math.sign(x) * (KNEE + (CEIL - KNEE) * Math.tanh((a - KNEE) / (CEIL - KNEE)))
}
function write(gain) {
  const data = Buffer.alloc(N * 8)
  for (let i = 0; i < N; i++) { data.writeFloatLE(clip(mixL[i] * gain), i * 8); data.writeFloatLE(clip(mixR[i] * gain), i * 8 + 4) }
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24)
  h.writeUInt32LE(SR * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40)
  fs.writeFileSync(raw, Buffer.concat([h, data]))
}
function loudness(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' })
  const sum = r.stderr.slice(r.stderr.lastIndexOf('Summary:'))
  return { I: parseFloat(/I:\s+(-?[\d.]+) LUFS/.exec(sum)[1]), peak: parseFloat(/Peak:\s+(-?[\d.]+) dBFS/.exec(sum)[1]) }
}
const TARGET = -14
let db = 0, m
for (let pass = 0; pass < 8; pass++) {
  write(Math.pow(10, db / 20))
  m = loudness(raw)
  if (Math.abs(m.I - TARGET) < 0.2) break
  db += TARGET - m.I
}
spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-ar', String(SR), '-c:a', 'pcm_s16le', final])
fs.rmSync(raw)
console.log(`${m.I} LUFS, true peak ${m.peak} dBFS, gain ${db.toFixed(1)} dB`)
