// Shared by the browser and the Worker: themes, stickers, limits, unlock time.

export const THEMES = [
  { id: 'pine', label: '松', hint: '深緑と金' },
  { id: 'candy', label: '紅白', hint: '赤と白のおめでたい柄' },
  { id: 'frost', label: '雪明かり', hint: '藍と銀' },
  { id: 'cocoa', label: '檜', hint: 'あたたかい木目' },
] as const
export type ThemeId = (typeof THEMES)[number]['id']
export const isTheme = (t: unknown): t is ThemeId => THEMES.some((x) => x.id === t)

export const STICKERS = [
  '🎍', '🐑', '🌄', '🗻', '⛩️', '🌅', '🪁', '🍶', '🍡', '🍘', '🍵', '🍊',
  '🦅', '🍆', '🎴', '🌸', '🎉', '🙏', '🐶', '🐱', '💌', '❤️', '🎁', '🌟',
] as const
/** 3D artwork for each sticker: /stickers/<file>.webp (Microsoft Fluent Emoji 3D, MIT). The emoji stays the stored value. */
export const STICKER_ART: Record<string, { file: string; name: string }> = {
  '🎍': { file: 'kadomatsu', name: '門松' },
  '🐑': { file: 'sheep', name: 'ひつじ' },
  '🌄': { file: 'mountainsun', name: '初日の出' },
  '🗻': { file: 'fuji', name: '富士山' },
  '⛩️': { file: 'shrine', name: '初詣' },
  '🌅': { file: 'sunrise', name: '海の日の出' },
  '🪁': { file: 'kite', name: '凧' },
  '🍶': { file: 'sake', name: 'お屠蘇' },
  '🍡': { file: 'dango', name: 'だんご' },
  '🍘': { file: 'senbei', name: 'おせんべい' },
  '🍵': { file: 'tea', name: 'お茶' },
  '🍊': { file: 'tangerine', name: 'みかん' },
  '🦅': { file: 'eagle', name: '鷹' },
  '🍆': { file: 'eggplant', name: 'なす' },
  '🎴': { file: 'hanafuda', name: '花札' },
  '🌸': { file: 'sakura', name: '桜' },
  '🎉': { file: 'party', name: 'クラッカー' },
  '🙏': { file: 'pray', name: 'お願い' },
  '🐶': { file: 'dog', name: 'いぬ' },
  '🐱': { file: 'cat', name: 'ねこ' },
  '💌': { file: 'letter', name: 'お手紙' },
  '❤️': { file: 'heart', name: 'ハート' },
  '🎁': { file: 'gift', name: 'プレゼント' },
  '🌟': { file: 'glowstar', name: 'きらきら星' },
}
export const isSticker = (s: unknown): s is string => typeof s === 'string' && (STICKERS as readonly string[]).includes(s)

export const LIMITS = {
  name: 30,
  from: 20,
  body: 200,
  bodyLines: 8,
  lettersPerPost: 200,
  postsPerIpPerDay: 12,
  lettersPerIpPerDay: 40,
}

const JST = 9 * 3600_000

/** The New Year a post greets: from October on it is next year's, otherwise this year's (Japan time). */
export function seasonFor(now = Date.now()) {
  const d = new Date(now + JST)
  return d.getUTCMonth() >= 9 ? d.getUTCFullYear() + 1 : d.getUTCFullYear()
}

/** Letters open at 00:00 on January 1 Japan time, for everyone, wherever they are. */
export const unlockAt = (season: number) => Date.UTC(season, 0, 1) - JST
export const isUnlocked = (season: number, now = Date.now()) => now >= unlockAt(season)

/** Every post and letter of a season is deleted from February 1 Japan time. */
export const deleteAt = (season: number) => Date.UTC(season, 1, 1) - JST

/** The zodiac sign of a year, for copy: 2027 is 未 (sheep). */
const ETO = ['申', '酉', '戌', '亥', '子', '丑', '寅', '卯', '辰', '巳', '午', '未']
export const etoOf = (year: number) => ETO[year % 12]

/** A link, an email or a phone number in a letter is refused. */
export function hasContactOrLink(s: string) {
  const t = s.normalize('NFKC')
  return (
    /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|me|ly|gg|app|xyz|info|ru|cn|tk|link|site|online|shop|jp)\b/i.test(t) ||
    /[\w.+-]+@[\w-]+\.[\w.]+/.test(t) ||
    /(\+?\d[\s-]?){9,}/.test(t)
  )
}

/** One line: control characters and runs of spaces collapse. */
export const clean = (s: unknown, max: number) =>
  typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : ''

/** A letter body: line breaks are kept (at most LIMITS.bodyLines lines, no more than one blank line in a row). */
export function cleanBody(s: unknown, max: number) {
  if (typeof s !== 'string') return ''
  return s
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .split('\n')
    .slice(0, LIMITS.bodyLines)
    .join('\n')
    .slice(0, max)
}
