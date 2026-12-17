// The user's settings: loaded from Go, applied to the page, shared with every screen.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { SettingsService } from '../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Settings } from '../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/settings'
import { SIZES, monoStack, stackFor } from './fonts'
import { strings, type Lang, type Strings } from './i18n'
import { accentFor, onAccent } from './colours'
import { setTerminalType } from './terminals'
import { wipe } from './ui/Wipe'

const DEFAULTS: Settings = {
  language: 'ar',
  theme: 'light',
  motion: 'full',
  palestine: true,
  encouragement: 'sometimes',
  ponytail: false,
  assistant: true,
  type: { font: 'plex', size: 'normal', mono: 'cascadia', monoSize: 14 },
  look: { name: '', body: '#8a5a2b', belly: '#ecd9b0', scarf: '#2e7a4f', accent: '#f2b134', accessory: 'none', pixels: [] },
  columns: { sidebar: 0, panel: 0 },
  colours: { palette: 'cairo', accent: '' },
}

// The last settings, kept by the page so it opens in the right language and
// colours before Go answers.
const KEY = 'doyen-settings'

function remembered(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return DEFAULTS
  }
}

const darkSystem = window.matchMedia('(prefers-color-scheme: dark)')
const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

function apply(settings: Settings) {
  const page = document.documentElement
  page.lang = settings.language
  page.dir = settings.language === 'en' ? 'ltr' : 'rtl'
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && darkSystem.matches)
  page.dataset.theme = dark ? 'dark' : 'light'
  page.dataset.motion = settings.motion === 'calm' || lessMotion.matches ? 'calm' : 'full'
  // A palette sets only the accent; everything softer is mixed from it, so a
  // chosen colour always sits well on the page. Studio's own palette uses the
  // style sheet as it is.
  const accent = accentFor(settings.colours, dark)
  if (accent) {
    page.style.setProperty('--accent', accent)
    page.style.setProperty('--accent-soft', `color-mix(in srgb, ${accent} ${dark ? 22 : 16}%, var(--paper))`)
    page.style.setProperty('--on-accent', onAccent(accent))
  } else {
    for (const name of ['--accent', '--accent-soft', '--on-accent']) page.style.removeProperty(name)
  }
  // Fonts and sizes show at once, so changing them is its own preview.
  const type = settings.type ?? DEFAULTS.type
  page.style.setProperty('--sans', stackFor(type.font, settings.language))
  page.style.setProperty('--mono', monoStack(type.mono))
  page.style.zoom = String(SIZES[type.size] ?? 1)
  setTerminalType(monoStack(type.mono), type.monoSize)
}

interface Value {
  settings: Settings
  lang: Lang
  t: Strings
  /** True when motion should be quiet: the user's choice or the system's. */
  calm: boolean
  dark: boolean
  change: (patch: Partial<Settings>) => void
}

const Context = createContext<Value | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(remembered)
  const [, systemChanged] = useState(0)
  apply(settings)

  useEffect(() => {
    SettingsService.Get().then(setSettings).catch(console.error)
    const redraw = () => systemChanged((n) => n + 1)
    darkSystem.addEventListener('change', redraw)
    lessMotion.addEventListener('change', redraw)
    return () => {
      darkSystem.removeEventListener('change', redraw)
      lessMotion.removeEventListener('change', redraw)
    }
  }, [])

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(settings)), [settings])

  function change(patch: Partial<Settings>) {
    const next = { ...settings, ...patch }
    const apply = () => {
      setSettings(next)
      SettingsService.Save(next).then(setSettings).catch(console.error)
    }
    // Another language arrives under the red cover, like a new stage, so the words do not jump.
    if (patch.language && patch.language !== settings.language) wipe(apply)
    else apply()
  }

  const lang: Lang = settings.language === 'en' ? 'en' : 'ar'
  const value: Value = {
    settings,
    lang,
    t: strings[lang],
    calm: document.documentElement.dataset.motion === 'calm',
    dark: document.documentElement.dataset.theme === 'dark',
    change,
  }
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useSettings(): Value {
  const value = useContext(Context)
  if (!value) throw new Error('useSettings needs SettingsProvider')
  return value
}
