import { createFileRoute } from '@tanstack/react-router'
import { PageHero, seo } from '../components/Chrome'
import { EARLY, OMAMORI, GACHA, SPECIAL } from '../lib/shared'

// 特定商取引法に基づく表記: what Japanese law asks a seller to show. The address and phone number are given on request,
// as the law allows when that is said here. The owner chose not to list a person in charge (2026-12-25).
const ROWS: [string, React.ReactNode][] = [
  ['販売事業者', 'CENDRO LABS PTY LTD'],
  ['所在地', 'オーストラリア。くわしい住所は、ご請求をいただければ遅滞なくお知らせします。'],
  ['電話番号', 'ご請求をいただければ、遅滞なくお知らせします。お問い合わせはメールでお願いします。'],
  ['メールアドレス', <a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a>],
  ['販売するもの', 'お守り（自分の年賀状につけて贈る、オリジナルのデジタル飾り。1通につき1つ。神社のお守りではなく、祈祷やご利益をうたうものではありません）。特別版カード（ポストの持ち主向け。届いた年賀状からえらんだ言葉でつくる歌1曲と、その言葉をのせたポップアップカード。ポスト1つにつき1回）。新春ガチャの回数（ポストの持ち主向け。1回まわすと、ポストに飾るデジタルの置きもの1つとおみくじが出ます。年賀状が届くともらえる無料の回数もあります）。早めに読む（ポストの持ち主向け。届いた年賀状を、1月1日0時（日本時間）より前に開けて読めます。1通ずつ、またはポストの年賀状ぜんぶ）'],
  ['販売価格', `お守り ${OMAMORI.grades.map((x) => `${x.label} ${x.yen.toLocaleString()}円`).join('、')}（税込。ふつうのお守りだけをご案内する場合と、ふつうを${OMAMORI.trialYen}円でご案内する場合があります。購入の画面に表示した価格でのお支払いになります）。特別版カード ${SPECIAL.yen.toLocaleString()}円（税込）。新春ガチャ ${GACHA.packs.map((x) => `${x.n}回 ${x.yen.toLocaleString()}円`).join('、')}（税込）。早めに読む 1通 ${EARLY.one.toLocaleString()}円、ぜんぶ ${EARLY.all.toLocaleString()}円（税込。1通ずつ購入したあとの「ぜんぶ」は、1通につき${EARLY.one.toLocaleString()}円を引いた価格になります。下限は${EARLY.floor.toLocaleString()}円）`],
  ['商品代金以外に必要な料金', 'ありません。インターネットの通信料はお客様のご負担です。'],
  ['お支払い方法', 'クレジットカード・デビットカード、Apple Pay、Google Pay、PayPal（決済はPayPalが行います）'],
  ['お支払いの時期', '購入の手続きが終わったときに、すぐお支払いが確定します。'],
  ['商品の引渡し時期', 'お守りは、お支払いのあとすぐに年賀状につきます。特別版カードは、金のしるしと並ぶ友だちの選択がお支払いのあとすぐに使えます。歌とカードの言葉は、1月1日0時（日本時間）以降に持ち主が年賀状を開けてえらんだあと、通常は数分でできあがります。新春ガチャの回数は、お支払いのあとすぐに使えます。早めに読むは、お支払いのあとすぐに年賀状を開けられます。'],
  ['返品・キャンセル', 'デジタルの商品のため、お支払い後の返品・キャンセルはできません。ただし特別版カードは、1月1日（日本時間）より前にメールでご連絡をいただければ、全額を返金します。歌をつくれなかった場合も全額を返金します。新春ガチャは、まだまわしていない回数にかぎり、メールでのご連絡で返金します。二重にお支払いになった場合や、お守りが年賀状につかなかった場合は、メールでご連絡ください。確認のうえ全額を返金します。'],
  ['動作環境', '最新のSafari、Chromeなどのブラウザ。'],
]

export const Route = createFileRoute('/tokushoho')({
  head: () => seo({ title: '特定商取引法に基づく表記｜あけおめポスト', description: 'あけおめポストの有料の商品（お守り、特別版カード、新春ガチャ）の販売についての表記。', path: '/tokushoho' }),
  component: () => (
    <>
      <PageHero title="特定商取引法に基づく表記" sub="最終更新：2026年12月27日" sticker="ema" />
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
