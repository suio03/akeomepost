import { Link, createFileRoute } from '@tanstack/react-router'
import { CreateForm } from '../components/CreateForm'
import { Sea, Twinkle, seo } from '../components/Chrome'
import { Hagaki } from '../components/Hagaki'
import { Questions } from '../components/Questions'
import { Sticker } from '../components/Sticker'
import { track } from '../lib/client'

const FAQ = [
  {
    q: 'あけおめポストとは何ですか？',
    a: '友だちからの年賀状をひとつのポストに集めて、元日（1月1日0時）にまとめて開けるオンラインの寄せ書きサービスです。ポストをつくってリンクを送ると、友だちが1人1通ずつ、ひとことの年賀状とスタンプを投函できます。',
  },
  {
    q: '無料ですか？登録は必要ですか？',
    a: '無料です。ポストをつくる人も、年賀状を書く友だちも、会員登録・メールアドレス・アプリのインストールは必要ありません。LINEなどで届いたリンクをブラウザで開くだけで使えます。',
  },
  {
    q: '元旦より前に読むことはできますか？',
    a: '年賀状は1月1日0時（日本時間）まで封をしたままで、サーバー側で鍵をかけています。それまでは誰から届いたか（差出人の名前とスタンプ）だけが見えます。ポストの持ち主だけは、有料の「早めに読む」で元旦より前に開けられます。',
  },
  {
    q: '年賀状には何を書けますか？',
    a: 'スタンプ1つと、200文字までのメッセージです。差出人の名前は20文字まで。描いたイラストや写真を1枚添えることもできます（大きい画像は自動で小さくなり、撮影場所などの情報は消えます）。動画・URL・メールアドレス・電話番号は書けません。',
  },
  {
    q: '1人で何通まで出せますか？',
    a: '1つのポストに1人1通です。元旦に開封されるまでは、何度でも書き直したり取り消したりできます。',
  },
  {
    q: '年賀状を読めるのは誰ですか？',
    a: 'ポストの持ち主と、書いた本人だけです。持ち主は1月1日0時（日本時間）から読めます（有料の「早めに読む」を使うと、それより前に読めます）。書いた友だちは自分の年賀状を見たり書き直したりできますが、ほかの人の年賀状の中身は見えません。',
  },
  {
    q: '年賀状の返事はもらえますか？',
    a: 'もらえます。年賀状を投函したあと、自分のポストをつくる（すでにあるポストを知らせる）と、持ち主のポストに「返事を書こう」と表示されます。持ち主はそこから、あなたのポストに返事の年賀状を書けます。',
  },
  {
    q: 'インスタやTikTokでも招待できますか？',
    a: 'できます。ポストのページから、ストーリー用の画像を保存して投稿してください。画像にはポストのコードが入っていて、見た人は akeomepost.com/code でコードを入れるとポストを開けます。',
  },
  {
    q: '紙の年賀状のかわりになりますか？',
    a: '郵便の年賀状とはちがい、はがき代も住所もいりません。住所を知らない友だちや、海外にいる家族からも届きます。手描きのイラストや写真も1枚添えられます。紙の年賀状と組み合わせて使うのもおすすめです。',
  },
  {
    q: '別のスマホでポストを開くには？',
    a: 'ポストをつくったブラウザが「マイポスト」として覚えています。別の端末で開くときは、ポストのページにある「持ち主用リンク」を保存して使ってください。このリンクは年賀状を開けられる鍵なので、人には送らないでください。',
  },
  {
    q: '年賀状はいつまで残りますか？',
    a: 'あなたが削除するまで残ります。開けた年賀状は「年賀状アルバム」にまとまり、印刷して紙で残したり、画像でスマホに保存したりできます。ポストはいつでも自分で削除できます。なお、13か月のあいだ一度も開かれなかったポストは自動で削除されます。',
  },
  {
    q: '喪中の人がいるときは？',
    a: '喪中の方には、「おめでとう」を使わずに送るのがマナーです。あけおめポストに招待するのは控えるか、「今年もよろしくね」「落ち着いたらごはん行こう」のような、お祝いのことばを使わないメッセージにしましょう。自分が喪中のときは、ポストをつくらずに、松の内（1月7日）が明けてから寒中見舞いとして連絡するのもおすすめです。',
  },
]

const FACTS: Array<[string, string]> = [
  ['開封日時', '1月1日 0:00（日本時間）、サーバーで鍵をかけています'],
  ['書く人', '友だち・家族・同僚。1人1通まで'],
  ['1通の中身', 'スタンプ1つ＋200文字までのメッセージ＋画像1枚（任意）'],
  ['画像', '写真やイラストを1枚添えられる。元旦まで封をしたまま、見られるのは持ち主だけ'],
  ['届く前に見えるもの', '差出人の名前とスタンプだけ'],
  ['シェア', 'リンク1つ。LINE・Xはボタンひとつ、インスタ・TikTokにはストーリー用の画像'],
  ['返事', '書いた友だちもポストをつくると、持ち主から返事の年賀状が届く'],
  ['登録', '不要（つくる人も書く人も）'],
  ['料金', '無料'],
  ['書けないもの', '動画・URL・連絡先'],
  ['データ', '自分で削除できる・アルバムで残せる'],
]

const TITLE = 'あけおめポスト｜みんなの年賀状が元旦に届くオンライン寄せ書き（無料・登録不要）'
const DESCRIPTION =
  '友だちの年賀状をひとつのポストに集めて、元日0時にまとめて開けるオンライン寄せ書き。リンクを送るだけで、登録不要・無料。あけおめメッセージを1人1通ずつ届けよう。'

export const Route = createFileRoute('/')({
  head: () => {
    const h = seo({ title: TITLE, description: DESCRIPTION, path: '/' })
    return {
      ...h,
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'WebApplication',
                name: 'あけおめポスト',
                url: 'https://akeomepost.com/',
                inLanguage: 'ja',
                applicationCategory: 'LifestyleApplication',
                operatingSystem: 'Any',
                description: DESCRIPTION,
                offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' },
              },
              {
                '@type': 'FAQPage',
                mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
              },
            ],
          }),
        },
      ],
    }
  },
  component: Home,
})

/** Hero art: a floating lacquer box of 年賀はがき; a few swing open in turn to show their sticker. Decorative only. */
const HERO: Array<{ s: string; from: string; delay?: number }> = [
  { s: 'tsuru', from: 'ゆい' }, { s: 'kadomatsu', from: 'けんた', delay: 0 }, { s: 'ume', from: 'みお' }, { s: 'manekineko', from: 'りく' },
  { s: 'hitsuji', from: 'あや', delay: -2 }, { s: 'sensu', from: 'そうた' }, { s: 'kame', from: 'はな' }, { s: 'fuji', from: 'こうき', delay: -4 },
  { s: 'takarabune', from: 'さき' }, { s: 'shishimai', from: 'ママ' }, { s: 'daruma', from: 'ゆうと', delay: -1 }, { s: 'omikuji', from: 'えま' },
]

function HeroPost() {
  return (
    <div className="hc-scene" aria-hidden="true">
      <div className="hc-glow" />
      <div className="hc-cab">
        <div className="hc-top">
          <span className="plaque">2027年 元旦</span>
        </div>
        <div className="hc-doors">
          {HERO.map((d, i) => (
            <div key={i} className={`hc-cell${d.delay !== undefined ? ' cycle' : ''}`}>
              {d.delay !== undefined && (
                <div className="hc-inside">
                  <Sticker s={d.s} decorative />
                </div>
              )}
              <div className="hc-leaf" style={d.delay !== undefined ? { animationDelay: `${d.delay}s` } : undefined}>
                <div className="hc-face hc-front">
                  <Hagaki from={d.from} sticker={d.s} />
                </div>
                <div className="hc-face hc-back" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <Sticker s="kagamimochi" decorative className="hc-float f1" />
      <Sticker s="hagoita" decorative className="hc-float f2" />
      <Sticker s="hitsuji" decorative className="hc-float f3" />
      <Sticker s="daruma" decorative className="hc-float f4" />
    </div>
  )
}

const PREVIEW = ['ゆい', 'けんた', 'みお', 'りく', 'あや', 'そうた', 'はな', 'こうき', 'さき', '', '', '']

/** The four steps on the homepage, each with a real phone screen from /public/how (390×844 at 2×, shrunk to 600 wide). */
const HOW = [
  {
    img: '1-make', stk: 'kadomatsu', title: 'ポストをつくる',
    text: '名前を入れてデザインを選び、「つくる」を押すだけ。メールアドレスも登録もいりません。10秒ほどでできあがります。',
    alt: 'ポストの名前「ゆいのあけおめポスト」を入れて、デザインを選ぶ画面',
  },
  {
    img: '2-send', stk: 'otoshidama', title: 'リンクを送る',
    text: 'LINEのグループにボタンひとつで送れます。XやInstagramにも。届いた数が5通・10通・20通になると、ポストの着せかえがふえます。',
    alt: 'LINEのグループに送るボタンと、届いた年賀状が9通並んだポストの画面',
  },
  {
    img: '3-write', stk: 'ema', title: '友だちが書く',
    text: '友だちは切手を選んで、ひとこと年賀状を書いて投函します。絵や写真も1枚そえられます。書く人も登録はいりません。',
    alt: '友だちが切手を選び、ひとこと年賀状を書いている画面',
  },
  {
    img: '4-open', stk: 'hatsuhinode', title: '元旦に開ける',
    text: '1月1日0時（日本時間）に鍵が開きます。タップして1通ずつ開封。届いた数は画像にしてシェアできます。',
    alt: '元旦に年賀状を開けて、けんたさんからのメッセージを読んでいる画面',
  },
] as const

function Home() {
  return (
    <>
      <section className="hero" id="top">
        <Twinkle />
        <div className="hero-sun" aria-hidden="true" />
        <Sea />
        <div className="wrap">
          <div className="hero-copy">
            <span className="hero-kicker">2027 謹賀新年</span>
            <h1>
              <span>みんなの年賀状が、</span>
              <span>
                <em>元旦</em>に
              </span>
              <span>まとめて届く。</span>
            </h1>
            <p className="lead">
              あけおめポストは、友だちの年賀状をひとつのポストに集めて、1月1日0時にまとめて開けるオンライン寄せ書きです。リンクを送るだけ。
            </p>
            <CreateForm placement="hero" compact />
            <p className="hero-gift">
              <Link to="/send" onClick={() => track('cta_gift', { from: 'hero' })}>友だちに、こちらから先に年賀状を出す ›</Link>
            </p>
            <ul className="ticks">
              <li>無料</li>
              <li>登録・アプリ不要</li>
              <li>元旦まで開けられない</li>
              <li>LINEで送れる</li>
              <li>絵や写真も1枚添えられる</li>
            </ul>
          </div>
          <HeroPost />
        </div>
      </section>

      <section className="block wrap" id="how">
        <div className="section-head">
          <h2>あけおめポストのつかい方</h2>
          <p>つくるのは1人、書くのはみんな。元旦に開けるのは、ポストをつくったあなたです。下はスマホで見たときの実際の画面です。</p>
        </div>
        <ol className="demo-steps">
          {HOW.map((h, i) => (
            <li key={h.img} className="demo-step">
              <div className="phone">
                <img className="phone-screen" src={`/how/${h.img}.webp`} alt={h.alt} width={600} height={1298} loading="lazy" decoding="async" />
                <Sticker s={h.stk} className="phone-stk" decorative />
              </div>
              <div className="demo-cap">
                <span className="demo-num" aria-hidden="true">{i + 1}</span>
                <div>
                  <h3>{h.title}</h3>
                  <p>{h.text}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="block wrap">
        <div className="split">
          <div className="mini-cab" aria-label="ポストの例">
            <p className="mini-cab-top">
              <span className="plaque">ゆいのあけおめポスト</span>
              <span className="mini-cab-count">9通 届いています</span>
            </p>
            <div className="mini-cal">
              {PREVIEW.map((f, i) => (
                <div key={i} className={`d ${f ? 'e' : ''}`}>
                  {f && <span>{f}</span>}
                </div>
              ))}
            </div>
          </div>
          <div>
            <h2>元旦までは、だれから届いたかだけ</h2>
            <p>
              大晦日まで、ポストに見えるのは差出人の名前とスタンプだけ。中身は1月1日0時まで封をしたまま届きます。
            </p>
            <div className="demo-card">
              <Sticker s="hitsuji" className="demo-stk" decorative />
              <p className="modal-kicker">謹賀新年 ・ けんたさんから</p>
              <div className="note-paper">
                あけおめ！昨年は引っ越しの手伝いありがとう。今年こそ、みんなで富士山のぼろう。今年もよろしく！
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="block narrow">
        <div className="section-head">
          <h2>あけおめポストの特徴</h2>
        </div>
        <table className="facts">
          <tbody>
            {FACTS.map(([k, v]) => (
              <tr key={k}>
                <th scope="row">{k}</th>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="block wrap">
        <div className="section-head">
          <h2>こんな人たちの年賀状に</h2>
          <p>住所を知らなくても、はがきがなくても、リンクひとつで新年のあいさつが集まります。</p>
        </div>
        <div className="ideas">
          {[
            ['仲よしグループ', 'shishimai', 'グループLINEにリンクを貼れば、みんなのあけおめが1か所に。'],
            ['離れて暮らす家族', 'kagamimochi', 'おじいちゃん、おばあちゃん、いとこ。遠くの家族からもまとめて届きます。'],
            ['部活・サークル', 'hagoita', '卒業した先輩や後輩にも。メンバーの年賀状をまとめて贈れます。'],
            ['職場・チーム', 'daruma', '堅すぎない新年のあいさつに。上司や同僚へのひとことにも。'],
            ['推し活なかま', 'manekineko', 'SNSでつながった友だちとも、住所を交換せずに年賀状を。'],
            ['海外にいる友だち', 'hatsuhinode', '国際郵便もいりません。時差があっても、開くのは日本時間の元日0時。'],
            ['イラストを描く人', 'tsuru', '描いたお年賀イラストを、元旦0時まで封をして届けられます。'],
          ].map(([b, s, t], i) => (
            <div className={i === 6 ? 'idea wide' : 'idea'} key={b}>
              <Sticker s={s} className="idea-stk" decorative />
              <div>
                <b>{b}</b>
                <span>{t}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="block wrap">
        <div className="section-head">
          <h2>年賀状のひとこと、なにを書く？</h2>
          <p>短くても、気持ちは伝わります。リンクといっしょに友だちに送ってみてください。</p>
        </div>
        <div className="ideas">
          {[
            ['昨年のありがとう', 'otoshidama', 'ちゃんとお礼を言えていなかったこと、ひとつ。'],
            ['今年いっしょにやりたいこと', 'fuji', '旅行、ごはん、挑戦。書いたら約束になります。'],
            ['昨年いちばんの思い出', 'tako', '「あの日のこと、覚えてる？」から始めてみよう。'],
            ['内輪ネタ', 'omikuji', 'ふたりにしかわからない、ひとことだけ。'],
            ['新年の願いごと', 'ema', '相手の一年がいい年になるように。'],
            ['干支にちなんで', 'hitsuji', '未年の2027年は、ひつじのスタンプで。'],
          ].map(([b, s, t]) => (
            <div className="idea" key={b}>
              <Sticker s={s} className="idea-stk" decorative />
              <div>
                <b>{b}</b>
                <span>{t}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="block narrow">
        <div className="section-head">
          <h2>紙の年賀状、あけおめLINEとのちがい</h2>
        </div>
        <p>
          紙の年賀状は、はがきを買って、住所を調べて、年末までに投函する必要があります。あけおめLINEは手軽ですが、
          元日0時に通知がいっせいに届いて、ほかのメッセージに埋もれてしまいがちです。
        </p>
        <p>
          あけおめポストは、その間にあるサービスです。友だちは年末のうちに好きなタイミングで書いておき、年賀状は1か所にたまります。
          そして元旦に、届いた年賀状を1通ずつ開けられます。イラストや写真も1枚添えられて、住所がいらず、無料で、何人からでも届きます。
        </p>
      </section>

      <section className="block narrow faq" id="faq">
        <div className="section-head">
          <h2>よくある質問</h2>
        </div>
        {FAQ.map((f) => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
        <p className="faq-more">紙の年賀状やLINE用の画像がほしいときは、<Link to="/nengajo-template">年賀状テンプレート（無料・登録不要）</Link>で絵柄面を作って、ダウンロード・印刷できます。</p>
        <p className="faq-more">ここにない質問は、すぐ下の<a href="#qa">質問・アイデア</a>へどうぞ。運営が返信します。</p>
      </section>

      <Questions />

      <section className="wrap">
        <div className="cta-band">
          <Twinkle count={18} />
          <Sticker s="kadomatsu" className="cta-stk s1" decorative />
          <Sticker s="hatsuhinode" className="cta-stk s2" decorative />
          <Sticker s="hitsuji" className="cta-stk s3" decorative />
          <Sticker s="tako" className="cta-stk s4" decorative />
          <h2>年末のうちに、ポストを立てよう</h2>
          <p>早めにリンクを送るほど、元旦に開ける年賀状が増えます。</p>
          <a href="#top" className="btn btn-gold" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
            あけおめポストをつくる
          </a>
        </div>
      </section>
    </>
  )
}
