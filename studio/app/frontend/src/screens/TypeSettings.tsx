// Fonts and sizes: picked from a short list, shown live, with a way back to the start.
import { MONO_FONTS, fontsFor, onComputer } from '../fonts'
import { useSettings } from '../settings'
import { Segmented } from '../ui/Segmented'

const START = { font: 'plex', size: 'normal', mono: 'cascadia', monoSize: 14 }

export default function TypeSettings() {
  const { t, settings, change } = useSettings()
  const type = settings.type ?? START
  const set = (patch: Partial<typeof type>) => change({ type: { ...type, ...patch } })
  const fonts = fontsFor(settings.language)
  const font = fonts.some((f) => f.key === type.font) ? type.font : fonts[0].key
  const changed = JSON.stringify({ ...START, ...type }) !== JSON.stringify(START)

  return (
    <section className="setting type-settings" aria-label={t.settings.type}>
      <div>
        <h2>{t.settings.type}</h2>
        <p className="muted small">{t.settings.typeHint}</p>
      </div>
      <div className="type-fields">
        <label className="field">
          {t.settings.font}
          <select value={font} onChange={(e) => set({ font: e.target.value })}>
            {fonts.map((f) => (
              <option key={f.key} value={f.key} style={{ fontFamily: f.stack }}>
                {f.key === 'system' ? t.settings.systemFont : f.key === 'plex' || onComputer(f.name) ? f.name : t.settings.notOnComputer(f.name)}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          {t.settings.textSize}
          <Segmented
            label={t.settings.textSize}
            value={type.size}
            options={[
              { value: 'small', label: t.settings.small },
              { value: 'normal', label: t.settings.normal },
              { value: 'large', label: t.settings.large },
              { value: 'larger', label: t.settings.larger },
            ]}
            onChange={(size) => set({ size })}
          />
        </div>
        <label className="field">
          {t.settings.terminalFont}
          <select value={type.mono} onChange={(e) => set({ mono: e.target.value })}>
            {MONO_FONTS.map((f) => (
              <option key={f.key} value={f.key} style={{ fontFamily: f.stack }}>
                {onComputer(f.name) ? f.name : t.settings.notOnComputer(f.name)}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          {t.settings.terminalSize}
          <div className="stepper">
            <button type="button" aria-label={t.settings.smaller} disabled={type.monoSize <= 10} onClick={() => set({ monoSize: type.monoSize - 1 })}>
              −
            </button>
            <output aria-live="polite">{type.monoSize}</output>
            <button type="button" aria-label={t.settings.bigger} disabled={type.monoSize >= 24} onClick={() => set({ monoSize: type.monoSize + 1 })}>
              +
            </button>
          </div>
        </div>
        <div className="type-preview" aria-hidden="true">
          <p>{t.settings.typeSample}</p>
          <pre style={{ fontSize: type.monoSize }}>$ doyen check --all{'\n'}✓ 12 pages, 0 problems</pre>
        </div>
        {changed && (
          <button type="button" className="ghost" onClick={() => change({ type: START })}>
            {t.settings.typeReset}
          </button>
        )}
      </div>
    </section>
  )
}
