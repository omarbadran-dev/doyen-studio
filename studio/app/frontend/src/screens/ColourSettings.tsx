// The palette: a few ready-made accents and the person's own, with a live
// preview. Picking one changes the whole app at once; nothing else is kept.
import { useState } from 'react'
import { PALETTES, lowContrast } from '../colours'
import { useSettings } from '../settings'

export default function ColourSettings() {
  const { t, settings, change, dark } = useSettings()
  const colours = settings.colours ?? { palette: 'cairo', accent: '' }
  // The swatch that just took the pick beats once, like a heart.
  const [beat, setBeat] = useState('')
  const pick = (palette: string, accent = colours.accent) => {
    change({ colours: { palette, accent } })
    setBeat(palette)
  }
  const custom = colours.accent || '#7a4bd1'
  const warn = colours.palette === 'custom' && colours.accent && lowContrast(colours.accent, dark)

  return (
    <section className="setting colour-settings">
      <div>
        <h2>{t.settings.palette}</h2>
        <p className="muted small">{t.settings.paletteHint}</p>
      </div>
      <div className="colour-fields">
        <div className="swatches" role="radiogroup" aria-label={t.settings.palette}>
          {PALETTES.map((p) => (
            <button
              key={p.key}
              type="button"
              role="radio"
              aria-checked={colours.palette === p.key}
              aria-label={t.settings.palettes[p.key as keyof typeof t.settings.palettes]}
              title={t.settings.palettes[p.key as keyof typeof t.settings.palettes]}
              className={`swatch${colours.palette === p.key ? ' on' : ''}${beat === p.key ? ' beat' : ''}`}
              style={{ background: dark ? p.dark : p.light }}
              onClick={() => pick(p.key)}
              onAnimationEnd={() => setBeat('')}
            />
          ))}
          <label
            className={`swatch own${colours.palette === 'custom' ? ' on' : ''}${beat === 'custom' ? ' beat' : ''}`}
            title={t.settings.palettes.custom}
            style={{ background: custom }}
            onAnimationEnd={() => setBeat('')}
          >
            <input
              type="color"
              aria-label={t.settings.palettes.custom}
              value={custom}
              onChange={(e) => pick('custom', e.target.value.toLowerCase())}
            />
          </label>
        </div>
        {warn && <p className="small warn-text">{t.settings.paletteLow}</p>}
        <div className="colour-preview" aria-hidden="true">
          <button type="button" className="primary" tabIndex={-1}>{t.settings.previewButton}</button>
          <span className="preview-tag">{t.settings.previewChip}</span>
          <a href="#" tabIndex={-1} onClick={(e) => e.preventDefault()}>{t.settings.previewLink}</a>
        </div>
        {colours.palette !== 'cairo' && (
          <button type="button" className="ghost" onClick={() => pick('cairo', '')}>
            {t.settings.paletteReset}
          </button>
        )}
      </div>
    </section>
  )
}
