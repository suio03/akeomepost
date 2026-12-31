// Makes the store's products match what is written here, in Waffo's test environment, and prints their ids for
// src/server/waffo-ids.ts. The stored prices are stand-ins: each checkout carries the real one (ALBUM_CENTS for the
// album; our yen price at YEN_PER_USD for the songs). Publishing to production is a separate step (--publish).
//   npx tsx scripts/waffo/sync-product.mts            # dry run
//   npx tsx scripts/waffo/sync-product.mts --apply
//   npx tsx scripts/waffo/sync-product.mts --publish
import { TaxCategory } from '@waffo/pancake-ts'

import { WAFFO_STORE_ID } from '../../src/server/waffo-ids'
import { client } from './client'

const AI = 'AI（歌詞は Anthropic の Claude、音楽と歌声は kie.ai の音楽生成AI）がつくるデジタルの商品です。1回かぎりのお支払いで、自動更新はありません'
const product = (sku: string, name: string, usd: string, lines: string[]) => ({
  sku,
  wanted: {
    name,
    description: [...lines, AI].map((l, i) => `${i + 1}. ${l}`).join('\n'),
    prices: { USD: { amount: usd, taxCategory: TaxCategory.DigitalGoods } },
    media: [{ type: 'image' as const, url: 'https://akeomepost.com/og.png', alt: 'あけおめポスト' }],
    successUrl: 'https://akeomepost.com/',
    metadata: { sku },
  },
})
const PRODUCTS = [
  product('album', '年賀状アルバム（画像で保存・印刷）', '1.99', ['あけおめポストに届いた年賀状を1冊にまとめたアルバムを、画像で保存したり、印刷・PDFにしたりできます', '1つのポストにつき1回のお支払いで、ずっと使えます']),
  product('song-all', 'みんなからの歌', '9.11', ['あけおめポストに届いた年賀状の言葉からつくる、歌声のついた1曲（約1分半）です', 'MP3で保存でき、友だちに送れるリンクがつきます', 'お支払いのあと1〜2分で、ポストのページで受け取れます']),
  product('song-both', 'みんなからの歌と動画', '18.40', ['あけおめポストに届いた年賀状の言葉からつくる、歌声のついた1曲（約1分半）と、年賀状が1枚ずつ出るたて長の動画（MP4）です', '歌はMP3で保存でき、友だちに送れるリンクがつきます', 'お支払いのあと歌は1〜2分、動画はそのあと3〜5分で、ポストのページで受け取れます']),
  product('song-film', 'みんなからの歌の動画', '9.26', ['お支払いずみの「みんなからの歌」に合わせて、年賀状が1枚ずつ出るたて長の動画（MP4）をつくります', 'お支払いのあと3〜5分で、ポストのページで受け取れます']),
  product('song-one', 'この手紙を歌に', '3.09', ['あけおめポストに届いた年賀状1通の言葉からつくる、歌声のついた1曲（約1分）です', 'MP3で保存でき、友だちに送れるリンクがつきます', 'お支払いのあと1〜2分で、ポストのページで受け取れます']),
]
// The album's description has no AI line.
PRODUCTS[0].wanted.description = PRODUCTS[0].wanted.description.split('\n').slice(0, 2).join('\n') + '\n3. デジタルの商品です。お支払いのあとすぐに使えます'

type Remote = { id: string; name: string; status: string; metadata: string }
const { data, errors } = await client.graphql.query<{ onetimeProducts: Remote[] }>({
  query: `query ($storeId: String!) { onetimeProducts(storeId: $storeId) { id name status metadata } }`,
  variables: { storeId: WAFFO_STORE_ID },
})
if (!data) throw new Error(`GraphQL: ${JSON.stringify(errors)}`)
const meta = (m: unknown) => (typeof m === 'string' ? (JSON.parse(m || '{}') as Record<string, string>) : ((m ?? {}) as Record<string, string>))

for (const { sku, wanted } of PRODUCTS) {
  const have = data.onetimeProducts.find((p) => meta(p.metadata).sku === sku)
  console.log(sku, have ? `have ${have.id} ${have.status} ${have.name}` : 'no product yet')
  if (process.argv.includes('--apply')) {
    const { product: made } = have ? await client.onetimeProducts.update({ id: have.id, ...wanted }) : await client.onetimeProducts.create({ storeId: WAFFO_STORE_ID, ...wanted })
    console.log(' ', have ? 'updated' : 'created', made.id, made.status)
  } else if (process.argv.includes('--publish')) {
    if (!have) throw new Error(`nothing to publish for ${sku}`)
    const { product: made } = await client.onetimeProducts.publish({ id: have.id })
    console.log('  published', made.id, made.status)
  }
}
