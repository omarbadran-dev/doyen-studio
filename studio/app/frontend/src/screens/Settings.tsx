// The few things a person can change, and the AIs and skills they connect.
import { useState, type CSSProperties, type ReactNode } from 'react'
import { ChatService, SettingsService } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Look } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/settings'
import { CHARACTERS, characterOf } from '../characters'
import { Falcon } from '../ui/Falcon'
import { useSettings } from '../settings'
import { Flag } from '../ui/Flag'
import { ForwardArrow, Icon, Pyramids, type IconName } from '../ui/icons'
import { Segmented } from '../ui/Segmented'
import { useSound } from '../ui/sound'
import ColourSettings from './ColourSettings'
import Connections from './Connections'
import LayoutSettings from './LayoutSettings'
import KeySettings from './KeySettings'
import Skills from './Skills'
import TypeSettings from './TypeSettings'

/** The blocks of Settings, in the order they show: a tile for each, and a page behind it (#199). */
const BLOCKS = ['look', 'feel', 'layout', 'assistant', 'palestine', 'ais', 'skills'] as const
type Block = (typeof BLOCKS)[number]
const ICONS: Record<Block, IconName> = { look: 'edit', feel: 'play', layout: 'panel', assistant: 'team', palestine: 'globe', ais: 'terminal', skills: 'check' }

export default function Settings({ onError }: { onError: (error: unknown) => void }) {
  const { t, settings, change } = useSettings()
  const [soundOn, setSound] = useSound()
  const [block, setBlock] = useState<Block | null>(null)
  const names = t.settings.blocks

  const pages: Record<Block, ReactNode> = {
      look: (
        <>
      <Row title={t.settings.language}>
        <Segmented
          label={t.settings.language}
          value={settings.language}
          options={[
            { value: 'ar', label: 'العربية', lang: 'ar' },
            { value: 'en', label: 'English', lang: 'en' },
          ]}
          onChange={(language) => change({ language })}
        />
      </Row>

      <Row title={t.settings.theme}>
        <Segmented
          label={t.settings.theme}
          value={settings.theme}
          options={[
            { value: 'light', label: t.settings.light },
            { value: 'dark', label: t.settings.dark },
            { value: 'system', label: t.settings.system },
          ]}
          onChange={(theme) => change({ theme })}
        />
      </Row>

      <ColourSettings />
      <TypeSettings />
        </>
      ),
      feel: (
        <>
      <Row title={t.settings.motion} hint={t.settings.motionHint}>
        <Segmented
          label={t.settings.motion}
          value={settings.motion}
          options={[
            { value: 'full', label: t.settings.full },
            { value: 'calm', label: t.settings.calm },
          ]}
          onChange={(motion) => change({ motion })}
        />
      </Row>

      <Row title={t.settings.sound} hint={t.settings.soundHint}>
        <button type="button" role="switch" className="switch" aria-checked={soundOn} aria-label={t.settings.soundSwitch} onClick={() => setSound(!soundOn)}>
          <span />
        </button>
      </Row>
        </>
      ),
      layout: (
        <>
      <LayoutSettings />
      <KeySettings />
        </>
      ),
      assistant: (
        <>
      <Row title={t.settings.encouragement} hint={t.settings.encouragementHint}>
        <Segmented
          label={t.settings.encouragement}
          value={settings.encouragement}
          options={[
            { value: 'often', label: t.settings.often },
            { value: 'sometimes', label: t.settings.sometimes },
            { value: 'off', label: t.settings.off },
          ]}
          onChange={(encouragement) => change({ encouragement })}
        />
      </Row>

      <Row title={t.settings.assistant} hint={t.settings.assistantHint}>
        <button
          type="button"
          role="switch"
          className="switch"
          aria-checked={settings.assistant}
          aria-label={t.settings.assistantSwitch}
          onClick={() => change({ assistant: !settings.assistant })}
        >
          <span />
        </button>
      </Row>

      {settings.assistant && <LookEditor onError={onError} />}
        </>
      ),
      palestine: (
        <>
      <Row
        title={
          <>
            <Flag width={30} label={t.palestine.flag} />
            {t.settings.palestine}
          </>
        }
        hint={t.settings.palestineHint}
      >
        <button
          type="button"
          role="switch"
          className="switch"
          aria-checked={settings.palestine}
          aria-label={t.settings.palestineSwitch}
          onClick={() => change({ palestine: !settings.palestine })}
        >
          <span />
        </button>
      </Row>
        </>
      ),
      ais: (
        <>
      <Connections onError={onError} />
        </>
      ),
      skills: (
        <>
      <Skills onError={onError} />
        </>
      ),
  }

  return (
    <div className="settings view">
      {block ? (
        <div key={block} className="arrive">
          <button type="button" className="ghost settings-back" onClick={() => setBlock(null)}>
            <span className="backward">
              <ForwardArrow />
            </span>
            {t.settings.title}
          </button>
          <h1>{names[block].title}</h1>
          {pages[block]}
        </div>
      ) : (
        <>
          <h1>{t.settings.title}</h1>
          <ul className="blocks">
            {BLOCKS.map((id, i) => (
              <li key={id} className="arrive" style={{ '--i': i } as CSSProperties}>
                <button type="button" className="block-tile" onClick={() => setBlock(id)}>
                  <span className="block-icon" aria-hidden="true">
                    <Icon name={ICONS[id]} size={22} />
                  </span>
                  <b>{names[id].title}</b>
                  <small className="muted">{names[id].hint}</small>
                </button>
              </li>
            ))}
          </ul>
      <p className="made muted">
        <Pyramids />
        <span>
          <b>{t.about.made}</b>
          <br />
          {t.about.by}
        </span>
      </p>
        </>
      )}
    </div>
  )
}

function Row({ title, hint, children }: { title: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <section className="setting">
      <div>
        <h2>{title}</h2>
        {hint && <p className="muted small">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

// LookEditor changes how the assistant looks: by hand, or by asking the open
// chat's AI to draw it. Nothing is kept until the person presses Keep.
function LookEditor({ onError }: { onError: (error: unknown) => void }) {
  const { t, settings, change } = useSettings()
  const [draft, setDraft] = useState<Look>(settings.look)
  const [description, setDescription] = useState('')
  const [asked, setAsked] = useState('')
  const set = (patch: Partial<Look>) => setDraft((d) => ({ ...d, ...patch }))
  const changed = JSON.stringify(draft) !== JSON.stringify(settings.look)
  const [beat, setBeat] = useState(false)
  const picked = characterOf(draft)
  // A ready-made character: its picture and colours, and its name unless the
  // person gave the assistant one of their own. Kept only on Keep, like the rest.
  const pick = (id: string) => {
    const c = CHARACTERS.find((one) => one.id === id)!
    const ownName = draft.name && !CHARACTERS.some((one) => one.name.ar === draft.name || one.name.en === draft.name)
    set({
      name: ownName ? draft.name : c.name[settings.language === 'ar' ? 'ar' : 'en'],
      body: c.body,
      belly: c.belly,
      scarf: c.scarf,
      accent: c.accent,
      pixels: [...c.pixels],
    })
    setBeat(true)
  }

  const ask = async () => {
    try {
      const chat = ((await ChatService.Chats()) ?? []).find((c) => c.state === 'ready')
      if (!chat) throw new Error(t.settings.lookNoChat)
      await ChatService.Send(chat.id, await SettingsService.LookPrompt(description), [])
      setAsked(chat.id)
    } catch (error) {
      onError(error)
    }
  }
  const read = async () => {
    try {
      const entries = (await ChatService.History(asked)).entries ?? []
      const texts = entries.filter((e) => e.event.kind === 'text')
      const last = texts[texts.length - 1]?.event.id
      const reply = texts.filter((e) => e.event.id === last).map((e) => e.event.text).join('')
      const look = await SettingsService.ReadLook(reply)
      setDraft({ ...look, accessory: draft.accessory })
    } catch (error) {
      onError(error)
    }
  }

  const colour = (key: 'body' | 'belly' | 'scarf' | 'accent', label: string) => (
    <label className="field">
      {label}
      <span className="colour-field">
        <i style={{ background: draft[key] }} />
        <input dir="ltr" maxLength={7} value={draft[key]} onChange={(e) => set({ [key]: e.target.value.trim() })} />
      </span>
    </label>
  )

  return (
    <section className="row look-editor" aria-label={t.settings.look}>
      <div className={`look-preview ${beat ? 'beat' : ''}`} onAnimationEnd={() => setBeat(false)}>
        <Falcon size={96} look={draft} label={draft.name || t.settings.look} />
        {draft.name && <strong>{draft.name}</strong>}
      </div>
      <div className="look-fields">
        <div className="characters" role="group" aria-label={t.settings.lookCharacter}>
          {CHARACTERS.map((c) => (
            <button key={c.id} type="button" className="character" aria-pressed={picked?.id === c.id} onClick={() => pick(c.id)}>
              <Falcon size={40} look={{ ...draft, ...c, name: '', accessory: 'none', pixels: c.pixels }} />
              <span>{c.name[settings.language === 'ar' ? 'ar' : 'en']}</span>
            </button>
          ))}
        </div>
        <label className="field">
          {t.settings.lookName}
          <input maxLength={24} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <div className="paper-row">
          {colour('body', t.settings.lookBody)}
          {colour('belly', t.settings.lookBelly)}
          {colour('scarf', t.settings.lookScarf)}
          {colour('accent', t.settings.lookAccent)}
        </div>
        <Segmented
          label={t.settings.lookAccessory}
          value={draft.accessory}
          options={['none', 'glasses', 'cap', 'flower'].map((value) => ({ value, label: t.settings.lookAccessoryName(value) }))}
          onChange={(accessory) => set({ accessory })}
        />
        <label className="field">
          {t.settings.lookDescribe}
          <textarea rows={2} maxLength={300} value={description} placeholder={t.settings.lookDescribeHint} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="actions">
          <button className="secondary" disabled={!description.trim()} onClick={ask}>
            {t.settings.lookAsk}
          </button>
          {asked && (
            <button className="secondary" onClick={read}>
              {t.settings.lookRead}
            </button>
          )}
        </div>
        {asked && <p className="muted small">{t.settings.lookAsked}</p>}
        <div className="actions">
          <button className="primary" disabled={!changed} onClick={() => change({ look: draft })}>
            {t.settings.lookKeep}
          </button>
          <button className="ghost" onClick={() => setDraft({ name: '', body: '#8a5a2b', belly: '#ecd9b0', scarf: '#2e7a4f', accent: '#f2b134', accessory: 'none', pixels: [] })}>
            {t.settings.lookFalcon}
          </button>
        </div>
      </div>
    </section>
  )
}
