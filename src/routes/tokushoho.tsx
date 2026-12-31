import { OSONG } from '../lib/shared'
import { createFileRoute } from '@tanstack/react-router'
import { PageHero, seo } from '../components/Chrome'

// 特定商取引法に基づく表記: what Japanese law asks a seller to show. The address and phone number are given on request,
// as the law allows when that is said here. The owner chose not to list a person in charge (2026-12-25).
const ROWS: [string, React.ReactNode][] = [
  ['販売事業者', 'CENDRO LABS PTY LTD'],
  ['所在地', 'オーストラリア。くわしい住所は、ご請求をいただければ遅滞なくお知らせします。'],
  ['電話番号', 'ご請求をいただければ、遅滞なくお知らせします。お問い合わせはメールでお願いします。'],
  ['メールアドレス', <a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a>],
  ['販売するもの', '年賀状の歌（ポストの持ち主向けのデジタルの商品。1月1日0時（日本時間）以降に開けた年賀状の言葉から、AIが歌詞と音楽をつくります）。みんなからの歌（年賀状3〜8通からつくる歌）と、この手紙を歌に（年賀状1通からつくる歌）。お支払いのあとに歌をつくり、歌を聴くこと、歌のファイル（MP3）の保存、友だちに聴かせるリンクが使えます。みんなからの歌には、歌にあわせて年賀状が出てくる動画（たて長・MP4）をつけられます。お守りと、早めに読むの新規販売は、2026年12月30日に終了しました。'],
  ['販売価格', `みんなからの歌 ${Object.values(OSONG.all).map((y) => `${y.toLocaleString()}円`).join('、または')}（税込。ポストごとに購入の画面に表示された価格が適用されます）。この手紙を歌に ${OSONG.one.toLocaleString()}円（税込）。みんなからの歌の動画は、歌の価格に加えて ${OSONG.film.toLocaleString()}円（税込）。みんなからの歌の歌詞をつくって読むところまでは無料です。`],
  ['商品代金以外に必要な料金', 'ありません。インターネットの通信料はお客様のご負担です。'],
  ['お支払い方法', 'PayPay、クレジットカード・デビットカード、Apple Pay、Google Pay、コンビニ払いなど（決済は、販売を代行する Waffo.com Limited が行います。価格は米ドル建てです）'],
  ['お支払いの時期', '購入の手続きが終わったときに、すぐお支払いが確定します。'],
  ['商品の引渡し時期', '年賀状の歌は、お支払いのあと数分以内（ふつう1〜2分）にできあがり、ポストのページで聴けて保存できます。動画は、歌ができてからさらに10分以内（ふつう3〜5分）にできあがります。お守りは、お支払いのあとすぐに年賀状につきます。'],
  ['返品・キャンセル', 'デジタルの商品のため、お支払い後の返品・キャンセルはできません。年賀状の歌と動画は、お支払いをしたのにできあがらない、聴けない、保存できない場合に、メールでのご連絡で全額を返金します。特別版カードは、1月1日（日本時間）より前にメールでご連絡をいただければ、全額を返金します。歌をつくれなかった場合も全額を返金します。新春ガチャは、まだまわしていない回数にかぎり、メールでのご連絡で返金します。二重にお支払いになった場合や、お守りが年賀状につかなかった場合は、メールでご連絡ください。確認のうえ全額を返金します。'],
  ['動作環境', '最新のSafari、Chromeなどのブラウザ。'],
]

export const Route = createFileRoute('/tokushoho')({
  head: () => seo({ title: '特定商取引法に基づく表記｜あけおめポスト', description: 'あけおめポストの有料の商品（年賀状の歌）の販売についての表記。', path: '/tokushoho' }),
  component: () => (
    <>
      <PageHero title="特定商取引法に基づく表記" sub="最終更新：2026年12月31日" sticker="ema" />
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
