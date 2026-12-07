'use client'

import { useState, type FormEvent } from 'react'
import { useTheatre } from '../../components/theatre-provider'
import style from './party.module.css'

export default function PartyPage() {
  const { connected, send } = useTheatre()
  const [guest, setGuest] = useState('')
  const [song, setSong] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const request = song.trim()
    if (pending || !connected || !request) return
    setMessage('')
    setPending(true)
    try {
      const result = await send({ type: 'request', song: request, guest: guest.trim() || 'Guest' })
      if (result.ok) {
        setSong('')
        setMessage('Request sent to the host.')
      } else {
        setMessage(result.error)
      }
    } catch {
      setMessage('Connection interrupted. Try again once connected.')
    } finally {
      setPending(false)
    }
  }

  return <main className={style.page}>
    <section className={style.panel}>
      <div className={style.brand}>Griffith Theatre</div>
      <h1>Request a song</h1>
      <p>Send a track to the host’s music queue.</p>
      <form onSubmit={submit}>
        <label htmlFor="requested-song">Song and artist</label>
        <input id="requested-song" value={song} onChange={(event) => setSong(event.target.value)} placeholder="Song title – Artist" required maxLength={100} />
        <label htmlFor="guest-name">Nickname <span>(optional)</span></label>
        <input id="guest-name" value={guest} onChange={(event) => setGuest(event.target.value)} placeholder="Guest" maxLength={40} />
        <button disabled={pending || !connected || !song.trim()}>{pending ? 'Sending…' : 'Send request'}</button>
        <p className={style.status} role="status">{!connected ? 'Connecting to Griffith Theatre…' : message}</p>
      </form>
    </section>
  </main>
}
