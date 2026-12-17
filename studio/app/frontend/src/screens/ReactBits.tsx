// React Bits, shown from its own site (reactbits.dev). Its licence lets a site use the
// components but not pass them on, so Studio keeps none of them: the page is shown live,
// and the install line for a chosen component comes from their registry, run by the person.
import { Clipboard } from '@wailsio/runtime'
import { useState } from 'react'
import { useSettings } from '../settings'
import { Segmented } from '../ui/Segmented'

const SITE = 'https://reactbits.dev/'

type Language = 'TS' | 'JS'
type Style = 'TW' | 'CSS'

/** The component's name as their registry spells it: letters and digits only. */
const clean = (text: string) => text.replace(/[^A-Za-z0-9]/g, '')

export default function ReactBits() {
  const { t } = useSettings()
  const [name, setName] = useState('')
  const [language, setLanguage] = useState<Language>('TS')
  const [style, setStyle] = useState<Style>('TW')
  const [copied, setCopied] = useState(false)

  const component = clean(name)
  const line = component ? `npx shadcn@latest add @react-bits/${component}-${language}-${style}` : ''

  const copy = () => {
    if (!line) return
    void Clipboard.SetText(line).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    })
  }

  return (
    <>
      <div className="preview-bar reactbits-bar">
        <input
          value={name}
          dir="ltr"
          placeholder="BlurText"
          aria-label={t.reactbits.name}
          onChange={(event) => setName(event.target.value)}
        />
        <Segmented
          label={t.reactbits.language}
          value={language}
          options={[
            { value: 'TS', label: 'TypeScript' },
            { value: 'JS', label: 'JavaScript' },
          ]}
          onChange={setLanguage}
        />
        <Segmented
          label={t.reactbits.style}
          value={style}
          options={[
            { value: 'TW', label: 'Tailwind' },
            { value: 'CSS', label: 'CSS' },
          ]}
          onChange={setStyle}
        />
        <button type="button" className="ghost" disabled={!line} onClick={copy}>
          {copied ? t.reactbits.copied : t.reactbits.copy}
        </button>
      </div>
      <p className="muted reactbits-note">{line ? <bdi dir="ltr">{line}</bdi> : t.reactbits.hint}</p>
      <iframe className="page" src={SITE} title="React Bits" sandbox="allow-scripts allow-same-origin allow-forms" />
      <p className="muted reactbits-note">{t.reactbits.licence}</p>
    </>
  )
}
