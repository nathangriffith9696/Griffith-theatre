'use client'

import { useEffect, useState, type FormEvent } from 'react'
import styles from './remote.module.css'

type Source = 'settings' | 'environment' | 'none'
export function CredentialSettings({ endpoint, label, name, testOnSave = false }: {
  endpoint: string; label: string; name: string; testOnSave?: boolean
}) {
  const [source, setSource] = useState<Source>()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [replacing, setReplacing] = useState(false)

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
      setReplacing(false)
      if (!testOnSave || method === 'DELETE') {
        setMessage(method === 'PUT' ? `${name} saved.` : `Saved ${name} removed.`)
      }
    } catch {
      setMessage(`Could not update the ${name}.`)
    } finally {
      if (testOnSave) setKey('')
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (key.trim() && !busy) void update('PUT')
  }

  const showInput = !testOnSave || source === 'none' || replacing
  const remove = <button type="button" className={`${styles.action} ${styles.secondary}`}
    disabled={busy} onClick={() => void update('DELETE')}>Remove saved {name === 'API key' ? 'key' : 'token'}</button>
  return <div className={styles.form}>
    <p className={styles.muted} role={testOnSave ? 'status' : undefined}>{source === 'settings' && testOnSave ? 'Connected'
      : source === 'settings' ? `Using a ${name === 'API key' ? 'key' : 'token'} saved on this theatre.`
      : source === 'environment' ? `Using the host’s environment ${name === 'API key' ? 'key' : 'token'}.`
        : source === 'none' ? `No ${name === 'API key' ? 'key' : 'token'} configured.` : 'Checking credential status…'}</p>
    {showInput && <form className={styles.form} onSubmit={submit}>
      <label>{label}
        <input type="password" autoComplete="off" autoCapitalize="none" spellCheck={false}
          maxLength={512} required disabled={testOnSave && busy} value={key} onChange={event => setKey(event.target.value)} />
      </label>
      <div className={styles.actions}>
        <button type="submit" className={styles.action} disabled={busy || !key.trim()}>{testOnSave ? 'Save and test' : `Save ${name}`}</button>
        {!testOnSave && source === 'settings' && remove}
        {testOnSave && replacing && <button type="button" className={`${styles.action} ${styles.secondary}`}
          disabled={busy} onClick={() => { setReplacing(false); setKey(''); setMessage('') }}>Cancel</button>}
      </div>
    </form>}
    {testOnSave && (source === 'settings' || source === 'environment') && !replacing &&
      <div className={styles.actions}>
        <button type="button" className={styles.action} onClick={() => { setReplacing(true); setMessage('') }}>Replace key</button>
        {source === 'settings' && remove}
      </div>}
    {message && <p className={styles.muted} role="status">{message}</p>}
  </div>
}
