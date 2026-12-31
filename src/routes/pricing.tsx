import { createFileRoute, Link } from '@tanstack/react-router'
import { PageHero, seo } from '../components/Chrome'
import { OSONG } from '../lib/shared'

const yen = (n: number) => `¥${n.toLocaleString()}`
const ALL = Object.values(OSONG.all)
const all = Math.min(...ALL)
// One price is shown as the plan's; a post may be quoted another of ALL (a price test), and the line under the plans says so.
const other = ALL.filter((y) => y !== all)

// What is sold, as the buyer meets it. Every paid plan is paid once: nothing here renews.
const PLANS: { name: string; price: string; cycle: string; lead: string; has: string[]; tone?: 'free' | 'top' }[] = [
  {
    name: '無料', price: '¥0', cycle: 'ずっと無料・登録不要', tone: 'free',
    lead: '年賀状を集めて、元旦に読む。あけおめポストの基本は、すべて無料です。',
    has: ['ポストをつくる・友だちにリンクを送る', '年賀状を何通でも受け取る（イラストや写真も1枚）', '元旦（1月1日0時・日本時間）から1通ずつ読む', '年賀状アルバムで印刷・画像として保存', '「みんなからの歌」の歌詞をつくって読む'],
  },
  {
    name: 'みんなからの歌', price: yen(all), cycle: '1回かぎりのお支払い・自動更新なし',
    lead: '届いた年賀状3〜8通の言葉から、あなたの名前を歌う1曲（約1分半）をつくります。',
    has: ['無料で読んだ歌詞が、歌声と音楽のついた歌に', '何度でも聴ける・歌のファイル（MP3）を保存', 'どの歌詞がだれの年賀状の言葉かがわかる', '友だちに聴かせるリンク'],
  },
  {
    name: 'みんなからの歌 ＋ 動画', price: yen(all + OSONG.film), cycle: '1回かぎりのお支払い・自動更新なし', tone: 'top',
    lead: '歌にあわせて、届いた年賀状が1枚ずつ出てくる、たて長の動画がつきます。',
    has: ['「みんなからの歌」のすべて', 'たて長の動画（MP4）を保存。ストーリーズやLINEに送れます', '差出人の名前を出さない動画につくりなおせます', `歌だけを買ったあとで、動画を ${yen(OSONG.film)} で追加することもできます`],
  },
  {
    name: 'この手紙を歌に', price: yen(OSONG.one), cycle: '1回かぎりのお支払い・自動更新なし',
    lead: '年賀状1通の言葉を、1曲（約1分）の歌にします。',
    has: ['えらんだ年賀状1通から、歌詞と歌をつくります', '何度でも聴ける・歌のファイル（MP3）を保存', '友だちに聴かせるリンク'],
  },
]

export const Route = createFileRoute('/pricing')({
  head: () => seo({ title: '料金｜あけおめポスト', description: `あけおめポストは無料です。届いた年賀状からつくる歌だけが有料で、みんなからの歌 ${yen(all)}、動画つき ${yen(all + OSONG.film)}、この手紙を歌に ${yen(OSONG.one)}（税込・1回かぎり）。`, path: '/pricing' }),
  component: () => (
    <>
      <PageHero title="料金" sub="年賀状を集めて読むのは無料。有料なのは、年賀状からつくる歌だけです。" sticker="ema" />
      <div className="narrow prose">
        <div className="plans">
          {PLANS.map((p) => (
            <section key={p.name} className="plan" data-tone={p.tone}>
              <h2>{p.name}</h2>
              <p className="plan-price"><b>{p.price}</b>{p.tone !== 'free' && <small>（税込）</small>}</p>
              <p className="plan-cycle">{p.cycle}</p>
              <p>{p.lead}</p>
              <ul>{p.has.map((x) => <li key={x}>{x}</li>)}</ul>
            </section>
          ))}
        </div>
        {other.length > 0 && <p className="plan-note">「みんなからの歌」は、一部のポストでは {other.map(yen).join('、')}（動画つき {other.map((y) => yen(y + OSONG.film)).join('、')}）でご案内しています。お支払いの前に、購入の画面に表示された価格が適用されます。</p>}

        <h2>買えるのはいつ・だれ</h2>
        <p>歌を買えるのは、ポストの持ち主だけです。1月1日0時（日本時間）以降、年賀状を開けたあとに、自分のポストのページから買えます。「みんなからの歌」は、文のある年賀状を3通以上開けるとつくれます。アカウントの登録はいりません。</p>

        <h2>お支払い</h2>
        <ul>
          <li>すべて<b>1回かぎりのお支払い</b>です。定期購入（サブスクリプション）ではなく、自動で更新・請求されることはありません。</li>
          <li>価格は税込です。商品代金のほかにかかる料金はありません。</li>
          <li>お支払い方法：PayPay、クレジットカード・デビットカード、Apple Pay、Google Pay、コンビニ払いなど。</li>
          <li>お支払いは、販売を代行する決済会社 Waffo（Waffo.com Limited）のページで行います。価格は米ドル建てで、PayPayなど日本円でのお支払いでは、上の金額とほぼ同じ円の金額が表示されます（為替によって数円前後することがあります）。Visa・Mastercard、Apple Pay、Google Pay は米ドルでのお支払いになります。</li>
          <li>歌は、お支払いのあと数分以内（ふつう1〜2分）に、動画はそのあと10分以内（ふつう3〜5分）にできあがり、ポストのページで受け取れます。</li>
        </ul>

        <h2>返金・キャンセル</h2>
        <p>デジタルの商品のため、お支払い後の返品・キャンセルはできません。ただし、お支払いをしたのに歌や動画ができあがらない、聴けない、保存できない場合と、二重にお支払いになった場合は、<a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a> へのご連絡で全額を返金します。お支払いの前に、見本の歌と動画、できあがった歌詞（みんなからの歌）でたしかめられます。</p>

        <h2>AIがつくる歌について</h2>
        <ul>
          <li>歌の歌詞と音楽は、<b>AIがつくったもの</b>です。歌詞は Anthropic の Claude、音楽と歌声は kie.ai の音楽生成AIがつくります。</li>
          <li>動画は、AIがつくる映像ではありません。届いた年賀状の絵柄と歌詞を、このサイトのサーバーで並べて動画にします。</li>
          <li>年賀状の言葉とできあがった歌詞は、つくる前とあとに自動で確認します。くわしくは<Link to="/content-policy">コンテンツポリシー</Link>をごらんください。</li>
        </ul>

        <p>くわしい条件は<Link to="/terms">利用規約</Link>と<Link to="/tokushoho">特定商取引法に基づく表記</Link>に、情報の扱いは<Link to="/privacy">プライバシーポリシー</Link>にあります。お問い合わせ：<a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a></p>
      </div>
    </>
  ),
})
