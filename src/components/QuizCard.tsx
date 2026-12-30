// すごクイズ (sugoquiz.com, the same owner's daily quiz) inside a post page. Nearly every visitor is in LINE's or
// Instagram's built-in browser, where a link out is a step away from the page few take: so one question is played
// here first, scored from a list in the bundle (no request), and the link out comes with the result.
// The links open in the same tab: a new window often fails in those browsers, and the back button returns here.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { expArm, track } from '../lib/client'
import { QUIZ_ANSWERS, QUIZ_NOTE, QUIZ_TEXT } from '../lib/quizSample'

export type QuizPlace = 'after_letter' | 'owner_wait' | 'owner_open'
const SITE = 'https://sugoquiz.com'
/** The link out, tagged so that sugoquiz's analytics know the visit came from here and from which card. */
const out = (path: string, place: QuizPlace) =>
  `${SITE}${path}?${new URLSearchParams({ utm_source: 'akeomepost', utm_medium: 'referral', utm_campaign: place })}`

/** The form answers are compared in, as sugoquiz does: width, case, katakana, spaces and punctuation ignored. */
function norm(s: string): string {
  let t = s.normalize('NFKC').toLowerCase()
  t = t.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
  t = t.replace(/[\s\u3000・･、。，．,.!！?？「」『』（）()［］\[\]【】〜~\-‐－—―=＝'’"”“:：;；\/／]/g, '')
  if (t.length > 3) t = t.replace(/(です|だよ|かな)$/, '')
  return t
}
let index: Map<string, [string, number]> | null = null
function find(text: string) {
  if (!index) {
    index = new Map()
    for (const [display, tier, ...alt] of QUIZ_ANSWERS) for (const s of [display, ...alt]) index.set(norm(s), [display, tier])
  }
  return index.get(norm(text)) ?? null
}

const SHARE = ['', '5人に1人以上', '約10人に1人', '約15人に1人', '約30人に1人', '約100人に1人', '200人に1人もいない']
const PIPS: Record<number, [number, number][]> = {
  1: [[12, 12]],
  2: [[7, 7], [17, 17]],
  3: [[7, 7], [12, 12], [17, 17]],
  4: [[7, 7], [17, 7], [7, 17], [17, 17]],
  5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]],
  6: [[7, 6], [17, 6], [7, 12], [17, 12], [7, 18], [17, 18]],
}
function Die({ n, size }: { n: number; size: number }) {
  return (
    <svg className="quiz-die" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={`${n}の目`}>
      <rect x="1.5" y="1.5" width="21" height="21" rx="5" />
      {PIPS[n].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={n === 1 ? 3.4 : 2.1} className={n === 1 ? 'one' : undefined} />)}
    </svg>
  )
}

/** Sends `event` once, when the card is first on screen. */
function useShown(event: string, place: QuizPlace, arm?: string | null) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || arm === null || typeof IntersectionObserver !== 'function') return
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        track(event, arm ? { place, arm } : { place })
        io.disconnect()
      }
    }, { threshold: 0.5 })
    io.observe(el)
    return () => io.disconnect()
  }, [event, place, arm])
  return ref
}

/**
 * Experiment quiz_pick (2026-12-31): of those who saw the card with the text field, 23% tried an answer, and half of
 * those who answered went on to sugoquiz whatever the dice, so the loss is at the keyboard. Arm pick shows six
 * answers to tap, with the text field one tap away; arm type is the text field as before.
 */
const ARMS = ['type', 'pick'] as const
const PICKS = ['鮭', '梅', 'ツナマヨ', '昆布', '明太子', 'いくら']

/** One question to try, then the link to the day's seven. */
export function QuizCard({ place, unlocked }: { place: QuizPlace; unlocked: boolean }) {
  // Drawn after the first paint: the server cannot know the arm.
  const [arm, setArm] = useState<(typeof ARMS)[number] | null>(null)
  useEffect(() => setArm(expArm('ap_quiz_pick', ARMS)), [])
  const ref = useShown('quiz_shown', place, arm)
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const [hit, setHit] = useState<[string, number] | null>(null)
  const [miss, setMiss] = useState('')
  const tries = useRef(0)

  function answer(t: string, how: 'type' | 'pick') {
    tries.current++
    const found = find(t)
    if (found) {
      setHit(found)
      setMiss('')
      track('quiz_answered', { place, dice: found[1], n: tries.current, arm: arm ?? 'type', how })
    } else {
      setMiss(t.slice(0, 20))
      setText('')
      track('quiz_miss', { place, a: t.slice(0, 20), n: tries.current, arm: arm ?? 'type' })
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    const t = text.trim()
    if (t) answer(t, 'type')
  }
  const picking = arm === 'pick' && !typing

  return (
    <div className="notice quiz-card" ref={ref}>
      <p className="quiz-eyebrow">
        <Die n={1} size={20} />
        {unlocked ? 'お正月のひまつぶしに1問' : '元旦を待つあいだに1問'}
      </p>
      <h2><span>{QUIZ_TEXT}、</span><span>答えてみて</span></h2>
      {hit ? (
        <>
          <div className="quiz-hit" role="status">
            <Die n={hit[1]} size={64} />
            <div>
              <b>{hit[1]}マス進みました</b>
              <span><span>「{hit[0]}」は、</span><span>{SHARE[hit[1]]}の答え</span></span>
            </div>
          </div>
          <div className="quiz-track" aria-hidden="true">
            {[1, 2, 3, 4, 5, 6].map((i) => <i key={i} className={i === hit[1] ? 'at' : i < hit[1] ? 'on' : undefined} />)}
          </div>
          <p className="quiz-why">すごクイズは毎日7問。7問で最大42マス、すごろくの「上がり」をめざします。</p>
          <a className="btn btn-red" href={out('/', place)} onClick={() => track('quiz_out', { place, dice: hit[1], at: 'result', arm: arm ?? 'type' })}>
            今日の7問で、上がりをめざす
          </a>
          <button type="button" className="btn-link" onClick={() => { setHit(null); setText('') }}>別の答えもためす</button>
        </>
      ) : (
        <>
          <p className="quiz-why">正解はたくさん。ほかの人が答えない正解ほど、すごろくのコマが大きく進みます。</p>
          {picking ? (
            <>
              <div className="quiz-picks">
                {PICKS.map((a) => <button key={a} type="button" onClick={() => answer(a, 'pick')}>{a}</button>)}
              </div>
              <button type="button" className="btn-link" onClick={() => { setTyping(true); track('quiz_type_opened', { place }) }}>
                ほかの答えを書く
              </button>
            </>
          ) : (
            <form className="quiz-form" onSubmit={submit}>
              <input
                className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={20}
                placeholder="例：梅" aria-label="答え" autoComplete="off" enterKeyHint="done" autoFocus={typing}
              />
              <button type="submit" className="btn btn-red">答える</button>
            </form>
          )}
          {miss && <p className="quiz-miss" role="status">「{miss}」は、まだ一覧にありません。別の答えでもう一度どうぞ。</p>}
          {!picking && <p className="quiz-fine">{QUIZ_NOTE}</p>}
        </>
      )}
      <p className="quiz-fine">
        すごクイズ ・ 毎日7問 ・ 登録なし
        {!hit && <>　<a href={out('/', place)} onClick={() => track('quiz_out', { place, dice: 0, at: 'link', arm: arm ?? 'type' })}>今日の7問をあそぶ</a></>}
      </p>
    </div>
  )
}

/**
 * For an owner who has opened the letters: the friends who wrote are right there, so the card asks to make a group
 * (組) and play against them. From 1 to 3 January the groups are ranked (正月三が日すごろく大会).
 */
export function KumiCard({ season, writers }: { season: number; writers: number }) {
  const place: QuizPlace = 'owner_open'
  const ref = useShown('kumi_shown', place)
  // The contest ends when 3 January ends in Japan.
  const [contest, setContest] = useState(true)
  useEffect(() => setContest(Date.now() < Date.UTC(season, 0, 3, 15)), [season])
  return (
    <div className="notice quiz-card" ref={ref}>
      <p className="quiz-eyebrow">
        <Die n={1} size={20} />
        {contest ? '正月三が日すごろく大会 ・ 1月1日〜3日' : 'すごクイズ ・ 毎日7問のすごろくクイズ'}
      </p>
      <h2>{writers >= 2 ? `年賀状をくれた${writers}人と、組で対戦` : '家族や友だちと、組で対戦'}</h2>
      <p className="quiz-why">
        正解がたくさんあるお題に1つ答える、毎日7問のクイズ。ほかの人が答えない正解ほど、すごろくのコマが進みます。
        {contest ? 'みんな同じお題に答えて、3日間の合計マスで組の番付（横綱・大関…）が決まります。' : 'みんな同じお題に答えて、組の中で順位が並びます。'}
      </p>
      {/* The seven questions first: a visitor who has not played does not know what a group is for, and the result page there asks to invite in one tap. */}
      <a className="btn btn-red" href={out('/', place)} onClick={() => track('quiz_out', { place, dice: 0, at: 'kumi', writers })}>
        まず今日の7問をあそぶ
      </a>
      <p className="quiz-fine">
        あそんだあと、招待リンクをLINEに送るだけで組ができます。登録はいりません。　
        <a href={out('/kumi', place)} onClick={() => track('kumi_out', { place, writers })}>先に組をつくる</a>
      </p>
    </div>
  )
}
