// Shared by the browser and the Worker: themes, stickers, limits, unlock time.

export const THEMES = [
  { id: 'frost', label: '初日の出', hint: '藍の空と朱の日の出' },
  { id: 'candy', label: '紅白', hint: '朱塗りのお重と金' },
  { id: 'pine', label: '松', hint: '黒漆と松の緑' },
  { id: 'cocoa', label: '檜', hint: 'あたたかい木目' },
] as const
export type ThemeId = (typeof THEMES)[number]['id']
export const isTheme = (t: unknown): t is ThemeId => THEMES.some((x) => x.id === t)
/** Looks an owner earns as letters arrive: the post can wear one once it holds `at` letters. Not offered when making a post. */
export const REWARD_THEMES = [
  { id: 'take', label: '竹', hint: '青竹のすがすがしい緑', at: 3 },
  { id: 'ume', label: '梅', hint: '紅梅のあかるい桃色', at: 5 },
  { id: 'kin', label: '金屏風', hint: '金箔のかがやき', at: 10 },
  { id: 'fuji', label: '赤富士', hint: '朝やけにそまる富士', at: 20 },
] as const
export type RewardId = (typeof REWARD_THEMES)[number]['id']
/** Letters a post must hold to wear `theme`: 0 for the looks open to all, null for no such look. */
export const themeNeeds = (theme: unknown): number | null =>
  isTheme(theme) ? 0 : (REWARD_THEMES.find((x) => x.id === theme)?.at ?? null)

/** The stamps a friend can put on a letter, in picker order. The id is the stored value and the file name. */
export const STICKERS = [
  'hitsuji', 'kagamimochi', 'kadomatsu', 'hatsuhinode', 'fuji', 'torii', 'tsuru', 'kame',
  'ume', 'matsu', 'takarabune', 'daruma', 'manekineko', 'shishimai', 'hagoita', 'tako',
  'koma', 'sensu', 'omikuji', 'ema', 'hamaya', 'osechi', 'otoso', 'otoshidama',
] as const
/**
 * The stamps the form shows at first, most used first; the rest open behind ほかの切手. Of the 955 letters up to
 * 2026-12-25 the eight then shown were on 81% (hitsuji, the one a new letter starts with, on 43%). Since 2026-12-27
 * two foil stamps, now free, stand in for hatsuhinode and torii.
 */
export const TOP_STICKERS: readonly string[] = ['hitsuji', 'manekineko', 'kin-tai', 'ume', 'fuji', 'niji-hitsuji', 'kagamimochi', 'otoshidama']
const NAMES: Record<(typeof STICKERS)[number], string> = {
  hitsuji: '干支のひつじ', kagamimochi: '鏡餅', kadomatsu: '門松', hatsuhinode: '初日の出', fuji: '富士山', torii: '初詣',
  tsuru: '鶴', kame: '亀', ume: '梅', matsu: '松', takarabune: '宝船', daruma: 'だるま', manekineko: '招き猫',
  shishimai: '獅子舞', hagoita: '羽子板', tako: '凧', koma: 'こま', sensu: '扇', omikuji: 'おみくじ', ema: '絵馬',
  hamaya: '破魔矢', osechi: 'おせち', otoso: 'お屠蘇', otoshidama: 'お年玉',
}
/**
 * 記念切手: stamps printed on foil paper, free for every writer since 2026-12-27 (until then sold as a set, PASS).
 * `foil` is the paper: gold leaf or aurora.
 * The id is the stored value; `file` is the artwork it shares with /stickers.
 */
export const SPECIAL_STAMPS = [
  { id: 'kin-taka', file: 'taka', name: '金の鷹', foil: 'leaf' },
  { id: 'kin-nasu', file: 'nasu', name: '金のなす', foil: 'leaf' },
  { id: 'kin-tai', file: 'tai', name: '金の鯛', foil: 'leaf' },
  { id: 'kin-kozuchi', file: 'kozuchi', name: '金の小槌', foil: 'leaf' },
  { id: 'niji-usagi', file: 'yukiusagi', name: 'オーロラの雪うさぎ', foil: 'aurora' },
  { id: 'niji-hitsuji', file: 'yumehitsuji', name: 'オーロラのひつじ', foil: 'aurora' },
] as const
/** The foil a stamp is printed on, or null for an ordinary one. */
export const foilOf = (s: unknown): 'leaf' | 'aurora' | null => SPECIAL_STAMPS.find((x) => x.id === s)?.foil ?? null
export const isSpecialStamp = (s: unknown): s is string => foilOf(s) !== null
/** 記念切手セット: one payment covers every letter the buyer writes in that season. Yen, tax included. */
export const PASS = { yen: 500 } as const

/**
 * 歌の贈りもの: a writer pays to have their letter sung for the post's owner, in one of three styles. Two versions are
 * made. `music` is what the song maker is told; /song/sample-<id>.mp3 is the chorus of a song in that style.
 */
/** Said next to every price: what a payment here is not. */
export const PAY_ONCE = '1回かぎりのお支払い・自動更新なし・登録不要'

export const SONG = {
  yen: 900,
  /** Runs per song, counting the first: a song that fails this often stops and is refunded by hand. */
  tries: 3,
  /** Runs started in a day over all posts; past it paid songs wait. A stop on what the song makers can cost in a day. */
  runsPerDay: 400,
  /** Seconds between two questions to the song maker about one run, however often the page asks. */
  askEvery: 3,
  /** How the owner's name is sung. */
  callName: 12,
  styles: [
    { id: 'wafu', name: '和風ポップ', note: '箏と和太鼓で、お正月らしく', music: 'wafu pop, koto, shakuhachi and taiko drums over a modern pop beat, festive Japanese New Year, bright and hopeful, sung in 日本語' },
    { id: 'ballad', name: 'あたたかいバラード', note: 'ギターとピアノで、しっとり', music: 'warm J-pop ballad, acoustic guitar and soft piano, gentle, heartfelt, thankful, sung in 日本語' },
    { id: 'party', name: 'にぎやかポップ', note: '明るく元気に、お祝いムード', music: 'upbeat J-pop idol pop, bright synths, handclaps, celebratory, energetic and cheerful, sung in 日本語' },
  ],
} as const
/**
 * お守り: a writer pays to hang a charm on their letter. /omamori/<id>.webp is the picture with an empty label; `label`
 * is written on it by the page. `wish` is what the kind says to the owner. These are our own ornaments, not a shrine's.
 */
export const OMAMORI = {
  yen: 300,
  /** The lower price of experiment charm_sheet's arm preview_100. */
  trialYen: 100,
  /**
   * Experiment charm_ladder: the same charm in three grades, each at its own price. No silver or grey one: a charm
   * without colour reads as mourning (grey and silver-only mizuhiki are for condolences), and three avoids the number four. The first is the plain one, at `yen`
   * (or `trialYen`). A higher grade looks richer wherever the charm is shown (.charm[data-grade] in styles.css).
   */
  grades: [
    { id: 'nami', label: 'ふつう', yen: 300, says: 'いつものお守り' },
    { id: 'kin', label: '金', yen: 980, says: '金色に光るお守り' },
    { id: 'dai', label: '特大', yen: 2980, says: '金色で大きく、後光がさすお守り' },
  ],
  kinds: [
    { id: 'kenko', label: '健康祈願', short: '健康', wish: '元気に一年すごせますように' },
    { id: 'kaiun', label: '開運招福', short: '開運', wish: 'いいことがたくさんありますように' },
    { id: 'gokaku', label: '合格祈願', short: '合格', wish: '試験に合格しますように' },
    { id: 'hissho', label: '必勝祈願', short: '必勝', wish: 'ここ一番で勝てますように' },
    { id: 'kinun', label: '金運上昇', short: '金運', wish: 'お金に恵まれますように' },
    { id: 'enmusubi', label: '縁結び', short: '縁結び', wish: 'すてきなご縁がありますように' },
  ],
} as const
/**
 * 特別版カード: the owner pays once for the post. Now: a gold mark on the card and the choice of who stands on it.
 * From New Year's Day: one song made from the letters the owner picks (`pickMin` to `pickMax`), and words from them on the card.
 */
/**
 * 早めに読む: the owner pays to open letters before New Year. One letter, or every letter of the post (those that arrive
 * later too). A letter already bought takes its price off the whole post, down to `floor`.
 */
export const EARLY = {
  control: { one: 300, all: 980, floor: 300 },
  low: { one: 100, all: 300, floor: 100 },
}
/** Stable 50/50 assignment across visits and wallet handoffs. Only the server has the owner's SHA-256 hex digest. */
export function earlyQuote(ownerHash: string, singles: number) {
  const arm = parseInt(ownerHash[0], 16) < 8 ? 'control' : 'low'
  const price = EARLY[arm]
  return { arm, one: price.one, all: Math.max(price.floor, price.all - price.one * singles) } as const
}

export const SPECIAL = {
  yen: 1500,
  /** Friends standing on the card. */
  stand: 10,
  pickMin: 3,
  pickMax: 8,
  /** Lines from the letters on the card, and how long one may be (it must fit a slip). */
  lines: 3,
  lineMax: 18,
  /** Runs per song, counting the first. */
  tries: 3,
  music: 'warm festive J-pop, acoustic guitar and piano with koto accents and light taiko, handclaps in the chorus, bright friendly female vocal with group harmonies, Japanese New Year, hopeful, sung in 日本語, clear diction',
} as const
/**
 * Songs for a post's owner after New Year, made from the letters they opened: みんなからの歌 (`all`, one song from
 * pickMin to pickMax letters) and この手紙を歌に (`one`, the song of one letter). Music is made only after payment.
 * みんなからの歌: its words are written for nothing, payment has them sung; with `film` on top it also comes as a
 * video (9:16, the friends' cards in time with the song). この手紙を歌に: payment first, then words and music.
 * Yen, tax included.
 */
export const OSONG = {
  /** Experiment osong_price: the two prices of みんなからの歌. */
  all: { p1480: 1480, p1980: 1980 },
  one: 500,
  /** The video of みんなからの歌, on top of the song's price (with the song, or added later). */
  film: 1500,
  pickMin: 3,
  pickMax: 8,
  /** Runs of the music per song, counting the first. */
  tries: 3,
  /** Times the unpaid words may be written again (other letters, or the same). */
  rewrites: 2,
  /** Renders of a video, counting the first. */
  filmTries: 3,
  /** Unpaid words written in a day over all posts, unless the Worker's SONG_RUNS says otherwise: a stop on their cost. */
  wordsPerDay: 10_000,
} as const
export type OsongArm = keyof typeof OSONG.all
/** Stable 50/50 assignment by the owner's SHA-256 hex digest (its second digit: 早めに読む used the first). */
export function osongQuote(ownerHash: string) {
  const arm: OsongArm = parseInt(ownerHash[1], 16) < 8 ? 'p1480' : 'p1980'
  return { arm, all: OSONG.all[arm], one: OSONG.one, film: OSONG.film } as const
}
export type OmamoriKind = (typeof OMAMORI.kinds)[number]['id']
export type OmamoriGrade = (typeof OMAMORI.grades)[number]['id']
/**
 * A charm on a letter is written as its kind, with the grade after a dot when it is not the plain one: `kenko`,
 * `kenko.kin`. These read the two parts.
 */
export const omamoriKind = (id: unknown) => (typeof id === 'string' ? OMAMORI.kinds.find((k) => k.id === id.split('.')[0]) : undefined)
export const omamoriGrade = (id: unknown) =>
  (typeof id === 'string' && OMAMORI.grades.find((g) => g.id === id.split('.')[1])) || OMAMORI.grades[0]
export const omamoriGradeById = (id: unknown) => OMAMORI.grades.find((g) => g.id === id) ?? OMAMORI.grades[0]
export const omamoriCode = (kind: string, grade: string) => (grade === OMAMORI.grades[0].id ? kind : `${kind}.${grade}`)
/** Said wherever a charm is sold. */
/**
 * 新春ガチャ: a post's owner turns a capsule machine. Each turn gives one 置きもの, which stands on the post's shelf for
 * every visitor to see, and a fortune. Turns are earned as letters arrive (`freeAt`: one at each of these counts) or
 * bought in `packs`. A turn never gives an ornament the post already has while one is still missing; among the missing
 * ones the chance follows `weight` of the rarity (n ふつう, r レア, s 激レア). Nothing is given for a full shelf.
 */
export const GACHA = {
  freeAt: [1, 3, 5, 10],
  packs: [
    { n: 3, yen: 300 },
    { n: 11, yen: 980 },
  ],
  weight: { n: 10, r: 4, s: 1 },
  rare: { n: 'ふつう', r: 'レア', s: '激レア' },
  items: [
    { id: 'mikan', name: 'みかん', rare: 'n' },
    { id: 'kotatsu-neko', name: 'こたつねこ', rare: 'n' },
    { id: 'yukidaruma', name: '雪だるま', rare: 'n' },
    { id: 'oshiruko', name: 'おしるこ', rare: 'n' },
    { id: 'chochin', name: 'ちょうちん', rare: 'n' },
    { id: 'inu-hariko', name: '犬張子', rare: 'n' },
    { id: 'fukubukuro', name: '福袋', rare: 'r' },
    { id: 'kumade', name: '熊手', rare: 'r' },
    { id: 'yuki-post', name: '雪のポスト', rare: 'r' },
    { id: 'onsen-hitsuji', name: '温泉ひつじ', rare: 'r' },
    { id: 'kin-hitsuji', name: '金のひつじ', rare: 's' },
    { id: 'kin-post', name: '金のポスト', rare: 's' },
  ],
  /** The fortunes, best first, with how often each comes (of 100) and what it says. */
  lucks: [
    { name: '大吉', of: 20, says: 'ことしは最高の一年。やりたいことは、ぜんぶやってみよう。' },
    { name: '中吉', of: 25, says: 'いい流れがきています。友だちを大事にすると、もっとよくなります。' },
    { name: '小吉', of: 25, says: '小さなしあわせが、たくさん見つかる一年です。' },
    { name: '吉', of: 20, says: 'あせらず、いつもどおりで大丈夫。いいことは、あとからきます。' },
    { name: '末吉', of: 10, says: 'はじめはゆっくり。後半にむけて、どんどんよくなります。' },
  ],
} as const
export type GachaItem = (typeof GACHA.items)[number]
export const gachaItem = (id: unknown) => GACHA.items.find((x) => x.id === id)
/** Free turns a post with `letters` letters has earned in all. */
export const gachaEarned = (letters: number) => GACHA.freeAt.filter((at) => letters >= at).length
/** The letters at which the next free turn comes, or null after the last. */
export const gachaNextAt = (letters: number) => GACHA.freeAt.find((at) => letters < at) ?? null

export const OMAMORI_NOTE = 'オリジナルのデジタル飾りです。神社のお守りではありません。'

export type SongStyle = (typeof SONG.styles)[number]['id']
export const songStyle = (id: unknown) => SONG.styles.find((s) => s.id === id)

/**
 * 3D artwork for each sticker: /stickers/<file>.webp.
 * Letters written before the 2026-12 redesign stored an emoji; those keep rendering, mapped to the closest new art where there is one
 * (the remaining emoji art is Microsoft Fluent Emoji 3D, MIT).
 */
export const STICKER_ART: Record<string, { file: string; name: string }> = {
  ...Object.fromEntries(STICKERS.map((id) => [id, { file: id, name: NAMES[id] }])),
  ...Object.fromEntries(SPECIAL_STAMPS.map((x) => [x.id, { file: x.file, name: x.name }])),
  '🎍': { file: 'kadomatsu', name: '門松' },
  '🐑': { file: 'hitsuji', name: 'ひつじ' },
  '🌄': { file: 'hatsuhinode', name: '初日の出' },
  '🌅': { file: 'hatsuhinode', name: '初日の出' },
  '🗻': { file: 'fuji', name: '富士山' },
  '⛩️': { file: 'torii', name: '初詣' },
  '🪁': { file: 'tako', name: '凧' },
  '🍶': { file: 'otoso', name: 'お屠蘇' },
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
export const isSticker = (s: unknown): s is string => typeof s === 'string' && ((STICKERS as readonly string[]).includes(s) || isSpecialStamp(s))

/**
 * 絵柄面: the picture side of a letter, shown when it is opened. Its picture is the letter's stamp; the writer also picks
 * the greeting and the paper colour. The id is the stored value.
 */
export const GREETS = [
  { id: 'akeome', label: 'あけおめ', text: 'あけましておめでとう！', v: ['あけまして', 'おめでとう！'], h: ['あけまして', 'おめでとう！'] },
  { id: 'kinga', label: '謹賀新年', text: '謹賀新年', v: ['謹賀新年'], h: ['謹賀新年'] },
  { id: 'yoroshiku', label: '今年もよろしく', text: '今年もよろしく', v: ['今年も', 'よろしく'], h: ['今年もよろしく'] },
  // The two set phrases of a formal card: for teachers, bosses and older relatives.
  { id: 'hatsuharu', label: '初春のおよろこび', text: '初春のおよろこびを申し上げます', v: ['初春の', 'およろこびを', '申し上げます'], h: ['初春のおよろこびを', '申し上げます'] },
  { id: 'kinshin', label: '謹んで新春の', text: '謹んで新春のお慶びを申し上げます', v: ['謹んで', '新春の', 'お慶びを', '申し上げます'], h: ['謹んで新春のお慶びを', '申し上げます'] },
  { id: 'hny', label: 'HAPPY NEW YEAR', text: 'HAPPY NEW YEAR', v: ['HAPPY NEW YEAR'], h: ['HAPPY', 'NEW YEAR'] },
] as const
/** The layout of the picture side. `std` is the one every letter had before the choice existed. */
export const DESIGNS = [
  { id: 'std', label: 'いつもの' },
  { id: 'fude', label: '筆' },
  { id: 'maru', label: '丸窓' },
  { id: 'fuji', label: '初日の出' },
] as const
/** `fg` is the small text on `bg`, `accent` the greeting. */
export const TONES = [
  { id: 'shu', label: '朱', bg: '#c2421f', fg: '#fff5e6', accent: '#ffffff', sun: '#ffd166' },
  { id: 'momo', label: '桃', bg: '#f4b8ae', fg: '#1f2433', accent: '#1f2433', sun: '#e2462b' },
  { id: 'ai', label: '藍', bg: '#22355e', fg: '#f6f1e7', accent: '#ebb84a', sun: '#f2b33d' },
  { id: 'washi', label: '和紙', bg: '#f6f1e7', fg: '#1f2433', accent: '#c2421f', sun: '#d8432a' },
  { id: 'kin', label: '金', bg: '#ebb84a', fg: '#22355e', accent: '#22355e', sun: '#c2421f' },
] as const
export type Greet = (typeof GREETS)[number]
export type Tone = (typeof TONES)[number]
export type Design = (typeof DESIGNS)[number]
export const isDesign = (d: unknown): d is Design['id'] => DESIGNS.some((x) => x.id === d)
export const isGreet = (g: unknown): g is Greet['id'] => GREETS.some((x) => x.id === g)
export const isTone = (t: unknown): t is Tone['id'] => TONES.some((x) => x.id === t)
/** A letter's picture side. Letters written before it existed chose neither: they get the first greeting and a colour that follows their stamp. */
export function faceOf(l: { sticker: string; greet?: string | null; tone?: string | null; design?: string | null }): { greet: Greet; tone: Tone; design: Design } {
  const i = (STICKERS as readonly string[]).indexOf(l.sticker)
  return {
    greet: GREETS.find((x) => x.id === l.greet) ?? GREETS[0],
    tone: TONES.find((x) => x.id === l.tone) ?? TONES[Math.max(i, 0) % TONES.length],
    design: DESIGNS.find((x) => x.id === l.design) ?? DESIGNS[0],
  }
}

/** Where each layout writes its greeting (in card widths, the card being 100 × 148), and how big it may get. */
const GREET_BOX: Record<string, { vertical: boolean; w: number; h: number; cap: number }> = {
  std: { vertical: true, w: 38, h: 132, cap: 22 },
  fude: { vertical: true, w: 50, h: 118, cap: 30 },
  maru: { vertical: false, w: 84, h: 28, cap: 11 },
  fuji: { vertical: false, w: 84, h: 26, cap: 10.5 },
}
/**
 * How a face writes its greeting: top to bottom in columns read from the right (later ones start 0.8 em lower, as a brush
 * hand staggers them), or across in rows; and the largest size, in card widths, that fits its layout's box. HAPPY NEW YEAR
 * always reads across. Shared by the card (CSS) and the album pictures (canvas), so both come out alike.
 */
export function greetFit(greet: Greet, design: Design): { vertical: boolean; lines: readonly string[]; size: number } {
  const box = GREET_BOX[design.id]
  const hny = greet.id === 'hny'
  const vertical = box.vertical && !hny
  const lines = vertical ? greet.v : greet.h
  if (hny && box.vertical) return { vertical, lines, size: 13.4 }
  // Latin is about half as wide as a kana.
  const len = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2000 ? 0.62 : 1), 0)
  const long = Math.max(...lines.map(len))
  const size = vertical
    ? Math.min(box.cap, box.h / (long + (lines.length > 1 ? 0.8 : 0)), box.w / (lines.length * 1.14))
    : Math.min(box.cap, box.w / long, box.h / (lines.length * 1.16))
  return { vertical, lines, size }
}

/** 初日の出: the first sunrise behind Fuji, drawn on the 100 × 148 card (the sun is a circle at 50, 70, radius 22). */
export const FUJI = {
  mountain: 'M-4 124 L36 74 Q50 62 64 74 L104 124 Z',
  snow: 'M36 74 Q50 62 64 74 L58 80 L54 76 L50 82 L46 76 L42 80 Z',
  mist: 'M-4 112 Q20 104 34 110 Q22 114 -4 118 Z M104 106 Q82 100 70 106 Q84 110 104 112 Z',
  body: (dark: boolean) => (dark ? '#6b86bd' : '#2f4b82'),
}

/** ことしの一字: the characters offered to a friend to sum up the owner's year. They may also type one of their own. */
export const KANJI = ['笑', '楽', '優', '輝', '挑', '忙', '旅', '食', '推', '愛', '学', '癒'] as const
/** Characters refused as a typed choice: the choice is anonymous and shown to every visitor, so insults and ill omens stay out. */
const KANJI_BARRED = new Set('死殺醜臭嫌糞屎尿呪恨憎悪鬱汚穢屑滓愚鈍痴淫姦娼奴豚婆爺禿肥太毒邪罪犯敗弱獄鬼魔怨葬墓骸屍殴虐辱蔑卑劣賤賎惨嘘偽狂凶厄災滅亡廃腐糞下低貧乏')
/** Exactly one kanji, and not a barred one. */
export const isKanji = (k: unknown): k is string =>
  typeof k === 'string' && [...k].length === 1 && /^\p{Script=Han}$/u.test(k) && !KANJI_BARRED.has(k)

export const LIMITS = {
  name: 30,
  /** 絵馬: the owner's wish. */
  wish: 40,
  tapsPerIpPerDay: 300,
  from: 20,
  body: 200,
  bodyLines: 8,
  lettersPerPost: 200,
  postsPerIpPerDay: 12,
  /** 先に出す年賀状: posts made for friends, counted apart from one's own. */
  giftsPerIpPerDay: 20,
  /** The friend's name on a post made for them: short enough to be read back out of "<name>のあけおめポスト". */
  giftTo: 12,
  lettersPerIpPerDay: 40,
  /** 記念切手セット: payments started (see pass_orders). A shared network (a school, a phone carrier) has many buyers. */
  payTriesPerWriterPerDay: 8,
  payTriesPerIpPerDay: 40,
  /** 復元コード: how many other browsers one bought set can be taken to. */
  passRestores: 5,
  /** One picture per letter, at most this big after the browser shrinks it. */
  imageBytes: 3_000_000,
  imageEdge: 2560,
  imagesPerIpPerHour: 10,
  imagesPerIpPerDay: 30,
  /** 質問・アイデア on the home page. */
  qaName: 20,
  qaBody: 200,
  qaPerIpPerDay: 10,
  /** Reports one network can send a day, and how many networks it takes to hide an entry until it is reviewed. */
  qaReportsPerIpPerDay: 10,
  qaReportsToHide: 2,
  /** Questions shown, newest first, each with all its replies. */
  qaThreads: 60,
}

/** Why an owner reports a letter. */
export const REPORT_REASONS = [
  ['sexual', '性的・暴力的な画像'],
  ['rights', '自分や他人の写真が無断で使われている'],
  ['harass', '嫌がらせ・悪口'],
  ['spam', '宣伝・迷惑'],
  ['other', 'その他'],
] as const
export const isReportReason = (r: unknown): r is (typeof REPORT_REASONS)[number][0] => REPORT_REASONS.some(([id]) => id === r)

const JST = 9 * 3600_000

/** The New Year a post greets: from October on it is next year's, otherwise this year's (Japan time). */
export function seasonFor(now = Date.now()) {
  const d = new Date(now + JST)
  return d.getUTCMonth() >= 9 ? d.getUTCFullYear() + 1 : d.getUTCFullYear()
}

/** Letters open at 00:00 on January 1 Japan time, for everyone, wherever they are. */
export const unlockAt = (season: number) => Date.UTC(season, 0, 1) - JST
export const isUnlocked = (season: number, now = Date.now()) => now >= unlockAt(season)

/** 松の内: greetings still count as 年賀状 through January 7 Japan time. Letters are accepted after it too, until the owner closes the post. */
export const matsuEnd = (season: number) => Date.UTC(season, 0, 8) - JST
/** After New Year: a late letter still goes in, and the owner can open it at once. */
export const lateLine = (season: number, now = Date.now()) =>
  now < matsuEnd(season) ? '元旦を過ぎても、1月7日（松の内）までは年賀状が間に合います。' : '元旦を過ぎても、いまから投函できます。'

/** February 1 Japan time: the New Year season is over. From then the owner is reminded to save the album; nothing is deleted on this day. */
export const seasonEnd = (season: number) => Date.UTC(season, 1, 1) - JST
/** A post stays until its owner deletes it. One the owner has not opened for this long (about 13 months) is deleted by the daily cron. */
export const IDLE_DAYS = 396

/** The zodiac sign of a year, for copy: 2027 is 未 (sheep). */
const ETO = ['申', '酉', '戌', '亥', '子', '丑', '寅', '卯', '辰', '巳', '午', '未']
export const etoOf = (year: number) => ETO[year % 12]
const KANSUJI = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
/** The year as a card dates it: 2027 → 令和九年 (2019 was its first year, 元年). */
export function warekiOf(year: number) {
  const n = year - 2018
  if (n === 1) return '令和元年'
  const t = Math.floor(n / 10)
  return `令和${t ? `${t > 1 ? KANSUJI[t] : ''}十` : ''}${KANSUJI[n % 10]}年`
}

/** A link, an email or a phone number in a letter is refused. */
export function hasContactOrLink(s: string) {
  const t = s.normalize('NFKC')
  return (
    /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|me|ly|gg|app|xyz|info|ru|cn|tk|link|site|online|shop|jp)\b/i.test(t) ||
    /[\w.+-]+@[\w-]+\.[\w.]+/.test(t) ||
    /(\+?\d[\s-]?){9,}/.test(t)
  )
}

/** Filler such as ああああ…: one character 15 times in a row, or a long text made of five characters or fewer. */
export function isFiller(s: string) {
  const t = [...s.normalize('NFKC').replace(/\s/g, '')]
  return /(.)\1{14,}/u.test(t.join('')) || (t.length >= 30 && new Set(t).size <= 5)
}

/** A name that could pass for the site's own in 質問・アイデア. */
export const isStaffName = (s: string) =>
  /運営|公式|管理人|管理者|あけおめポスト|akeomepost|official|admin/.test(s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}\p{Cf}]/gu, ''))

/** One line: control characters and runs of spaces collapse. */
export const clean = (s: unknown, max: number) =>
  typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : ''

/** A letter body: line breaks are kept (at most LIMITS.bodyLines lines, no more than one blank line in a row). */
export function cleanBody(s: unknown, max: number) {
  if (typeof s !== 'string') return ''
  return bodyLinesOf(s).slice(0, LIMITS.bodyLines).join('\n').slice(0, max)
}
/** The lines of a letter body as they would be kept, before the cut at LIMITS.bodyLines: the form warns when there are more. */
export function bodyLinesOf(s: string) {
  return s
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .split('\n')
}

/** A post's id doubles as its code for places where links can't be tapped (Instagram and TikTok pictures): `7RJC UGNZ`. */
export const formatCode = (id: string) => `${id.slice(0, 4)} ${id.slice(4)}`.toUpperCase()
/** A typed code or a pasted post link back to an id; null when it cannot be one. Full-width characters are folded first. */
export function parseCode(input: string): string | null {
  const s = input.normalize('NFKC').trim().toLowerCase()
  const fromLink = s.match(/\/p\/([a-z0-9]{8})/)
  const id = fromLink ? fromLink[1] : s.replace(/[\s\-_.・ー]/g, '')
  return /^[abcdefghjkmnpqrstuvwxyz23456789]{8}$/.test(id) ? id : null
}

/**
 * The parts of a letter that may stand on a 特別版 card: its sentences, word for word, that fit a slip. The owner chooses
 * among these and the song's writer may only suggest these.
 */
export function cardLines(body: string): string[] {
  const out: string[] = []
  for (const raw of body.split(/(?<=[。！？!?])|\n/)) {
    const t = raw.trim().replace(/[。]$/, '')
    if (t.length >= 3 && t.length <= SPECIAL.lineMax && !hasContactOrLink(t) && !out.includes(t)) out.push(t)
  }
  return out
}
