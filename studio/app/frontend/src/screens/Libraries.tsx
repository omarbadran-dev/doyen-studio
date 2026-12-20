// More component libraries, each shown from its own site, like React Bits. Studio keeps none of
// their code: the page is live, and the install line (where a library has one) is run by the person.
import { Browser, Clipboard } from '@wailsio/runtime'
import { useState } from 'react'
import { installLine, LIBRARIES } from '../libraries'
import { useSettings } from '../settings'

export default function Libraries() {
  const { t, lang } = useSettings()
  const [id, setId] = useState(LIBRARIES[0].id)
  const [choice, setChoice] = useState('')
  const [copied, setCopied] = useState(false)

  const library = LIBRARIES.find((l) => l.id === id) ?? LIBRARIES[0]
  const install = library.install
  const line = installLine(library, choice)
  const words = lang === 'ar' ? 'ar' : 'en'

  const pick = (next: string) => {
    setId(next)
    setChoice('')
    setCopied(false)
  }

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
        <select value={library.id} aria-label={t.libraries.pick} onChange={(event) => pick(event.target.value)}>
          {LIBRARIES.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        {install.kind === 'name' && (
          <input
            value={choice}
            dir="ltr"
            placeholder={install.example}
            aria-label={t.libraries.name}
            onChange={(event) => setChoice(event.target.value)}
          />
        )}
        {install.kind === 'package' && (
          <select value={choice} aria-label={t.libraries.package} onChange={(event) => setChoice(event.target.value)}>
            <option value="">{t.libraries.package}</option>
            {install.packages.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        )}
        {install.kind !== 'none' && (
          <button type="button" className="ghost" disabled={!line} onClick={copy}>
            {copied ? t.libraries.copied : t.libraries.copy}
          </button>
        )}
        <button type="button" className="ghost" onClick={() => Browser.OpenURL(library.site)}>
          {t.libraries.open}
        </button>
      </div>
      <p className="muted reactbits-note">
        {library.use[words]}{' '}
        {line ? (
          <bdi dir="ltr">{line}</bdi>
        ) : install.kind === 'name' ? (
          t.libraries.hintName(install.example)
        ) : install.kind === 'package' ? (
          t.libraries.hintPackage
        ) : library.paidOnly ? (
          t.libraries.paid
        ) : (
          t.libraries.copyFromSite
        )}
      </p>
      <iframe
        key={library.id}
        className="page"
        src={library.site}
        title={library.name}
        sandbox="allow-scripts allow-same-origin allow-forms"
      />
      <p className="muted reactbits-note">
        {library.licence[words]} {t.libraries.blank}
      </p>
    </>
  )
}
