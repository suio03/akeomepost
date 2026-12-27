import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { PopupCard } from '../components/PopupCard'
import type { CardData } from '../lib/popupCard'
import { SAMPLE_CARD } from '../lib/specialSample'

// The pop-up card with made-up friends, to look at while it is being designed. Shown on the dev server only.
const NAMES = ['ゆい', 'そうた', 'みお', 'はな', 'りく', 'さき', 'こうき', 'えま', 'ママ', 'けんた', 'あおい', 'ひなた', 'れん', 'つむぎ', 'はると', 'めい']
const STAMPS = ['hitsuji', 'daruma', 'manekineko', 'kagamimochi', 'fuji', 'tsuru', 'takarabune', 'shishimai']

function Lab() {
  const [n, setN] = useState(7)
  const [sealed, setSealed] = useState(false)
  const [phone, setPhone] = useState(false)
  const [step, setStep] = useState('')
  // ?sample: the card sold as the sample of 特別版, to make its picture from.
  const data: CardData = typeof location !== 'undefined' && location.search.includes('sample') ? (location.search.includes('plain') ? { ...SAMPLE_CARD, special: false, lines: [] } : SAMPLE_CARD) : {
    title: 'ゆいのあけおめポスト', owner: 'ゆい', count: n, sealed,
    friends: NAMES.slice(0, n).map((name, i) => ({ name, sticker: STAMPS[i % STAMPS.length] })),
    lines: sealed ? [] : ['今年もいっぱい遊ぼうね！', '受験がんばれ、応援してる', 'また旅行いこう'],
  }
  return (
    <div style={{ position: 'fixed', inset: 0, background: phone ? '#333' : '#efe3cd', zIndex: 50 }}>
      <PopupCard data={data} className="lab-card" onPicture={setStep} />
      <style>{`.lab-card{position:absolute!important;inset:0 ${phone ? 'calc(50% - 28.1vh)' : '0'};background:#efe3cd}`}</style>
      <div style={{ position: 'absolute', left: 8, top: 8, display: 'flex', gap: 6, font: '12px sans-serif' }}>
        {[3, 7, 12, 16].map((v) => <button key={v} type="button" onClick={() => setN(v)}>{v}人</button>)}
        <button type="button" onClick={() => setSealed(!sealed)}>{sealed ? '元旦まえ' : '元旦'}</button>
        <button type="button" onClick={() => setPhone(!phone)}>{phone ? 'スマホ' : 'PC'}</button>
        <span>{step}</span>
      </div>
    </div>
  )
}

export const Route = createFileRoute('/lab/card')({
  component: () => (import.meta.env.DEV ? <Lab /> : null),
})
