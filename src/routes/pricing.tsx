import { createFileRoute, Link } from '@tanstack/react-router'
import { PageHero, seo } from '../components/Chrome'

// Nothing is sold since 2027-01-01, when the songs made from letters were taken off.
const FREE = ['ポストをつくる・友だちにリンクを送る', '年賀状を何通でも受け取る（イラストや写真も1枚）', '元旦（1月1日0時・日本時間）から1通ずつ読む', '年賀状アルバムで印刷・画像として保存']

export const Route = createFileRoute('/pricing')({
  head: () => seo({ title: '料金｜あけおめポスト', description: 'あけおめポストは、すべて無料で使えます。登録もいりません。', path: '/pricing' }),
  component: () => (
    <>
      <PageHero title="料金" sub="すべて無料で使えます。" sticker="ema" />
      <div className="narrow prose">
        <div className="plans">
          <section className="plan" data-tone="free">
            <h2>無料</h2>
            <p className="plan-price"><b>¥0</b></p>
            <p className="plan-cycle">ずっと無料・登録不要</p>
            <p>年賀状を集めて、元旦に読む。あけおめポストは、すべて無料です。</p>
            <ul>{FREE.map((x) => <li key={x}>{x}</li>)}</ul>
          </section>
        </div>
        <p>いま販売している有料の商品はありません。年賀状からつくる歌（みんなからの歌、この手紙を歌に）の提供は、2027年1月1日に終了しました。</p>
        <p>くわしい条件は<Link to="/terms">利用規約</Link>に、情報の扱いは<Link to="/privacy">プライバシーポリシー</Link>にあります。お問い合わせ：<a href="mailto:contact@akeomepost.com">contact@akeomepost.com</a></p>
      </div>
    </>
  ),
})
