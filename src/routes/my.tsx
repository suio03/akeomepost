import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { PageHero, seo } from '../components/Chrome'
import { CreateForm } from '../components/CreateForm'
import { Sticker } from '../components/Sticker'
import { owned, written } from '../lib/client'

export const Route = createFileRoute('/my')({
  head: () => seo({ title: 'マイポスト｜あけおめポスト', description: 'つくったポストと、年賀状を出したポスト。', path: '/my', noindex: true }),
  ssr: false,
  component: My,
})

function My() {
  const [mine, setMine] = useState<Array<[string, { name: string; at: number }]>>([])
  const [sent, setSent] = useState<Array<[string, { name: string; at: number }]>>([])
  useEffect(() => {
    setMine(Object.entries(owned()).sort((a, b) => b[1].at - a[1].at))
    setSent(Object.entries(written()).sort((a, b) => b[1].at - a[1].at))
  }, [])
  return (
    <>
      <PageHero title="マイポスト" sub="このブラウザに保存されています。別の端末では、持ち主用リンクから開いてください。" sticker="otoshidama" />
      <div className="narrow prose">
        <h2>つくったポスト</h2>
        {mine.length ? (
          <div className="cal-list">
            {mine.map(([id, c]) => (
              <Link key={id} to="/p/$id" params={{ id }} search={{}} className="cal-item">
                <Sticker s="kadomatsu" className="cal-item-stk" decorative />
                <b>{c.name || 'あけおめポスト'}</b>
                <span className="btn btn-red btn-small">開く</span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">このブラウザでつくったポストはまだありません。</p>
        )}
        <h2>年賀状を出したポスト</h2>
        {sent.length ? (
          <div className="cal-list">
            {sent.map(([id, c]) => (
              <Link key={id} to="/p/$id" params={{ id }} search={{}} className="cal-item">
                <Sticker s="otoshidama" className="cal-item-stk" decorative />
                <b>{c.name}</b>
                <span className="muted">投函ずみ</span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">このブラウザから出した年賀状はまだありません。</p>
        )}
        <p style={{ marginTop: 22 }}>
          <Link to="/send" className="btn btn-ghost btn-small">友だちに、先に年賀状を出す</Link>
        </p>
        {mine.length === 0 && (
          <div style={{ marginTop: 30 }}>
            <CreateForm placement="my" />
          </div>
        )}
      </div>
    </>
  )
}
