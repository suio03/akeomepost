import { createFileRoute } from '@tanstack/react-router'
import { PageHero, seo } from '../components/Chrome'
import { OMAMORI, PASS, SONG } from '../lib/shared'

// 特定商取引法に基づく表記: what Japanese law asks a seller to show. The address and phone number are given on request,
// as the law allows when that is said here. The owner chose not to list a person in charge (2026-12-25).
const ROWS: [string, React.ReactNode][] = [
  ['販売事業者', 'CENDRO LABS PTY LTD'],
  ['所在地', 'オーストラリア。くわしい住所は、ご請求をいただければ遅滞なくお知らせします。'],
  ['電話番号', 'ご請求をいただければ、遅滞なくお知らせします。お問い合わせはメールでお願いします。'],
  ['メールアドレス', <a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a>],
  ['販売するもの', '記念切手セット（金箔とオーロラの切手6枚。その冬に書く年賀状すべてに使えるデジタルの商品）／歌の贈りもの（自分の年賀状のことばからAIが作る歌。1通につき1曲のデジタルの商品）／お守り（自分の年賀状につけて贈る、オリジナルのデジタル飾り。1通につき1つ。神社のお守りではなく、祈祷やご利益をうたうものではありません）'],
  ['販売価格', `記念切手セット ${PASS.yen}円（税込）／歌の贈りもの ${SONG.yen}円（税込）／お守り ${OMAMORI.yen}円（税込）`],
  ['商品代金以外に必要な料金', 'ありません。インターネットの通信料はお客様のご負担です。'],
  ['お支払い方法', 'クレジットカード・デビットカード、Apple Pay、Google Pay、PayPal（決済はPayPalが行います）'],
  ['お支払いの時期', '購入の手続きが終わったときに、すぐお支払いが確定します。'],
  ['商品の引渡し時期', '記念切手セットは、お支払いのあとすぐに使えます。歌の贈りものは、お支払いのあと数分以内にできあがります。お守りは、お支払いのあとすぐに年賀状につきます。'],
  ['返品・キャンセル', 'デジタルの商品のため、お支払い後の返品・キャンセルはできません。二重にお支払いになった場合や、お支払いをしたのに切手が使えない場合、歌ができあがらなかった場合、お守りが年賀状につかなかった場合は、メールでご連絡ください。確認のうえ全額を返金します。'],
  ['動作環境', '最新のSafari、Chromeなどのブラウザ。購入した切手は、購入したブラウザで使えます。ほかのブラウザや端末では、購入時に表示される復元コードを入れると使えます（5つまで）。'],
]

export const Route = createFileRoute('/tokushoho')({
  head: () => seo({ title: '特定商取引法に基づく表記｜あけおめポスト', description: 'あけおめポストの有料の商品（記念切手セット、歌の贈りもの、お守り）の販売についての表記。', path: '/tokushoho' }),
  component: () => (
    <>
      <PageHero title="特定商取引法に基づく表記" sub="最終更新：2026年12月25日" sticker="ema" />
      <div className="narrow prose">
        <dl className="tokusho">
          {ROWS.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  ),
})
