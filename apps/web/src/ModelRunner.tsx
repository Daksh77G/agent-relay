import { useState } from 'react'

type ModelResult = {
  model?: string
  output?: string
  usage?: unknown
  error?: string
  providerStatus?: number
  action?: string
}

export default function ModelRunner() {
  const [prompt, setPrompt] = useState('')
  const [includeContext, setIncludeContext] = useState(true)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ModelResult | null>(null)
  const [message, setMessage] = useState('')

  async function send() {
    if (busy || !prompt.trim()) return

    setBusy(true)
    setResult(null)
    setMessage('')

    try {
      let handoff: unknown

      if (includeContext) {
        const raw = localStorage.getItem('agentrelay.prototype.v1')
        const saved = raw ? JSON.parse(raw) : null
        handoff = saved?.task ?? undefined

        if (!handoff) {
          setMessage('No saved task found. Sending only your instructions.')
        }
      }

      const response = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(135000),
        body: JSON.stringify({
          prompt: prompt.trim(),
          ...(handoff ? { handoff } : {}),
        }),
      })

      const text = await response.text()
      let data: ModelResult

      try {
        data = JSON.parse(text) as ModelResult
      } catch {
        throw new Error(
          'The controller did not return JSON. Check that both servers are running and the Vite proxy is configured.',
        )
      }

      if (!response.ok) {
        throw new Error(
          [
            data.error ?? `Request failed: HTTP ${response.status}.`,
            data.providerStatus ? `Provider status: ${data.providerStatus}.` : '',
            data.action ?? '',
          ].filter(Boolean).join(' '),
        )
      }

      if (typeof data.output !== 'string') {
        throw new Error('The controller returned no model text.')
      }

      setResult(data)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Request failed.')
    } finally {
      setBusy(false)
    }
  }

  async function copyResponse() {
    try {
      await navigator.clipboard.writeText(result?.output ?? '')
      setMessage('Response copied.')
    } catch {
      setMessage('Clipboard unavailable. Select the response and copy it manually.')
    }
  }

  return (
    <section className="panel model-runner">
      <div className="section-heading">
        <h2>Model runner</h2>
        <span className="badge">Live API</span>
      </div>

      <p className="muted">
        Send instructions to the model configured on your controller.
        No file editing or terminal execution is enabled.
      </p>

      <form onSubmit={(event) => { event.preventDefault(); void send() }}>
        <label htmlFor="runner-prompt">Instructions</label>
        <textarea
          id="runner-prompt"
          rows={4}
          maxLength={20000}
          placeholder="Review my current task and suggest the next three steps."
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          disabled={busy}
          required
        />

        <label className="runner-checkbox">
          <input
            type="checkbox"
            checked={includeContext}
            onChange={(event) => setIncludeContext(event.target.checked)}
            disabled={busy}
          />
          Include last saved task context
        </label>

        <div className="button-row">
          <button
            className="primary"
            type="submit"
            disabled={busy || !prompt.trim()}
          >
            {busy ? 'Waiting for response…' : 'Send to model'}
          </button>

          {result?.output && (
            <button
              className="secondary"
              type="button"
              onClick={() => void copyResponse()}
            >
              Copy response
            </button>
          )}
        </div>
      </form>

      <p className="muted">
        One API request per submission. No automatic retries.
        Only your prompt and optional saved task are sent—not previous responses.
        Do not include secrets.
      </p>

      {message && <p className="notice" role="status">{message}</p>}

      {result?.output && (
        <div aria-live="polite">
          <h3>Response · {result.model}</h3>
          <div className="runner-output">{result.output}</div>
          <details className="runner-details">
            <summary>Token usage</summary>
            <pre>{JSON.stringify(result.usage ?? null, null, 2)}</pre>
          </details>
        </div>
      )}
    </section>
  )
}
