'use client'

import { useEffect, useState, type FormEvent } from 'react'
import styles from './remote.module.css'

type Source = 'settings' | 'environment' | 'none'
export function CredentialSettings({ endpoint, label, name }: { endpoint: string; label: string; name: string }) {
  const [source, setSource] = useState<Source>()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const abort = new AbortController()
    fetch(endpoint, { signal: abort.signal })
      .then(async response => {
        if (!response.ok) throw new Error()
        setSource((await response.json()).source)
      })
      .catch(() => {
        if (!abort.signal.aborted) setMessage(`Could not check the ${name} status.`)
      })
    return () => abort.abort()
  }, [endpoint, name])

  async function update(method: 'PUT' | 'DELETE') {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(endpoint, method === 'PUT' ? {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
      } : { method })
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.error ?? `Could not update the ${name}.`)
        return
      }
      setSource(result.source)
      setKey('')
      setMessage(method === 'PUT' ? `${name} saved.` : `Saved ${name} removed.`)
    } catch {
      setMessage(`Could not update the ${name}.`)
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (key.trim() && !busy) void update('PUT')
  }

  return <div className={styles.form}>
    <p className={styles.muted}>{source === 'settings' ? `Using a ${name === 'API key' ? 'key' : 'token'} saved on this theatre.`
      : source === 'environment' ? `Using the host’s environment ${name === 'API key' ? 'key' : 'token'}.`
        : source === 'none' ? `No ${name === 'API key' ? 'key' : 'token'} configured.` : 'Checking credential status…'}</p>
    <form className={styles.form} onSubmit={submit}>
      <label>{label}
        <input type="password" autoComplete="off" autoCapitalize="none" spellCheck={false}
          maxLength={512} required value={key} onChange={event => setKey(event.target.value)} />
      </label>
      <div className={styles.actions}>
        <button type="submit" className={styles.action} disabled={busy || !key.trim()}>Save {name}</button>
        {source === 'settings' && <button type="button" className={`${styles.action} ${styles.secondary}`}
          disabled={busy} onClick={() => void update('DELETE')}>Remove saved {name === 'API key' ? 'key' : 'token'}</button>}
      </div>
    </form>
    {message && <p className={styles.muted} role="status">{message}</p>}
  </div>
}
