'use client'

import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { boardColors, type MediaItem, type PieceColor, type Screen, type TheatreState } from '../lib/theatre'
import { formatPlaybackTime, movieCatalog, simulatedMusicSnapshot } from '../lib/entertainment'
import { LanternTrailBoard } from './lantern-trail-board'
import style from './entertainment-display.module.css'

type Props = { state: TheatreState; screen: Screen; now: number }

function Cinema({ state, screen, now }: Props) {
  const { cinema } = state
  const selected = movieCatalog.find(({ id }) => id === cinema.movieId)
  const posterIndex = Math.floor(now / 9000) + (screen === 'right' ? 1 : 0)
  const poster = selected ?? movieCatalog[posterIndex % movieCatalog.length]
  const elapsed = Math.min(poster.duration, Math.max(0, cinema.offset + (cinema.playing ? (now - cinema.startedAt) / 1000 : 0)))
  const status = elapsed >= poster.duration ? 'Finished' : cinema.playing ? 'Playing' : 'Paused'

  if (screen === 'table' && !selected) {
    return <section className={style.frame}>
      <div className={style.eyebrow}>Griffith Theatre · Cinema</div>
      <h1 className={style.heading}>Find your next movie</h1>
      <p className={style.meta}>Choose a title on the remote to see the playback timer here.</p>
    </section>
  }

  return <section className={`${style.frame} ${screen === 'table' ? style.cinemaTable : style.cinema}`}>
    <div aria-hidden="true" className={`${style.art} ${style[poster.art]}`} />
    <div className={style.eyebrow}>{selected ? status : 'Featured'} · Simulated catalog</div>
    <h1 className={style.heading}>{poster.title}</h1>
    <p className={style.meta}>{poster.genre} · {poster.year}{screen !== 'table' && <span data-focus-secondary> · {poster.tagline}</span>}</p>
    {screen === 'table' && (
      <div className={style.playback}>
        <div className={style.track} role="progressbar" aria-label="Movie progress" aria-valuenow={Math.round(elapsed)} aria-valuemax={poster.duration}>
          <div className={style.progress} style={{ width: `${elapsed / poster.duration * 100}%` }} />
        </div>
        <div className={style.elapsed}><span>{formatPlaybackTime(elapsed)}</span><span>{formatPlaybackTime(poster.duration)}</span></div>
      </div>
    )}
  </section>
}

const tileColors: Record<PieceColor, string> = { rose: '#df8cb0', amber: '#f6bc74', mint: '#91cead', violet: '#b59bdf' }

function Game({ state, screen }: Props) {
  const { players, turn, lastDraw, winner } = state.game
  const current = players[winner ?? turn]
  const standings = [...players].sort((a, b) => b.position - a.position)
  if (screen === 'left') return <section className={`${style.frame} ${style.boardFrame} ${style.center}`}>
    <div className={style.eyebrow}>Lantern Trail · {winner === null ? 'Current player' : 'Winner'}</div>
    <h1 className={style.heading}>{current?.name ?? 'Ready to play?'}</h1>
    <p className={style.meta}>{lastDraw ? `Last draw · ${lastDraw}` : 'Start a game from the remote'}</p>
    {lastDraw && <div className={style.draw} style={{ backgroundColor: tileColors[lastDraw] }} aria-hidden="true" />}
  </section>
  if (screen === 'right') return <section className={`${style.frame} ${style.boardFrame}`}>
    <div className={style.eyebrow}>Lantern Trail</div>
    <h1 className={style.heading}>Standings</h1>
    <ol className={style.list}>
      {standings.map((player, index) => <li key={index} className={style.row}><span>{player.name}</span><span className={style.meta}>{player.position} / {boardColors.length}</span></li>)}
    </ol>
    {!players.length && <p className={style.meta}>Waiting for players</p>}
  </section>

  return <LanternTrailBoard game={state.game} />
}

function RequestQR() {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let current = true
    QRCode.toDataURL(new URL('/party', window.location.href).href, { width: 216, margin: 2 })
      .then((url) => { if (current) setSrc(url) })
      .catch(() => {})
    return () => { current = false }
  }, [])

  return <div className={style.requestQr}>
    {src && <img className={style.qr} src={src} alt="Scan to open the Griffith Theatre song request page" />}
    <a href="/party" className={style.meta}>Guest requests</a>
  </div>
}

function Music({ state, screen, now }: Props) {
  const { music } = state
  const playback = music.snapshot ?? simulatedMusicSnapshot(music)
  const { track, source, playing, pausedAt, lyrics, upcoming } = playback
  const faded = !playing && now - pausedAt >= 30000
  const position = playback.position + (playing ? Math.max(0, now - playback.observedAt) / 1000 : 0)
  const lines = lyrics
  // Find the active line by playback position without assuming a browser supports newer Array methods.
  const line = lines?.reduce<string | null>((latest, lyric) => lyric.start <= position && (lyric.end === undefined || position < lyric.end) ? lyric.text : latest, null)

  return <section className={style.frame}>
    <div className={`${style.musicContent} ${faded ? style.faded : ''}`}>
      <div className={style.eyebrow}>Music · {source} · {playing ? 'Playing' : 'Paused'}</div>
      {screen === 'left' && <>
        {track?.artworkUrl ? <img className={style.albumArtwork} src={track.artworkUrl} alt="" />
          : <div className={`${style.album} ${track?.art ? style[`album-${track.art}`] : ''}`} aria-hidden="true" />}
        <h1 className={style.heading}>{track?.title ?? 'Waiting for music'}</h1>
        {track && <p className={style.meta}>{track.artist} · {track.album}</p>}
      </>}
      {screen === 'right' && <>
        <h1 className={style.heading}>{line ?? (lines?.length ? 'Waiting for the next lyric' : 'Lyrics unavailable')}</h1>
        {track && <p className={style.meta}>{track.title} · {track.artist}</p>}
        {source === 'simulated' && lines && <p className={style.meta}>Original demo lyrics</p>}
        {!lines && <p className={style.meta}>An authorized lyrics provider is required.</p>}
      </>}
      {screen === 'table' && <div className={style.queueGrid}>
        <div><h1 className={style.heading}>Up next</h1>
          <ol className={style.list}>
            {upcoming.slice(0, 2).map((queued) => <li key={queued.title} className={style.row}><span>{queued.title}</span><span className={style.meta}>{queued.artist}</span></li>)}
            {music.requests.slice(0, 2).map((request) => <li key={request.id} className={style.row}><span>{request.song}</span><span className={style.meta}>Guest request</span></li>)}
          </ol>
        </div>
        <RequestQR />
      </div>}
    </div>
  </section>
}

function AmbientMedia({ item, epoch, now, visible, onReady }: {
  item: MediaItem; epoch: number; now: number; visible: boolean; onReady: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const timeOffset = useRef(now - Date.now()).current
  useEffect(() => {
    const element = video.current
    if (!element) return
    const align = () => {
      if (Number.isFinite(element.duration) && element.duration > 0) {
        element.currentTime = Math.max(0, (Date.now() + timeOffset - epoch) / 1000) % element.duration
      }
    }
    element.addEventListener('loadedmetadata', align)
    if (element.readyState) align()
    return () => element.removeEventListener('loadedmetadata', align)
  }, [epoch, timeOffset])

  const isVideo = item.mime.startsWith('video/')
  return <div className={style.mediaLayer} data-visible={visible} aria-hidden={!visible}>
    {isVideo
      ? <video ref={video} autoPlay muted playsInline loop src={item.url} className={style.media}
          aria-label={item.name} onLoadedData={onReady} />
      : <>
          <img src={item.url} alt="" aria-hidden="true" className={style.mediaBackdrop} />
          <img src={item.url} alt={item.name} className={style.media} onLoad={event => {
            const photo = event.currentTarget
            // Decode before revealing the incoming layer to avoid a flash on large images.
            if (photo.decode) void photo.decode().then(onReady, () => {
              if (photo.naturalWidth) onReady()
            })
            else onReady()
          }} />
        </>}
  </div>
}

function AmbientSlides({ item, items, epoch, now }: {
  item: MediaItem; items: MediaItem[]; epoch: number; now: number
}) {
  const [active, setActive] = useState<MediaItem | null>(null)
  const [outgoing, setOutgoing] = useState<MediaItem | null>(null)
  const desired = useRef(item.id)

  useEffect(() => {
    desired.current = item.id
  }, [item.id])

  useEffect(() => {
    if (!outgoing) return
    const timer = window.setTimeout(() => setOutgoing(null), 1500)
    return () => window.clearTimeout(timer)
  }, [outgoing])

  const shown = items.some(({ id }) => id === active?.id) ? active : null
  const pending = shown?.id !== item.id
  const layers = [
    !pending && outgoing && items.some(({ id }) => id === outgoing.id) ? outgoing : null,
    shown,
    pending ? item : null,
  ].filter((layer): layer is MediaItem => layer !== null)

  return <div className={style.mediaStack}>
    {layers.map(layer => <AmbientMedia key={layer.id} item={layer}
      epoch={epoch} now={now} visible={layer.id === shown?.id || layer.id === outgoing?.id}
      onReady={() => {
        if (desired.current !== layer.id || layer.id !== item.id || shown?.id === layer.id) return
        setOutgoing(shown)
        setActive(layer)
      }} />)}
  </div>
}

function Ambient({ state, screen, now }: Props) {
  const { ambient } = state
  const slideshowStep = Math.floor(now / 15000)
  const items = ambient.items.filter(({ album }) => album === ambient.album)
  const item = items[(slideshowStep + (screen === 'right' ? 1 : 0)) % items.length]
  const date = new Date(now)
  return <section className={`${style.frame} ${screen === 'table' ? style.center : ''}`}>
    {screen === 'table' ? <>
      <div className={style.eyebrow}>Griffith Theatre</div>
      <time className={style.clock} suppressHydrationWarning>{date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
      <time className={style.meta} suppressHydrationWarning>{date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</time>
    </> : item ? <>
      <AmbientSlides key={ambient.album} item={item} items={items} epoch={slideshowStep * 15000} now={now} />
      <div data-focus-secondary className={`${style.mediaCaption} ${style.eyebrow}`}>{ambient.album}</div>
    </> : <>
      <div className={style.eyebrow}>Ambient · {ambient.album}</div>
      <h1 className={style.heading}>Your family gallery</h1>
      <p className={style.meta}>Upload photos or videos from the remote.</p>
    </>}
  </section>
}

function Events({ state, screen, now }: Props) {
  const { targetAt, test } = state.events
  const difference = targetAt === null ? null : targetAt - now
  const seconds = difference === null ? null : Math.max(0, Math.ceil(difference / 1000))
  const celebrating = difference !== null && difference <= 0
  const fireworks = celebrating && difference >= -30000
  const dropProgress = difference === null ? 0 : Math.max(0, Math.min(1, 1 - difference / 60_000))
  const countdown = seconds === null ? null : [
    Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60,
  ].map((part) => String(part).padStart(2, '0')).join(':')
  const label = test ? 'Test countdown' : 'New Year’s Eve'
  return <section className={`${style.frame} ${style.center}`}>
    <div className={style.eyebrow}>{label}</div>
    {screen === 'right' && <div className={style.ballTower} aria-label="Ball drop progress">
      <div className={style.ball} style={{ top: `${20 + 60 * dropProgress}%` }} />
    </div>}
    {fireworks && <div className={style.fireworks} aria-hidden="true">
      {Array.from({ length: 12 }, (_, index) => <i key={index} className={style.burst}
        style={{ left: `${12 + index * 17 % 80}%`, top: `${10 + index * 31 % 80}%`, animationDelay: `${-index / 8}s`, color: ['#ffd9ac', '#bc9afb', '#ffe0f0'][index % 3] }} />)}
    </div>}
    {celebrating ? <h1 className={style.heading}>{test ? 'Test complete' : 'Happy New Year!'}</h1>
      : screen === 'table' ? <><h1 className={style.heading}>Midnight at Griffith</h1><p className={style.meta}>{targetAt ? 'Celebration begins at zero' : 'Start a countdown from the remote'}</p></>
      : countdown ? <div className={style.countdown}>{countdown}</div>
      : <h1 className={style.heading}>Awaiting countdown</h1>}
  </section>
}

export function EntertainmentDisplay(props: Props) {
  switch (props.state.mode) {
    case 'cinema': return <Cinema {...props} />
    case 'game': return <Game {...props} />
    case 'music': return <Music {...props} />
    case 'ambient': return <Ambient {...props} />
    case 'events': return <Events {...props} />
    default: return null
  }
}
