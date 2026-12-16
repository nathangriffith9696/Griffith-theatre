'use client'

import { useEffect, useState } from 'react'
import type { Game } from '@/lib/sports'
import type { TvSyncRequest, TvSyncResult } from '@/lib/tv-sync'
import { useTheatre } from './theatre-provider'
import styles from './remote.module.css'

export function TvSyncControls({ game, disabled }: { game: Game; disabled: boolean }) {
  const { syncTv, now } = useTheatre()
  const [result, setResult] = useState<TvSyncResult>({ status: 'idle' })
  const [away, setAway] = useState('')
  const [home, setHome] = useState('')
  const [busy, setBusy] = useState(false)
  const [applied, setApplied] = useState(false)
  const { status } = result

  useEffect(() => {
    if (disabled || busy || (status !== 'enter' && status !== 'pending' && status !== 'suggested')) return
    let cancelled = false
    let timer: number
    async function check() {
      const response = await syncTv({ action: 'status', gameId: game.id })
      if (cancelled) return
      setResult(response)
      timer = window.setTimeout(check, 1000)
    }
    timer = window.setTimeout(check, 1000)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [busy, disabled, status, syncTv, game.id])

  async function send(request: TvSyncRequest) {
    setBusy(true)
    const response = await syncTv(request)
    setResult(response)
    setApplied(response.status === 'suggested' && Boolean(response.applied))
    setBusy(false)
  }

  return <fieldset className={styles.form}>
    <legend>Sync to my TV</legend>
    <p className={styles.muted}>Tap as soon as the scoreboard on your TV changes.</p>
    <button className={styles.action} type="button" disabled={disabled || busy}
      onClick={() => {
        const at = now()
        setAway('')
        setHome('')
        void send({ action: 'tap', gameId: game.id, at })
      }}>Score changed on my TV</button>
    {status === 'enter' && <form className={styles.form} onSubmit={event => {
      event.preventDefault()
      void send({ action: 'score', gameId: game.id, away: Number(away), home: Number(home) })
    }}>
      <p className={styles.muted}>Enter the scores you saw when you tapped.</p>
      <div className={styles.row}>
        <label>{game.away.fullName} score
          <input type="number" inputMode="numeric" min={0} max={999} step={1} required value={away}
            disabled={disabled || busy} onChange={event => setAway(event.target.value)} />
        </label>
        <label>{game.home.fullName} score
          <input type="number" inputMode="numeric" min={0} max={999} step={1} required value={home}
            disabled={disabled || busy} onChange={event => setHome(event.target.value)} />
        </label>
      </div>
      <button className={styles.action} type="submit" disabled={disabled || busy || !away || !home}>Check score</button>
    </form>}
    {status === 'pending' && <p role="status">Waiting briefly for the feed to report that score…</p>}
    {result.status === 'retry' && <p role="status">{result.message}</p>}
    {result.status === 'suggested' && <>
      <p role="status">{applied ? 'Applied delay' : 'Suggested delay'}: <strong>{result.delay} seconds</strong> · {result.sampleCount} {result.sampleCount === 1 ? 'sample' : 'samples'}</p>
      {result.feedBehind && <p className={styles.muted}>The feed was behind your TV for the latest tap. That sample calls for zero added delay.</p>}
      {result.seconds > 180 && <p className={styles.muted}>The measured delay was {result.seconds} seconds. The setting supports up to 180.</p>}
      <button className={styles.action} type="button" disabled={disabled || busy || applied}
        onClick={() => void send({ action: 'apply', gameId: game.id, delay: result.delay })}>Apply suggested delay</button>
    </>}
  </fieldset>
}
