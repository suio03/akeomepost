// Central timing table for 「いちばん長い夜」.
// Visuals (film.js), on-screen text and the score (audio.mjs) all read from here,
// so a pause or a transition is retuned in one place.

export const FPS = 30
export const W = 1080
export const H = 1920

export const T = {
  tap: 1.0, //        thumb lands on 投函する
  freeze: 1.15, //    hyoshigi clack, the room stops
  resume: 4.5, //     time runs again, the note folds into an envelope
  s2: 5.2, //         snow sky over the roofs
  s3: 9.6, //         above the archipelago
  s4: 17.2, //        the wall of pigeonholes
  land: 18.7, //      the letter slots into its cell
  stamp: 19.5, //     the seal comes down
  s5: 22.8, //        the temple bell
  silence: 30.9, //   strike 107 has rung; everything stops
  dawn: 32.3, //      strike 108, midnight
  s7: 39.8, //        New Year's morning
  s8: 46.2, //        black
  card: 50.6, //      end card
  sheep: 52.0, //     the surprise
  fade: 55.3, //      fade back to the opening darkness
  end: 56.0,
}

export const FRAMES = Math.round(T.end * FPS)

// ---- 除夜の鐘: when each of the 108 strikes lands -------------------------
// 1-5 are far away, one per scene. 6-107 accelerate in front of the bell.
// 108 is midnight.
export const STRIKES = (() => {
  const s = [0, 2.4, 6.6, 10.8, 15.0, 19.9] // index = strike number
  const first = T.s5 + 0.5
  const last = T.silence - 0.15
  const gaps = []
  let g = 1.0
  for (let n = 7; n <= 107; n++) {
    gaps.push(Math.max(g, 0.02))
    g *= 0.78
  }
  const sum = gaps.reduce((a, b) => a + b, 0)
  let t = first
  s[6] = t
  for (let n = 7; n <= 107; n++) {
    t += (gaps[n - 7] / sum) * (last - first)
    s[n] = t
  }
  s[108] = T.dawn
  return s
})()

export function strikeCount(t) {
  let n = 0
  for (let i = 1; i <= 108; i++) if (STRIKES[i] <= t) n = i
  return n
}

const KD = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
export function kanji(n) {
  if (n === 0) return '〇'
  let s = ''
  if (n >= 100) { s += '百'; n -= 100 }
  const tens = Math.floor(n / 10)
  if (tens >= 1) s += (tens > 1 ? KD[tens] : '') + '十'
  return s + KD[n % 10]
}

// ---- location label under the counter ------------------------------------
export const PLACES = [
  [0, 'こたつ'],
  [T.s2 + 0.3, '雪の空'],
  [T.s3 + 0.6, '日本の上'],
  [T.s4 + 0.5, 'ポストの中'],
  [T.dawn, '元旦'],
]

// ---- on-screen lines -------------------------------------------------------
// kind: 'display' (vertical Mincho, revealed character by character),
//       'small' (vertical gothic), 'stat' (horizontal figure), 'card' (end card)
// x: right edge of the first column in px, y: top in px (1080x1920 frame).
// Safe area: x 60-928, y 250-1498.
export const CUES = [
  // 1 こたつ
  { t0: 0, t1: 1.3, kind: 'display', size: 86, x: 900, y: 258, cols: ['この一通、', 'どこへ行く？'], instant: true },
  { t0: 0, t1: 1.3, kind: 'small', x: 560, y: 280, cols: ['大晦日　二十三時'], instant: true },
  { t0: 1.7, t1: 2.9, kind: 'display', size: 96, x: 880, y: 300, cols: ['ちょっと待って。'] },
  { t0: 3.3, t1: 4.8, kind: 'display', size: 84, x: 890, y: 300, cols: ['ゆっくり、', '追いかけてみよう。'] },
  // 2 雪の空
  { t0: 6.1, t1: 9.2, kind: 'display', size: 84, x: 890, y: 330, cols: ['あなたの言葉は、', '一通の手紙になる。'] },
  // 3 日本の上
  { t0: 10.4, t1: 16.6, kind: 'stat', x: 460, y: 1020, label: '2004年用の年賀はがき', big: '約44億枚', dimAt: 13.0 },
  { t0: 13.0, t1: 16.6, kind: 'stat', x: 460, y: 1215, label: '2027年用', big: '5.6億枚', note: '出典：日本郵便' },
  { t0: 14.4, t1: 16.8, kind: 'small', x: 925, y: 960, size: 36, cols: ['紙は減った。', '気持ちは、減っていない。'] },
  // 4 ポストの中
  { t0: 19.0, t1: 22.2, kind: 'display', size: 84, x: 900, y: 320, cols: ['届いても、', 'まだ開きません。'], scrim: true },
  { t0: 20.4, t1: 22.4, kind: 'small', x: 560, y: 330, size: 40, cols: ['元旦まで、おあずけ。'], scrim: true },
  // 5 鐘
  { t0: 23.4, t1: 26.1, kind: 'display', size: 92, x: 890, y: 300, cols: ['鐘は百八つ。'], scrim: true },
  { t0: 26.5, t1: 30.4, kind: 'display', size: 84, x: 900, y: 300, cols: ['ひとつ鳴るたび、', '一通届く。'], scrim: true },
  // 6 元旦
  { t0: 34.4, t1: 39.2, kind: 'display', size: 100, x: 668, y: 350, cols: ['あけまして、', 'おめでとう。'], color: '#fffdf8', glow: 'rgba(138,43,18,.55)', step: 0.11 },
  // 7 朝
  { t0: 40.9, t1: 43.5, kind: 'display', size: 58, x: 915, y: 290, cols: ['去年の元日、', '届いた年賀状は', 'ひとり約３通。'], color: '#1f2433', glow: 'rgba(255,253,248,.9)' },
  { t0: 43.9, t1: 45.9, kind: 'display', size: 72, x: 895, y: 290, cols: ['あなたには、', '何通届くだろう。'], color: '#1f2433', glow: 'rgba(255,253,248,.9)' },
  // 8 黒
  { t0: 46.9, t1: 48.6, kind: 'display', size: 88, x: 590, y: 520, cols: ['ただの文字だ。'], step: 0.09 },
  { t0: 49.0, t1: T.fade + 0.2, kind: 'display', size: 64, x: 630, y: 262, cols: ['でも、元旦まで', '待っていてくれた。'], step: 0.08 },
  { t0: T.card, t1: T.fade + 0.2, kind: 'card', x: 540, y: 930 },
]

// ---- helpers shared by both sides -----------------------------------------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const ramp = (t, a, b) => clamp((t - a) / (b - a))
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x) }
export const smoother = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10) }
export const lerp = (a, b, k) => a + (b - a) * k

// Time that stops while the room is frozen (1.15 s to 4.5 s).
export function roomTime(t) {
  if (t < T.freeze) return t
  if (t < T.resume) return T.freeze
  return T.freeze + (t - T.resume)
}
// Snow hangs still in the silence before the 108th strike.
export function snowTime(t) {
  if (t < T.silence) return t
  if (t < T.dawn) return T.silence + (t - T.silence) * 0.04
  return T.silence + (T.dawn - T.silence) * 0.04 + (t - T.dawn)
}
