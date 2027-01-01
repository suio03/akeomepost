import { createFileRoute } from '@tanstack/react-router'
import { PageHero, seo } from '../components/Chrome'

// 特定商取引法に基づく表記: what Japanese law asks a seller to show. The address and phone number are given on request,
// as the law allows when that is said here. The owner chose not to list a person in charge (2026-12-25).
const ROWS: [string, React.ReactNode][] = [
  ['販売事業者', 'CENDRO LABS PTY LTD'],
  ['所在地', 'オーストラリア。くわしい住所は、ご請求をいただければ遅滞なくお知らせします。'],
  ['電話番号', 'ご請求をいただければ、遅滞なくお知らせします。お問い合わせはメールでお願いします。'],
  ['メールアドレス', <a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a>],
  ['販売するもの', 'いま販売している商品はありません。年賀状の歌の提供は2027年1月1日に、お守りと、早めに読むの新規販売は2026年12月30日に終了しました。'],
  ['返品・キャンセル', 'これまでに販売した商品は、デジタルの商品のため、お支払い後の返品・キャンセルはできません。新春ガチャは、まだまわしていない回数にかぎり、メールでのご連絡で返金します。二重にお支払いになった場合や、お守りが年賀状につかなかった場合は、メールでご連絡ください。確認のうえ全額を返金します。'],
  ['動作環境', '最新のSafari、Chromeなどのブラウザ。'],
]

export const Route = createFileRoute('/tokushoho')({
  head: () => seo({ title: '特定商取引法に基づく表記｜あけおめポスト', description: 'あけおめポストの販売についての表記。', path: '/tokushoho' }),
  component: () => (
    <>
      <PageHero title="特定商取引法に基づく表記" sub="最終更新：2027年1月1日" sticker="ema" />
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
