import { createFileRoute } from '@tanstack/react-router'
import { PageHero, seo } from '../components/Chrome'

export const Route = createFileRoute('/terms')({
  head: () => seo({ title: '利用規約｜あけおめポスト', description: 'あけおめポストを使うときのルール。', path: '/terms' }),
  component: () => (
    <>
      <PageHero title="利用規約" sub="最終更新：2026年12月4日" sticker="ema" />
      <div className="narrow prose">
        <p>あけおめポストは、友だちの年賀状をひとつのポストに集めて元旦に開ける、無料のサービスです。ご利用いただくことで、この規約に同意したものとみなします。</p>
        <h2>やさしく使ってください</h2>
        <ul>
          <li>嫌がらせ、脅し、差別、性的な内容、違法な内容は書かないでください。</li>
          <li>宣伝、URL、連絡先（メールアドレス・電話番号など）は書けません。</li>
          <li>ポストのリンクは、年賀状を書いてくれそうな人にだけ送ってください。</li>
        </ul>
        <h2>書いた内容について</h2>
        <p>年賀状の内容は、書いた人の責任となります。この規約に反するポストや年賀状、複数の人から報告されたポストは、予告なく非表示または削除することがあります。</p>
        <h2>持ち主用リンク</h2>
        <p>持ち主用リンクはパスワードと同じです。リンクをなくしてブラウザのデータも消えた場合、ポストを復元することはできません。</p>
        <h2>保証について</h2>
        <p>本サービスは現状のまま提供されます。年末年始も動くよう努めますが、常に利用できることは保証できません。</p>
        <h2>データの削除</h2>
        <p>すべてのポストと年賀状は、1月31日を過ぎると自動で削除されます。</p>
        <h2>お問い合わせ</h2>
        <p><a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a></p>
      </div>
    </>
  ),
})
