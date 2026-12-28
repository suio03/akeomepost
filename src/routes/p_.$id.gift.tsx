// Paying for an お守り in the phone's own browser. A writer in LINE's browser on Android has no wallet there, so the pay
// sheet's button opens this page in Chrome with /p/<id>/gift#w=<writer key>&c=<kind>&g=<grade>: the charm chosen, its
// price and the ways to pay, Google Pay first. The key is used for this payment only and is not kept in this browser.
import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { seo } from '../components/Chrome'
import { Charm } from '../components/Omamori'
import { PassPay } from '../components/PassPay'
import { ApiError, api, errorText, track } from '../lib/client'
import { OMAMORI, OMAMORI_NOTE, PAY_ONCE, omamoriCode, omamoriGrade, omamoriGradeById, omamoriKind } from '../lib/shared'

type Post = {
  id: string; name: string; payClient?: string; payLive?: boolean; omamori?: { yen: number } | null
  myLetter: { from: string; omamori?: string | null } | null
}
type Ask = { w: string; kind: string; grade: string; trial: boolean; v?: string }

export const Route = createFileRoute('/p_/$id/gift')({
  head: () => seo({ title: 'お守りを贈る | あけおめポスト', description: '年賀状にお守りを添えて贈ります。', path: '/p', noindex: true }),
  ssr: false,
  component: GiftPage,
})

function GiftPage() {
  const { id } = Route.useParams()
  const [post, setPost] = useState<Post | null>(null)
  const [error, setError] = useState('')
  const [given, setGiven] = useState<string | null>(null)
  const [, setPaying] = useState(false)
  // Kept in a ref: the effect can run twice, and the second run no longer finds the fragment in the address bar.
  const ask = useRef<Ask | null>(null)

  useEffect(() => {
    if (!ask.current) {
      const q = new URLSearchParams(window.location.hash.slice(1))
      const w = q.get('w') ?? ''
      const kind = omamoriKind(q.get('c'))
      const v = q.get('v') ?? ''
      if (/^[a-z0-9]{16,48}$/.test(w) && kind) {
        ask.current = { w, kind: kind.id, grade: omamoriGradeById(q.get('g')).id, trial: q.get('t') === '1', ...(/^[A-Za-z0-9_-]{8,64}$/.test(v) ? { v } : {}) }
      }
      if (window.location.hash) history.replaceState(null, '', window.location.pathname)
    }
    const a = ask.current
    if (!a) return setError('link')
    api<Post>(`/p/${id}?${new URLSearchParams({ w: a.w })}`)
      .then((p) => {
        if (!p.myLetter) return setError('link')
        setPost(p)
        if (p.myLetter.omamori) setGiven(p.myLetter.omamori)
        track('omamori_out_opened', { grade: a.grade, given: p.myLetter.omamori ? 1 : 0 })
      })
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'gone' : errorText(e)))
  }, [id])

  if (error) {
    return (
      <div className="narrow loading">
        <h1>{error === 'gone' ? 'ポストが見つかりません' : error === 'link' ? '年賀状が見つかりません' : 'うまく読みこめませんでした'}</h1>
        <p>{error === 'link' ? '年賀状を書いたアプリでポストを開いて、もう一度お試しください。' : error === 'gone' ? '' : error}</p>
        <Link to="/p/$id" params={{ id }} className="btn btn-ghost">ポストを見る</Link>
      </div>
    )
  }
  const a = ask.current
  if (!post || !a) return <div className="narrow loading"><p>読みこみ中…</p></div>
  const owner = post.name.trim().match(/^(.{1,12})のあけおめポスト$/)?.[1]
  const who = owner ? `${owner}さん` : 'ポストの持ち主'
  const code = given ?? omamoriCode(a.kind, a.grade)
  const k = omamoriKind(code)!
  const g = omamoriGrade(code)
  const yen = g.id === 'nami' ? (a.trial ? OMAMORI.trialYen : (post.omamori?.yen ?? OMAMORI.yen)) : g.yen
  const sale = !!post.omamori && !!post.payClient
  return (
    <div className="narrow gift-pay">
      <div className="notice">
        <h1>{given ? `${k.label}のお守りを贈りました` : `${who}へのお守り`}</h1>
        <div className="kinen-offer charm-pay">
          <Charm kind={code} className="charm-pay-pic" />
          {given ? (
            <>
              <p className="kinen-what">{who}のポストで、あなたの年賀状にかかっています。</p>
              <p className="gift-back">お支払いが終わりました。LINEに戻ると、年賀状にお守りがかかっています。このページは閉じてかまいません。</p>
            </>
          ) : sale ? (
            <>
              <p className="kinen-what">{post.myLetter!.from}さんから、{k.label}のお守り{g.id === 'nami' ? '' : `（${g.label}）`}を1つ</p>
              <p className="kinen-price">¥{yen.toLocaleString()}<small>（税込）</small></p>
              <p className="pay-once">{PAY_ONCE}</p>
              <PassPay
                item="omamori" postId={id} clientId={post.payClient!} live={!!post.payLive} yen={yen} onBusy={setPaying}
                order={{ charm: a.kind, grade: a.grade, ...(a.trial ? { price: 'trial' } : {}) }} as={{ w: a.w, v: a.v }}
                label={`¥${yen.toLocaleString()}を支払って贈る`}
                onPaid={() => { setGiven(code); track('omamori_out_paid', { grade: a.grade }) }}
              />
              <p className="kinen-fine">{OMAMORI_NOTE}{who}のポストで年賀状にかかり、元旦に年賀状と一緒に開きます。</p>
            </>
          ) : (
            <p className="kinen-what">いまはお守りを贈れません。</p>
          )}
        </div>
      </div>
    </div>
  )
}
