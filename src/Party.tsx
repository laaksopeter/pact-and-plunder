import { useState, useEffect } from 'react'
import {
  s,
  loadGame,
  offerDirect,
  acceptDirect,
  answerDirect,
  releaseSeat,
  reserved,
  retrySignal,
} from './session'
import { savedThrough } from './autosave'
import { historyList, type Checkpoint } from './checkpoints'
export function Campaigns() {
  const [list, set] = useState<Checkpoint[]>([])
  const [error, fail] = useState(false)
  useEffect(() => {
    savedThrough()
      .catch(() => {})
      .then(historyList)
      .then(set)
      .catch(() => fail(true))
  }, [])
  return (
    <>
      <p>
        Each campaign has a separate local checkpoint. Have one player host the newest copy and share the new
        room link.
      </p>
      {error && <p>Local saves are unavailable. Import an exported file instead.</p>}
      {list.map((t) => (
        <button key={t.id} className="slot" onClick={() => loadGame(t.id)}>
          <span>
            {t.names[t.seat]} · {t.seed}
            <br />
            <small>{t.names.join(' · ')}</small>
            <br />
            {t.at > 0 && <small>{new Date(t.at).toLocaleString()}</small>}
          </span>
          <small>
            Day {Math.floor(t.time / 180) + 1} · {t.names.length} seats
          </small>
        </button>
      ))}
      {!list.length && !error && (
        <button className="wide" onClick={() => loadGame()}>
          Open last save
        </button>
      )}
    </>
  )
}
export function Party() {
  const [confirm, set] = useState(-1)
  if (s.w.v.length <= 1 && s.seat >= 0) return null
  return (
    <div className="party">
      <p>
        {s.seat < 0 && !s.guest
          ? 'Reassign your village below, then select it to host.'
          : 'Returning rulers reclaim their village automatically on this browser.'}
      </p>
      {s.w.v.map(
        (v, i) =>
          reserved(i) && (
            <div key={i} className="row between">
              <small>{v.name} · Reserved</small>
              {!s.guest && (
                <button
                  onClick={() => {
                    if (confirm === i) {
                      releaseSeat(i)
                      set(-1)
                    } else set(i)
                  }}
                >
                  {confirm === i ? 'Confirm release' : 'Release seat'}
                </button>
              )}
            </div>
          ),
      )}
      {confirm >= 0 && <small>Release only to let a different device or player claim this village.</small>}
      {!s.guest && s.online.includes('offline') && Object.keys(s.claims).length <= 1 && (
        <button className="wide" onClick={retrySignal}>
          Retry room service
        </button>
      )}
    </div>
  )
}
export function Direct({ host }: { host: boolean }) {
  const [input, type] = useState(''),
    [out, show] = useState(''),
    [busy, set] = useState(false),
    [msg, note] = useState('')
  async function handle() {
    set(true)
    note('Gathering connection details…')
    try {
      if (host && out) {
        await acceptDirect(input)
        show('')
        note('Reply accepted. Wait for your friend to connect.')
      } else {
        show(await (host ? offerDirect() : answerDirect(input)))
        note(
          host
            ? 'Send the invite privately to one friend. Paste their reply below.'
            : 'Send your reply privately to the host. Stay on this screen.',
        )
      }
      type('')
    } catch {
      note('Could not connect. Check the full text or make a fresh invite.')
    } finally {
      set(false)
    }
  }
  return (
    <details className="direct">
      <summary>Direct invite · no room service</summary>
      <p>
        Use if room codes fail. Share connection details only with a trusted friend. Restrictive networks may
        still require TURN.
      </p>
      {out && (
        <>
          <textarea
            aria-label={host ? 'Your invite' : 'Your reply'}
            value={out}
            readOnly
            onFocus={(e) => e.target.select()}
          />
          <button
            className="wide"
            onClick={() =>
              navigator.clipboard
                .writeText(out)
                .then(() => note('Copied. Share privately.'))
                .catch(() => note('Select and copy the full text above.'))
            }
          >
            Copy {host ? 'invite' : 'reply'}
          </button>
        </>
      )}
      {(host ? out : !out) && (
        <textarea
          aria-label={host ? 'Friend reply' : 'Host invite'}
          value={input}
          onChange={(e) => type(e.target.value)}
          placeholder={host ? 'Paste your friend’s reply' : 'Paste the host’s invite'}
        />
      )}
      {(host || !out) && (
        <button className="wide" disabled={busy || ((!host || !!out) && !input.trim())} onClick={handle}>
          {host ? (out ? 'Accept reply' : 'Make direct invite') : 'Create reply'}
        </button>
      )}
      {out && (
        <button
          className="wide"
          onClick={() => {
            show('')
            type('')
            note('')
          }}
        >
          Start over
        </button>
      )}
      {msg && <p>{msg}</p>}
    </details>
  )
}
