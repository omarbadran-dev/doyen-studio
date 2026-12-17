// Keyboard shortcuts: each main action with its keys. Press a key chip, then
// the new keys; Esc cancels and Backspace turns the shortcut off.
import { useState, type KeyboardEvent } from 'react'
import { ACTIONS, DEFAULT_KEYS, TAKEN, clash, comboOf, isMac, keysFor, show, type Action } from '../keys'
import { useSettings } from '../settings'

export default function KeySettings() {
  const { t, settings, change } = useSettings()
  const mac = isMac()
  const keys = keysFor(settings.keys)
  const [listening, setListening] = useState<Action | null>(null)
  const [warning, setWarning] = useState('')
  const [beat, setBeat] = useState<Action | null>(null)
  const changed = ACTIONS.some((a) => keys[a] !== DEFAULT_KEYS[a])

  const name = (action: Action) =>
    action === 'newSession' ? t.rail.newSession : action === 'settings' ? t.settings.title : action === 'panel' ? t.settings.keyPanel : t.nav[action]

  const save = (action: Action, combo: string) => {
    const own = { ...(settings.keys ?? {}) } as Record<string, string>
    if (combo === DEFAULT_KEYS[action]) delete own[action]
    else own[action] = combo
    change({ keys: own })
    setListening(null)
    setWarning('')
    setBeat(action)
  }

  const pressed = (action: Action, event: KeyboardEvent) => {
    if (event.key === 'Tab') return
    event.preventDefault()
    event.stopPropagation()
    if (event.key === 'Escape') {
      setListening(null)
      setWarning('')
      return
    }
    if (event.key === 'Backspace' || event.key === 'Delete') return save(action, 'off')
    const combo = comboOf(event.nativeEvent, mac)
    if (!combo) return // still waiting for a key that goes with Ctrl, Cmd or Alt
    if (TAKEN.includes(combo)) return setWarning(t.settings.keyTaken(show(combo, mac)))
    const other = clash(keys, action, combo)
    if (other) return setWarning(t.settings.keyClash(show(combo, mac), name(other)))
    save(action, combo)
  }

  return (
    <section className="setting key-settings">
      <div>
        <h2>{t.settings.keys}</h2>
        <p className="muted small">{t.settings.keysHint(mac ? '⌘' : 'Ctrl')}</p>
      </div>
      <div className="key-fields">
        <ul className="key-list">
          {ACTIONS.map((action) => (
            <li key={action}>
              <span>{name(action)}</span>
              <button
                type="button"
                className={`key-chip${listening === action ? ' key-listening' : ''}${beat === action ? ' beat' : ''}`}
                aria-label={`${name(action)}: ${keys[action] === 'off' ? t.settings.keyOff : show(keys[action], mac)}. ${t.settings.keyChange}`}
                onClick={() => {
                  setListening(listening === action ? null : action)
                  setWarning('')
                }}
                onBlur={() => listening === action && setListening(null)}
                onKeyDown={(event) => listening === action && pressed(action, event)}
                onAnimationEnd={() => setBeat(null)}
              >
                {listening === action ? (
                  t.settings.keyPress
                ) : keys[action] === 'off' ? (
                  <span className="muted">{t.settings.keyOff}</span>
                ) : (
                  <kbd dir="ltr">{show(keys[action], mac)}</kbd>
                )}
              </button>
            </li>
          ))}
        </ul>
        {warning && (
          <p className="small warn-text" role="alert">
            {warning}
          </p>
        )}
        {changed && (
          <button type="button" className="ghost" onClick={() => (change({ keys: {} }), setWarning(''))}>
            {t.settings.keysReset}
          </button>
        )}
      </div>
    </section>
  )
}
