'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import { initialState, type Ack, type Command, type Packet, type TheatreState } from '@/lib/theatre'

type TheatreConnection = {
  state: TheatreState
  connected: boolean
  ready: boolean
  hasSnapshot: boolean
  send: (command: Command) => Promise<Ack>
  now: () => number
}

const TheatreContext = createContext<TheatreConnection | null>(null)

export function TheatreProvider({ children }: { children: React.ReactNode }) {
  const socketRef = useRef<Socket | null>(null)
  const clockOffset = useRef(0)
  const clockMeasured = useRef(false)
  const [state, setState] = useState(() => initialState(0))
  const [connected, setConnected] = useState(false)
  const [ready, setReady] = useState(false)
  const [hasSnapshot, setHasSnapshot] = useState(false)

  useEffect(() => {
    const socket = io({ autoConnect: false, reconnectionDelayMax: 5000 })
    socketRef.current = socket

    function syncClock() {
      if (!socket.connected) return
      const start = Date.now()
      socket.timeout(2500).emit('clock', (error: Error | null, serverNow: number) => {
        if (!error && Number.isFinite(serverNow)) {
          clockOffset.current = serverNow - (start + Date.now()) / 2
          clockMeasured.current = true
        }
      })
    }

    socket.on('connect', () => {
      setConnected(true)
      syncClock()
    })
    socket.on('disconnect', () => {
      setConnected(false)
      setReady(false)
      clockMeasured.current = false
    })
    socket.on('state', ({ state: nextState, serverNow }: Packet) => {
      if (!clockMeasured.current && Number.isFinite(serverNow)) {
        clockOffset.current = serverNow - Date.now()
      }
      setState(nextState)
      setReady(true)
      setHasSnapshot(true)
    })
    socket.connect()
    const timer = window.setInterval(syncClock, 30_000)
    document.addEventListener('visibilitychange', syncClock)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', syncClock)
      socket.removeAllListeners()
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  const send = useCallback(async (command: Command): Promise<Ack> => {
    const socket = socketRef.current
    if (!socket?.connected) return { ok: false, error: 'The theatre is reconnecting.' }
    return new Promise((resolve) => {
      socket.timeout(5000).emit('command', command, (error: Error | null, result?: Ack) => {
        resolve(error || !result ? { ok: false, error: 'The theatre did not confirm the action. Check the display before retrying.' } : result)
      })
    })
  }, [])

  const now = useCallback(() => Date.now() + clockOffset.current, [])
  const value = useMemo(() => ({ state, connected, ready, hasSnapshot, send, now }), [state, connected, ready, hasSnapshot, send, now])

  return <TheatreContext.Provider value={value}>{children}</TheatreContext.Provider>
}

export function useTheatre() {
  const connection = useContext(TheatreContext)
  if (!connection) throw new Error('TheatreProvider is required.')
  return connection
}
