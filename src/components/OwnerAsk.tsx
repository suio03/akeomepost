import { useEffect } from 'react'
import { rememberOwned, setAsideOwned, track } from '../lib/client'

/** An owner key this browser holds without knowing whose hands it is in. `from`: the link just opened, one kept from before, or the help sheet. */
export type OwnerAsking = { k: string; from: 'link' | 'stored' | 'help' }

/**
 * Asked before a post is shown as its owner's: hundreds of owners sent the owner link to their friends in place of the
 * invitation (2026-12-31), and those friends could not write a card but could have opened the owner's after midnight.
 */
export function OwnerAsk({ id, name, ask, onFriend, onOwner }: { id: string; name: string; ask: OwnerAsking; onFriend: () => void; onOwner: () => void }) {
  useEffect(() => track('owner_ask_shown', { from: ask.from }), [ask.from])
  const answer = (who: 'friend' | 'owner') => {
    track('owner_ask_answered', { from: ask.from, who })
    if (who === 'friend') setAsideOwned(id, ask.k, name)
    else rememberOwned(id, ask.k, name, true)
    history.replaceState(null, '', window.location.pathname + window.location.search)
    if (who === 'friend') onFriend()
    else onOwner()
  }
  return (
    <div className="cal-page">
      <div className="narrow owner-ask">
        {name && <p className="owner-ask-name">{name}</p>}
        <h1>あなたは、どちらですか？</h1>
        <button type="button" className="btn btn-gold" onClick={() => answer('friend')}>友だちに年賀状を書きにきた</button>
        <button type="button" className="btn btn-ghost" onClick={() => answer('owner')}>このポストをつくった本人です</button>
        <p>ポストをつくった人だけが、届いた年賀状を開けられます。友だちのリンクから来た方は、上のボタンをえらんでください。</p>
      </div>
    </div>
  )
}
