import type { CardData } from './popupCard'

/**
 * The sample of 特別版カード shown where it is sold: a finished card and its song, both made from made-up letters to ゆい
 * (scripts/sample-song.mjs). /song/sample-special.mp3 is the song; /popup/sample-special.webp is this card lying open.
 */
export const SAMPLE_CARD: CardData = {
  title: 'ゆいのあけおめポスト', owner: 'ゆい', count: 8, sealed: false, special: true,
  friends: [
    { name: 'みお', sticker: 'hitsuji' }, { name: 'そうた', sticker: 'daruma' }, { name: 'はな', sticker: 'tsuru' }, { name: 'りく', sticker: 'fuji' },
    { name: 'ママ', sticker: 'kagamimochi' }, { name: 'さき', sticker: 'manekineko' }, { name: 'こうき', sticker: 'takarabune' }, { name: 'えま', sticker: 'shishimai' },
  ],
  lines: ['今年も遊ぼうね！', '受験がんばれ、応援してる', 'また旅行いこう！'],
}

/** The sample song's words with the second each is sung at in the file, and whose letter it came from (empty: everyone). */
export const SAMPLE_SONG: { at: number; text: string; from: string }[] = [
  { at: 3.5, text: '文化祭の準備をした日々', from: 'みお' },
  { at: 7.6, text: '毎日いっしょに帰ったね', from: 'みお' },
  { at: 11.1, text: '夏の海 すごく楽しかった', from: 'はな' },
  { at: 14.5, text: 'また旅行にいこうね', from: 'はな' },
  { at: 17.7, text: 'ゆい、あけましておめでとう', from: '' },
  { at: 21.6, text: '笑顔あふれる一年に', from: '' },
  { at: 25.1, text: 'ゆい、今年もよろしくね', from: '' },
  { at: 28.5, text: 'みんなでいっぱい遊ぼうね', from: '' },
  { at: 35.9, text: '部活でかけてくれる声', from: 'りく' },
  { at: 39.0, text: 'その笑顔に助けられてる', from: 'りく' },
  { at: 42.9, text: '受験がんばれ 応援してる', from: 'そうた' },
  { at: 46.5, text: '終わったらみんなでラーメン', from: 'そうた' },
  { at: 51.9, text: 'ゆい、あけましておめでとう', from: '' },
  { at: 55.7, text: '笑顔あふれる一年に', from: '' },
  { at: 59.1, text: 'ゆい、今年もよろしくね', from: '' },
  { at: 62.6, text: 'みんなでいっぱい遊ぼうね', from: '' },
  { at: 66.9, text: '体に気をつけて ゆいらしく', from: 'ママ' },
  { at: 73.3, text: '毎日おつかれさま みんなより', from: 'ママ' },
]
