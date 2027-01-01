import { createFileRoute, Link } from '@tanstack/react-router'
import { PageHero, seo } from '../components/Chrome'

// What may not be written here, how to report it and what is done about it. The six kinds
// are named one by one: the payment provider's review (Waffo, generative AI) asks for exactly that.
const NO: [string, string][] = [
  ['性的な内容・アダルト（NSFW）', '性的な表現、わいせつな内容、裸の画像。'],
  ['暴力・残虐な内容', '暴力や流血、残虐な場面をえがく内容、脅し、自分や他人を傷つけることをすすめる内容。'],
  ['差別・ヘイトスピーチ', '人種、国籍、性別、宗教、障がい、性的指向などを理由に、人をおとしめる内容。嫌がらせやいじめ。'],
  ['児童の性的搾取（CSAM）・子どもを危険にさらす内容', '子どもを性的にえがく内容、子どもへの加害につながる内容。見つけたときは削除し、必要な機関に通報します。'],
  ['ディープフェイク・なりすまし', '実在の人になりすます内容、実在の人が言っていないこと・していないことを本当のように見せる内容。このサイトには、顔を入れかえる機能、実在の人の声や姿をつくる機能はありません。'],
  ['著作権・商標の侵害', '他人の歌詞、イラスト、写真、キャラクター、ブランド名などを、許可なく使う内容。'],
]

export const Route = createFileRoute('/content-policy')({
  head: () => seo({ title: 'コンテンツポリシー｜あけおめポスト', description: 'あけおめポストで書けない内容、報告の方法と対応。', path: '/content-policy' }),
  component: () => (
    <>
      <PageHero title="コンテンツポリシー" sub="最終更新：2027年1月1日" sticker="ema" />
      <div className="narrow prose">
        <p>あけおめポストは、友だちや家族に年賀状を書いて集めるサービスです。このページは、年賀状と画像のすべてにあてはまります。</p>

        <h2>書けない内容</h2>
        <p>年賀状にも、画像にも、次の内容は使えません。</p>
        <dl className="tokusho">
          {NO.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p>このほか、違法な内容、宣伝、URL、連絡先も書けません（<Link to="/terms">利用規約</Link>）。年賀状に添える画像は、自分で描いた・撮ったものにかぎります。ほかの人が写っている写真は、その人の許可があるものだけにしてください。</p>

        <h2>確認のしかた</h2>
        <p>報告された年賀状と画像は、運営が内容を見て判断します。</p>

        <h2>報告のしかた</h2>
        <ul>
          <li>ポストの持ち主は、年賀状を開いた画面の「報告する」から、その年賀状を報告できます。</li>
          <li>そのほかの内容は、<a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a> へ、ページのURLと理由を書いて送ってください。</li>
          <li>報告は運営が確認し、ふつう3日以内に対応します。</li>
        </ul>

        <h2>違反があったとき</h2>
        <ul>
          <li>年賀状・画像を、予告なく非表示にするか削除します。</li>
          <li>くり返す場合や重い違反では、ポストを削除し、そのネットワークからの画像の送信を止めます。</li>
          <li>法律に反する内容は、必要に応じて関係機関に通報します。</li>
        </ul>

        <h2>まちがいだと思うとき</h2>
        <p>年賀状や画像が止められた判断がまちがいだと思うときは、<a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a> へご連絡ください。人がもう一度確認します。</p>
      </div>
    </>
  ),
})
