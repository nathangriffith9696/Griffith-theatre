"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { screens, type Mode, type Screen, type TheatreState } from "../lib/theatre"
import { EntertainmentDisplay } from "./entertainment-display"
import { NewsDisplay } from "./news-display"
import { SportsDisplay } from "./sports-display"
import { useTheatre } from "./theatre-provider"
import "./display.css"

const displayNames: Record<Screen, string> = {
  left: "Left portrait",
  right: "Right portrait",
  table: "Coffee table",
}

const modeNames: Record<Mode, string> = {
  sports: "Game Day",
  cinema: "Cinema",
  game: "Game Night",
  music: "Music",
  ambient: "Ambient",
  events: "Special Events",
  news: "News",
  off: "Off",
}

const refreshRates: Partial<Record<Mode, number>> = {
  sports: 250,
  cinema: 250,
  music: 250,
  events: 100,
  ambient: 1000,
  news: 1000,
}

function useDisplayClock(mode: Mode, hasSnapshot: boolean, now: () => number) {
  const [, setFrame] = useState(0)
  const interval = refreshRates[mode]

  useEffect(() => {
    if (!hasSnapshot || !interval) return
    const tick = window.setInterval(() => setFrame((frame) => frame + 1), interval)
    return () => window.clearInterval(tick)
  }, [interval, hasSnapshot])

  return hasSnapshot ? now() : 0
}

type DisplaySurfaceProps = {
  screen: Screen
  state: TheatreState
  connected: boolean
  hasSnapshot: boolean
  now: number
  physical?: boolean
}

function DisplaySurface({ screen, state, connected, hasSnapshot, now, physical }: DisplaySurfaceProps) {
  const { mode, settings } = state
  const off = hasSnapshot && mode === "off"
  const presentation = settings.presentation

  return (
    <section
      aria-label={displayNames[screen]}
      className={physical ? "theatre-output theatre-output--physical" : "theatre-output"}
      data-screen={screen}
      data-mode={mode}
      data-presented={hasSnapshot}
      data-connected={connected}
      data-off={off}
      data-presentation={presentation}
      data-rotation={settings.rotation[screen]}
    >
      {!off && (
        <div className="theatre-output__stage" data-presentation={presentation}>
          {!hasSnapshot ? (
            <div className="theatre-output__empty" role="status">
              <h1>Griffith Theatre</h1>
              <p>Connecting to the theatre server…</p>
            </div>
          ) : (
            <>
              {mode === "sports" && <SportsDisplay state={state} screen={screen} now={now} />}
              {mode === "news" && <NewsDisplay state={state} screen={screen} now={now} />}
              {mode !== "sports" && mode !== "news" && (
                <EntertainmentDisplay state={state} screen={screen} now={now} />
              )}
              {mode !== "sports" && mode !== "cinema" && <span className="theatre-output__brand" aria-hidden="true">Griffith Theatre</span>}
              {physical && !connected && <span className="theatre-output__notice" role="status">Reconnecting…</span>}
            </>
          )}
        </div>
      )}
    </section>
  )
}

export function PhysicalDisplay({ display }: { display: Screen }) {
  const { state, ready, connected, hasSnapshot, now } = useTheatre()
  const time = useDisplayClock(state.mode, hasSnapshot, now)

  return <DisplaySurface screen={display} state={state} hasSnapshot={hasSnapshot} connected={connected && ready} now={time} physical />
}

export function DisplayPreview() {
  const { state, ready, connected, hasSnapshot, now } = useTheatre()
  const time = useDisplayClock(state.mode, hasSnapshot, now)
  const status = !hasSnapshot ? "Connecting" : connected && ready ? "Connected" : "Reconnecting"

  return (
    <main className="theatre-preview">
      <header className="theatre-preview__header">
        <div>
          <p className="theatre-preview__brand">Griffith Theatre</p>
          <h1 className="theatre-preview__title">Display preview</h1>
        </div>
        <nav className="theatre-preview__nav" aria-label="Theatre controls">
          <Link href="/remote">Remote</Link>
          <Link href="/settings">Settings</Link>
        </nav>
      </header>
      <p className="theatre-preview__status" role="status">
        {status}{hasSnapshot && ` · ${modeNames[state.mode]}`}
      </p>
      <div className="theatre-preview__grid">
        {screens.map((screen) => (
          <figure key={screen} className="theatre-preview__unit">
            <div className={screen === "table" ? "theatre-preview__frame theatre-preview__frame--table" : "theatre-preview__frame"}>
              <DisplaySurface screen={screen} state={state} hasSnapshot={hasSnapshot} connected={connected && ready} now={time} />
            </div>
            <figcaption className="theatre-preview__caption">
              <span>{displayNames[screen]}</span>
              <Link href={`/${screen}`}>Open display<span className="sr-only"> for {displayNames[screen]}</span></Link>
            </figcaption>
          </figure>
        ))}
      </div>
    </main>
  )
}

export function CeilingDisplay() {
  return (
    <main className="theatre-output theatre-output--physical">
      <div className="theatre-output__empty">
        <h1>Ceiling projection</h1>
        <p>Reserved for a future projector.</p>
      </div>
    </main>
  )
}
