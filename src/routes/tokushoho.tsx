import { createFileRoute } from '@tanstack/react-router'
import { PageHero, seo } from '../components/Chrome'

// 特定商取引法に基づく表記: what Japanese law asks a seller to show. The address and phone number are given on request,
// as the law allows when that is said here. The owner chose not to list a person in charge (2026-12-25).
const ROWS: [string, React.ReactNode][] = [
  ['販売事業者', 'CENDRO LABS PTY LTD'],
  ['所在地', 'オーストラリア。くわしい住所は、ご請求をいただければ遅滞なくお知らせします。'],
  ['電話番号', 'ご請求をいただければ、遅滞なくお知らせします。お問い合わせはメールでお願いします。'],
  ['メールアドレス', <a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a>],
  ['販売するもの', 'いま販売している商品はありません。お守り（年賀状につけるオリジナルのデジタル飾り）と、早めに読む（元旦より前に年賀状を読めるもの）の新規販売は、2026年12月30日に終了しました。購入済みのお守りは、そのまま年賀状についています。'],
  ['販売価格', 'いま販売している商品はありません。購入済みの商品の価格は、購入の画面に税込で表示したとおりです。'],
  ['商品代金以外に必要な料金', 'ありません。インターネットの通信料はお客様のご負担です。'],
  ['お支払い方法', 'クレジットカード・デビットカード、Apple Pay、Google Pay、PayPal（決済はPayPalが行います）'],
  ['お支払いの時期', '購入の手続きが終わったときに、すぐお支払いが確定します。'],
  ['商品の引渡し時期', 'お守りは、お支払いのあとすぐに年賀状につきます。'],
  ['返品・キャンセル', 'デジタルの商品のため、お支払い後の返品・キャンセルはできません。ただし特別版カードは、1月1日（日本時間）より前にメールでご連絡をいただければ、全額を返金します。歌をつくれなかった場合も全額を返金します。新春ガチャは、まだまわしていない回数にかぎり、メールでのご連絡で返金します。二重にお支払いになった場合や、お守りが年賀状につかなかった場合は、メールでご連絡ください。確認のうえ全額を返金します。'],
  ['動作環境', '最新のSafari、Chromeなどのブラウザ。'],
]

export const Route = createFileRoute('/tokushoho')({
  head: () => seo({ title: '特定商取引法に基づく表記｜あけおめポスト', description: 'あけおめポストの有料の商品についての表記。', path: '/tokushoho' }),
  component: () => (
    <>
      <PageHero title="特定商取引法に基づく表記" sub="最終更新：2026年12月30日" sticker="ema" />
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
