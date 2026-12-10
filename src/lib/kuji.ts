// おみくじ: a writer's thank-you after posting a letter. One draw per browser per season, kept in the browser.

/** Fortunes from best down; `w` is the share of draws out of 100. No 凶: this is a thank-you, not a shrine. */
export const KUJI_RANKS = [
  { key: 'daikichi', name: '大吉', w: 22 },
  { key: 'chukichi', name: '中吉', w: 26 },
  { key: 'shokichi', name: '小吉', w: 22 },
  { key: 'kichi', name: '吉', w: 20 },
  { key: 'suekichi', name: '末吉', w: 10 },
] as const

const WORDS: Record<(typeof KUJI_RANKS)[number]['key'], string[]> = {
  daikichi: [
    '思いきって始めたことが、いちばんの思い出になる年。',
    '会いたい人に会える年。声をかけたほうが勝ち。',
    'やりたかったことに、追い風が吹く年。',
  ],
  chukichi: [
    'こつこつ続けたことが、秋ごろに実をむすぶ年。',
    '友だちのひとことが、いいきっかけになる年。',
    '新しい場所で、気の合う人に出会える年。',
  ],
  shokichi: [
    '小さな「うれしい」が、たくさん見つかる年。',
    'ひさしぶりの人に連絡すると、いいことがある年。',
    '早起きした日に、いいことが起きる年。',
  ],
  kichi: [
    'いつもどおりが、いちばんのしあわせだと気づく年。',
    '迷ったら、たのしそうなほうを選ぶといい年。',
    'だれかにやさしくした分だけ、返ってくる年。',
  ],
  suekichi: [
    'あせらなくて大丈夫。後半にぐんと伸びる年。',
    'ゆっくり準備したことが、あとで役に立つ年。',
    '春まではのんびり、夏からが本番の年。',
  ],
}
const ITEMS = ['みかん', 'おもち', 'マフラー', 'あたたかいお茶', '手書きのメモ', '新しいくつ下', '写真フォルダ', 'いつもの帰り道', '朝のひかり', 'おにぎり', '赤いもの', 'ひさしぶりの電話']

export type Kuji = { season: number; rank: number; word: number; item: number }
export const kujiText = (k: Kuji) => {
  const r = KUJI_RANKS[k.rank] ?? KUJI_RANKS[0]
  return { key: r.key, rank: r.name, word: WORDS[r.key][k.word % WORDS[r.key].length], item: ITEMS[k.item % ITEMS.length] }
}

const read = (): Kuji | null => {
  try {
    return JSON.parse(localStorage.getItem('ap_kuji') ?? 'null') as Kuji | null
  } catch {
    return null
  }
}
/** The fortune already drawn in this browser for `season`, if any. */
export const kujiOf = (season: number) => {
  const k = read()
  return k && k.season === season ? k : null
}
/** Draws this season's fortune, once: a second call gives the first result back. */
export function drawKuji(season: number): Kuji {
  const had = kujiOf(season)
  if (had) return had
  const [a, b, c] = crypto.getRandomValues(new Uint32Array(3))
  let roll = a % 100
  let rank = 0
  while (rank < KUJI_RANKS.length - 1 && roll >= KUJI_RANKS[rank].w) roll -= KUJI_RANKS[rank++].w
  const k = { season, rank, word: b % 3, item: c % ITEMS.length }
  try {
    localStorage.setItem('ap_kuji', JSON.stringify(k))
  } catch {}
  return k
}
