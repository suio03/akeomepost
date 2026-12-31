/** The apps and browsers a post can be made in, with the names people know them by. 'pc': any browser on a computer. */
export const MADE_IN = {
  line: 'LINE', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', x: 'X', google: 'Googleアプリ',
  safari: 'Safari', chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', samsung: 'Samsungのブラウザ', pc: 'パソコン',
} as const
export type MadeIn = keyof typeof MADE_IN
export const isMadeIn = (v: unknown): v is MadeIn => typeof v === 'string' && Object.hasOwn(MADE_IN, v)

/** Which of them a User-Agent belongs to, or null. The apps come first: their User-Agents also name Safari or Chrome. */
export function madeInOf(ua: string): MadeIn | null {
  if (/\bLine\//i.test(ua)) return 'line'
  if (/Instagram/i.test(ua)) return 'instagram'
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'facebook'
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'tiktok'
  if (/Twitter/i.test(ua)) return 'x'
  if (/\bGSA\//.test(ua)) return 'google'
  if (/EdgiOS|EdgA\//.test(ua)) return 'edge'
  if (/FxiOS|Android.*Firefox\//.test(ua)) return 'firefox'
  if (/SamsungBrowser/.test(ua)) return 'samsung'
  if (/CriOS/.test(ua)) return 'chrome'
  // Another app's own browser: its name is not known.
  if (/; wv\)/.test(ua)) return null
  if (/Android/.test(ua)) return /Chrome\//.test(ua) ? 'chrome' : null
  // An iPad's Safari calls itself a Macintosh, so Safari is never called a computer.
  if (/Version\/[\d.]+.*Safari\//.test(ua)) return 'safari'
  if (/iPhone|iPad|iPod/.test(ua)) return null
  return /Windows|Macintosh|CrOS|X11/.test(ua) ? 'pc' : null
}
