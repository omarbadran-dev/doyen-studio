// The client's papers on the stage card: the report on stage 4, the quotation
// and where it stands with the client on stage 5. Go writes the page and prints
// the PDF; Studio only records the deal, it never sends or takes money.
import { Browser, Clipboard } from '@wailsio/runtime'
import { useEffect, useRef, useState } from 'react'
import { BannerService, ChatService, DesignService, DirectionService, DocumentService, ImageService, LaunchService, LogoService, MeetingService, PreviewService, ProjectService, ReferenceService, TerminalService, VideoService, ZernioService } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Banner, Batch, LogoView, VideoView, DesignView, ImageSetup, ImageSize, Kept, Direction, DirectionsView, Host, Made, LaunchView, MeetingView, PreviewView, QuotationView, RefCard, ReferencesView, ReportView, ZernioAccount, ZernioPost, ZernioSetup } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/models'
import type { Quotation } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/documents'
import type { Project } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/project'
import { dealMoves, money, quotationGateOpen, sums } from '../papers'
import { record } from '../mic'
import { useSettings } from '../settings'
import { Icon } from '../ui/icons'
import { Segmented } from '../ui/Segmented'

const FROM_KEY = 'doyen.paperFrom'
type Run = (job: () => Promise<void>) => void

export default function Papers(props: {
  project: Project
  stage: number
  busy: boolean
  run: Run
  onProject: (next: Project) => void
  onOpen?: (session: string) => void
  onError: (error: unknown) => void
}) {
  if (props.stage === 2) return <MeetingPaper {...props} />
  if (props.stage === 3) return <ResearchPaper {...props} />
  if (props.stage === 4) return <ReportPaper {...props} />
  if (props.stage === 5) return <QuotationPaper {...props} />
  if (props.stage === 6)
    return (
      <>
        <DirectionPaper {...props} />
        <LogoPaper {...props} />
        <ImagesPaper {...props} />
        <BannersPaper {...props} />
      </>
    )
  if (props.stage === 7) return <DesignPaper {...props} />
  if (props.stage === 8) return <BuildPaper {...props} />
  if (props.stage === 9)
    return (
      <>
        <LaunchPaper {...props} />
        <SocialPaper {...props} />
      </>
    )
  if (props.stage === 10)
    return (
      <>
        <VideoPaper {...props} />
        <BannersPaper {...props} />
      </>
    )
  return null
}

// A meeting is recorded in parts, each short enough for whisper.cpp; the next
// part starts before the last one stops, so nothing said is lost between them.
const PART_MS = 8 * 60 * 1000

const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function MeetingPaper(props: { busy: boolean; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [view, setView] = useState<MeetingView | null>(null)
  const [told, setTold] = useState(false)
  const [since, setSince] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [writing, setWriting] = useState(0)
  const [copied, setCopied] = useState(false)
  const stopPart = useRef<(() => Promise<string>) | null>(null)
  const onError = useRef(props.onError)
  onError.current = props.onError

  useEffect(() => {
    MeetingService.Meeting().then(setView, console.error)
  }, [])

  const write = (part: Promise<string>) => {
    setWriting((n) => n + 1)
    part
      .then((recording) => MeetingService.AddPart(recording))
      .then(setView, (error) => onError.current(error))
      .finally(() => setWriting((n) => n - 1))
  }

  // While recording: a clock, and a new part every few minutes.
  useEffect(() => {
    if (since === null) return
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    const turn = window.setInterval(async () => {
      const last = stopPart.current
      try {
        stopPart.current = await record()
      } catch (error) {
        stopPart.current = null
        setSince(null)
        onError.current(error)
      }
      if (last) write(last())
    }, PART_MS)
    return () => {
      window.clearInterval(tick)
      window.clearInterval(turn)
    }
  }, [since])

  // Leaving the stage keeps what was said.
  useEffect(
    () => () => {
      const last = stopPart.current
      stopPart.current = null
      if (last) last().then((recording) => MeetingService.AddPart(recording), console.error)
    },
    [],
  )

  const start = async () => {
    try {
      const voice = await MeetingService.Meeting().then((next) => next.voice)
      if (!voice.program || !voice.model) throw new Error(t.chat.micMissing(voice.folder))
      stopPart.current = await record().catch(() => {
        throw new Error(t.chat.micDenied)
      })
      setSince(Date.now())
      setNow(Date.now())
    } catch (error) {
      props.onError(error)
    }
  }
  const stop = () => {
    const last = stopPart.current
    stopPart.current = null
    setSince(null)
    if (last) write(last())
  }
  const copy = async () => {
    try {
      await Clipboard.SetText(await MeetingService.RequirementsPrompt())
      setCopied(true)
    } catch (error) {
      props.onError(error)
    }
  }
  if (!view) return null
  const recording = since !== null

  return (
    <section className="paper" aria-label={t.papers.meeting}>
      <h2>{t.papers.meeting}</h2>
      <p className="paper-consent" role="note">
        <Icon name="alert" size={16} />
        {t.papers.consent}
      </p>
      <label className="check-field">
        <input type="checkbox" checked={told} disabled={recording} onChange={(e) => setTold(e.target.checked)} />
        {t.papers.told}
      </label>
      <div className="actions">
        {recording ? (
          <button className="primary" onClick={stop}>
            <Icon name="stop" />
            {t.papers.stopRecording}
          </button>
        ) : (
          <button className="secondary" disabled={!told || props.busy} onClick={start}>
            <Icon name="mic" />
            {t.papers.record}
          </button>
        )}
        {recording && <span className="recording-clock" aria-live="off">{clock(now - since)}</span>}
        <span className="muted" aria-live="polite">
          {writing > 0 ? t.papers.writing : t.papers.parts(view.parts)}
        </span>
      </div>
      <p className="muted small">
        {t.papers.localOnly} <bdi className="path">{view.transcript}</bdi>
      </p>
      <div className="actions">
        <button className="secondary" disabled={view.parts === 0} onClick={() => MeetingService.Show().catch(props.onError)}>
          <Icon name="folder" />
          {t.papers.showTranscript}
        </button>
        <button className="secondary" disabled={view.parts === 0 || recording || writing > 0} onClick={copy}>
          <Icon name="note" />
          {t.papers.copyPrompt}
        </button>
      </div>
      {copied && <p className="paper-made">{t.papers.copied}</p>}
    </section>
  )
}

function Result(props: { made: Made | null; run: Run }) {
  const { t } = useSettings()
  const made = props.made
  if (!made) return null
  const name = (made.pdf || made.page).replace('documents/', '')
  return (
    <div className={`paper-made ${made.problem ? 'problem' : ''}`} role="status">
      <p>{made.problem ? made.problem : t.papers.made(made.pdf)}</p>
      <div className="paper-made-actions">
        {!made.pdf && (
          <button className="secondary" onClick={() => props.run(() => DocumentService.Open(name))}>
            {t.papers.openPage}
          </button>
        )}
        <button className="ghost" onClick={() => props.run(() => DocumentService.Show(name))}>
          <Icon name="folder" />
          {made.pdf ? t.papers.showPdf : t.papers.showPage}
        </button>
      </div>
    </div>
  )
}

function useFrom(): [string, (v: string) => void] {
  const [from, setFrom] = useState(() => localStorage.getItem(FROM_KEY) ?? '')
  return [
    from,
    (v) => {
      setFrom(v)
      localStorage.setItem(FROM_KEY, v)
    },
  ]
}

function ReportPaper(props: { busy: boolean; run: Run }) {
  const { t, settings } = useSettings()
  const [report, setReport] = useState<ReportView | null>(null)
  const [language, setLanguage] = useState<string>(settings.language === 'en' ? 'en' : 'ar')
  const [from, setFrom] = useFrom()
  const [made, setMade] = useState<Made | null>(null)

  useEffect(() => {
    DocumentService.Report().then(setReport, console.error)
  }, [])
  if (!report) return null

  return (
    <section className="paper" aria-label={t.papers.report}>
      <h2>{t.papers.report}</h2>
      <p className="muted">
        {t.papers.reportHint} <bdi className="path">{report.text}</bdi>
      </p>
      <div className="paper-row">
        <Segmented
          label={t.papers.language}
          value={language}
          options={[
            { value: 'ar', label: 'عربي', lang: 'ar' },
            { value: 'en', label: 'English', lang: 'en' },
          ]}
          onChange={setLanguage}
        />
        <label className="field">
          {t.papers.from}
          <input value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
      </div>
      <div className="actions">
        {!report.exists && (
          <button className="secondary" disabled={props.busy} onClick={() => props.run(async () => setReport(await DocumentService.StartReport(language)))}>
            <Icon name="edit" />
            {t.papers.startReport}
          </button>
        )}
        <button
          className="secondary"
          disabled={props.busy || !report.exists}
          onClick={() =>
            props.run(async () => {
              setMade(await DocumentService.MakeReport(language, from.trim()))
              setReport(await DocumentService.Report())
            })
          }
        >
          <Icon name="files" />
          {t.papers.makePdf}
        </button>
      </div>
      <Result made={made} run={props.run} />
    </section>
  )
}

function QuotationPaper(props: { project: Project; busy: boolean; run: Run; onProject: (next: Project) => void }) {
  const { t } = useSettings()
  const [view, setView] = useState<QuotationView | null>(null)
  const [draft, setDraft] = useState<Quotation | null>(null)
  const [dirty, setDirty] = useState(false)
  const [made, setMade] = useState<Made | null>(null)
  const [from, setFrom] = useFrom()

  const load = (next: QuotationView) => {
    setView(next)
    setDraft({ ...next.quotation, from: next.quotation.from || from, items: next.quotation.items ?? [] })
    setDirty(!next.saved)
  }
  useEffect(() => {
    DocumentService.Quotation().then(load, console.error)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!view || !draft) return null

  const items = draft.items ?? []
  const change = (patch: Partial<Quotation>) => {
    setDraft({ ...draft, ...patch })
    setDirty(true)
    setMade(null)
  }
  const changeItem = (i: number, patch: Partial<(typeof items)[number]>) =>
    change({ items: items.map((item, j) => (j === i ? { ...item, ...patch } : item)) })
  const number = (text: string) => (text.trim() === '' ? NaN : Number(text))
  const total = sums(items, draft.taxPercent, draft.free)
  const show = (amount: number) => money(amount, draft.currency, draft.language)
  const deal = props.project.deal ?? { status: '', sentAt: null, acceptedAt: null, paidAt: null }
  const moves = dealMoves(deal.status)
  const when: Record<string, string | null> = { sent: deal.sentAt, accepted: deal.acceptedAt, paid: deal.paidAt }
  const setDeal = (status: string) =>
    props.run(async () => {
      const next = await ProjectService.SetDeal(status)
      if (next) props.onProject(next)
    })

  return (
    <section className="paper" aria-label={t.papers.quotation}>
      <h2>{t.papers.quotation}</h2>
      <div className="paper-grid">
        <label className="field">
          {t.papers.client}
          <input value={draft.client} onChange={(e) => change({ client: e.target.value })} />
        </label>
        <label className="field">
          {t.papers.from}
          <input
            value={draft.from}
            onChange={(e) => {
              setFrom(e.target.value)
              change({ from: e.target.value })
            }}
          />
        </label>
        <label className="field">
          {t.papers.number}
          <input value={draft.number} dir="ltr" onChange={(e) => change({ number: e.target.value })} />
        </label>
        <label className="field">
          {t.papers.date}
          <input type="date" value={draft.date} onChange={(e) => change({ date: e.target.value })} />
        </label>
        <label className="field">
          {t.papers.validDays}
          <input type="number" min={0} max={365} value={draft.validDays} onChange={(e) => change({ validDays: Math.trunc(number(e.target.value)) || 0 })} />
        </label>
        <label className="field">
          {t.papers.currency}
          <select value={draft.currency} onChange={(e) => change({ currency: e.target.value })}>
            {(view.currencies ?? []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="paper-row">
        <Segmented
          label={t.papers.language}
          value={draft.language}
          options={[
            { value: 'ar', label: 'عربي', lang: 'ar' },
            { value: 'en', label: 'English', lang: 'en' },
          ]}
          onChange={(language) => change({ language })}
        />
        <label className="check-field">
          <input type="checkbox" checked={draft.free} onChange={(e) => change({ free: e.target.checked })} />
          {t.papers.free}
        </label>
      </div>

      <table className="paper-items">
        <thead>
          <tr>
            <th>{t.papers.item}</th>
            <th>{t.papers.quantity}</th>
            {!draft.free && <th>{t.papers.price}</th>}
            {!draft.free && <th>{t.papers.lineTotal}</th>}
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={i}>
              <td>
                <input aria-label={t.papers.item} value={item.name} onChange={(e) => changeItem(i, { name: e.target.value })} />
              </td>
              <td>
                <input
                  aria-label={t.papers.quantity}
                  type="number"
                  min={0}
                  step="any"
                  value={Number.isNaN(item.quantity) ? '' : item.quantity}
                  onChange={(e) => changeItem(i, { quantity: number(e.target.value) })}
                />
              </td>
              {!draft.free && (
                <td>
                  <input
                    aria-label={t.papers.price}
                    type="number"
                    min={0}
                    step="any"
                    value={Number.isNaN(item.price) ? '' : item.price}
                    onChange={(e) => changeItem(i, { price: number(e.target.value) })}
                  />
                </td>
              )}
              {!draft.free && <td className="money">{show(total.lines[i])}</td>}
              <td>
                <button className="icon-button" aria-label={t.papers.removeItem} onClick={() => change({ items: items.filter((_, j) => j !== i) })}>
                  <Icon name="close" size={15} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="ghost" onClick={() => change({ items: [...items, { name: '', quantity: 1, price: 0 }] })}>
        <Icon name="plus" />
        {t.papers.addItem}
      </button>

      <div className="paper-row">
        {!draft.free && (
          <label className="field small">
            {t.papers.tax}
            <input type="number" min={0} max={100} step="any" value={Number.isNaN(draft.taxPercent) ? '' : draft.taxPercent} onChange={(e) => change({ taxPercent: number(e.target.value) })} />
          </label>
        )}
        <dl className="paper-sums">
          {draft.free ? (
            <div className="total">
              <dt>{t.papers.total}</dt>
              <dd>{t.papers.freeTotal}</dd>
            </div>
          ) : (
            <>
              <div>
                <dt>{t.papers.subtotal}</dt>
                <dd>{show(total.subtotal)}</dd>
              </div>
              <div>
                <dt>{t.papers.taxLine(draft.taxPercent)}</dt>
                <dd>{show(total.tax)}</dd>
              </div>
              <div className="total">
                <dt>{t.papers.total}</dt>
                <dd>{show(total.total)}</dd>
              </div>
            </>
          )}
        </dl>
      </div>
      <label className="field">
        {t.papers.note}
        <textarea rows={2} value={draft.note} onChange={(e) => change({ note: e.target.value })} />
      </label>

      <div className="actions">
        <button className="secondary" disabled={props.busy || !dirty} onClick={() => props.run(async () => load(await DocumentService.SaveQuotation({ ...draft, items })))}>
          <Icon name="check" />
          {t.papers.save}
        </button>
        <button
          className="secondary"
          disabled={props.busy || dirty}
          title={dirty ? t.papers.saveFirst : undefined}
          onClick={() => props.run(async () => setMade(await DocumentService.MakeQuotation()))}
        >
          <Icon name="files" />
          {t.papers.makePdf}
        </button>
        <span className="muted">{dirty ? t.papers.unsaved : t.papers.saved}</span>
      </div>
      <Result made={made} run={props.run} />

      <div className="deal">
        <h3>{t.papers.deal}</h3>
        <ol className="deal-steps">
          {(['sent', 'accepted', 'paid'] as const).map((step) => (
            <li key={step} className={when[step] ? 'done' : ''}>
              {when[step] ? <Icon name="check" size={14} /> : <span className="dot" />}
              {t.papers.dealSteps[step]}
              {when[step] && <bdi className="muted"> {when[step]!.slice(0, 10)}</bdi>}
            </li>
          ))}
        </ol>
        <div className="actions">
          {moves.next && (
            <button className="secondary" disabled={props.busy} onClick={() => setDeal(moves.next!)}>
              {t.papers.dealMark[moves.next as 'sent' | 'accepted' | 'paid']}
            </button>
          )}
          {moves.back !== undefined && (
            <button className="ghost" disabled={props.busy} onClick={() => setDeal(moves.back!)}>
              {t.papers.dealBack}
            </button>
          )}
        </div>
        <p className="muted">{quotationGateOpen(deal.status, view.saved && view.quotation.free) ? t.papers.gateOpen : t.papers.gateWaits}</p>
        <p className="muted small">{t.papers.recordOnly}</p>
      </div>
    </section>
  )
}

// The research stage's cards: each site the person looked at, why it beats the
// others, and keep or drop. doyen refs takes the screenshot and reads the facts.
function ResearchPaper(props: { busy: boolean; run: Run }) {
  const { t } = useSettings()
  const [view, setView] = useState<ReferencesView | null>(null)
  const [cards, setCards] = useState<RefCard[]>([])
  const [link, setLink] = useState('')
  const [dirty, setDirty] = useState(false)

  const show = (next: ReferencesView) => {
    setView(next)
    setCards(next.cards ?? [])
    setDirty(false)
  }
  useEffect(() => {
    ReferenceService.References().then(show, console.error)
  }, [])
  if (!view) return null

  const change = (i: number, patch: Partial<RefCard>) => {
    setCards(cards.map((card, j) => (j === i ? { ...card, ...patch } : card)))
    setDirty(true)
  }
  const add = () => {
    const url = link.trim()
    if (!url) return
    props.run(async () => {
      show(await ReferenceService.Save([...cards, { url, reason: '', verdict: '' }]))
      setLink('')
    })
  }
  const kept = cards.filter((card) => card.verdict === 'keep').length
  const waiting = cards.some((card) => card.verdict !== 'drop' && !card.facts && !card.problem)

  return (
    <section className="paper" aria-label={t.papers.references}>
      <h2>{t.papers.references}</h2>
      <p className="muted">{t.papers.referencesHint}</p>
      <div className="paper-row">
        <label className="field">
          {t.papers.link}
          <input dir="ltr" type="url" value={link} placeholder="https://" onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        </label>
        <button className="secondary" disabled={props.busy || !link.trim()} onClick={add}>
          <Icon name="plus" />
          {t.papers.addReference}
        </button>
      </div>
      {cards.length > 0 && (
        <ul className="ref-cards">
          {cards.map((card, i) => (
            <li key={card.url} className={`ref-card ${card.verdict}`}>
              {card.shot ? <img src={card.shot} alt="" /> : <div className="ref-shot-empty">{card.problem ? t.papers.notCaptured : t.papers.noShot}</div>}
              <div className="ref-body">
                <bdi className="path" dir="ltr">
                  {card.url}
                </bdi>
                {card.facts && <Facts facts={card.facts} />}
                <label className="field">
                  {t.papers.why}
                  <textarea rows={2} dir="auto" value={card.reason} onChange={(e) => change(i, { reason: e.target.value })} />
                </label>
                <div className="paper-row">
                  <Segmented
                    label={t.papers.verdict}
                    value={card.verdict}
                    options={[
                      { value: 'keep', label: t.papers.keep },
                      { value: 'drop', label: t.papers.drop },
                    ]}
                    onChange={(verdict) => change(i, { verdict })}
                  />
                  <button
                    className="icon-button"
                    aria-label={t.papers.removeReference}
                    onClick={() => {
                      setCards(cards.filter((_, j) => j !== i))
                      setDirty(true)
                    }}
                  >
                    <Icon name="close" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">{t.papers.keptCount(kept, cards.length)}</p>
      <div className="actions">
        <button className="secondary" disabled={props.busy || !dirty} onClick={() => props.run(async () => show(await ReferenceService.Save(cards)))}>
          <Icon name="check" />
          {t.papers.saveCards}
        </button>
        <button
          className="secondary"
          disabled={props.busy || dirty || !view.canCapture || !waiting}
          onClick={() => props.run(async () => show(await ReferenceService.Capture(false)))}
        >
          <Icon name="read" />
          {t.papers.capture}
        </button>
        <button className="ghost" disabled={props.busy} onClick={() => props.run(() => ReferenceService.Show())}>
          <Icon name="folder" />
          {t.papers.showCaptures}
        </button>
      </div>
      {!view.canCapture && <p className="muted small">{t.papers.needDoyen}</p>}
    </section>
  )
}

// What doyen refs read. The page's own words are data: shown, never followed.
function Facts({ facts }: { facts: NonNullable<RefCard['facts']> }) {
  const { t } = useSettings()
  const colours = facts.colours ?? []
  const motion = facts.motion ?? []
  const fonts = [...new Set((facts.fonts ?? []).map((font) => font.family).filter(Boolean))]
  return (
    <dl className="ref-facts">
      {facts.title && (
        <div>
          <dt>{t.papers.title}</dt>
          <dd>
            <bdi>{facts.title}</bdi>
          </dd>
        </div>
      )}
      {fonts.length > 0 && (
        <div>
          <dt>{t.papers.fonts}</dt>
          <dd dir="ltr">{fonts.join(', ')}</dd>
        </div>
      )}
      {colours.length > 0 && (
        <div>
          <dt>{t.papers.colours}</dt>
          <dd className="ref-swatches">
            {colours.slice(0, 6).map((colour) => (
              <span key={colour.role + colour.hex} title={`${colour.hex} · ${colour.share}%`} style={{ background: colour.hex }} />
            ))}
          </dd>
        </div>
      )}
      {motion.length > 0 && (
        <div>
          <dt>{t.papers.motion}</dt>
          <dd dir="ltr">{motion.join(', ')}</dd>
        </div>
      )}
    </dl>
  )
}

// Two or three directions, each with real components and images, so the client
// picks one before the build spends tokens. The pick goes into direction.md.
function DirectionPaper(props: { busy: boolean; run: Run; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [view, setView] = useState<DirectionsView | null>(null)
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    DirectionService.Directions().then(setView, console.error)
  }, [])
  if (!view) return null
  const directions = view.directions ?? []

  const copy = async () => {
    try {
      await Clipboard.SetText(await DirectionService.Prompt())
      setCopied(true)
    } catch (error) {
      props.onError(error)
    }
  }

  return (
    <section className="paper" aria-label={t.papers.directions}>
      <h2>{t.papers.directions}</h2>
      <p className="muted">{t.papers.directionsHint}</p>
      <div className="actions">
        <button className="secondary" onClick={copy}>
          <Icon name="clip" />
          {t.papers.copyDirectionsPrompt}
        </button>
        <button className="ghost" disabled={props.busy} onClick={() => props.run(() => DirectionService.Show(''))}>
          <Icon name="folder" />
          {t.papers.showDirections}
        </button>
      </div>
      {copied && <p className="muted small">{t.papers.directionsCopied}</p>}
      {directions.length > 0 && (
        <ul className="directions">
          {directions.map((direction) => (
            <DirectionCard
              key={direction.id + (view.chosen ?? '')}
              direction={direction}
              busy={props.busy}
              canChoose={directions.length >= 2}
              onSave={(next) => props.run(async () => setView(await DirectionService.Save(next)))}
              onChoose={() => props.run(async () => setView(await DirectionService.Choose(direction.id, note)))}
              onShow={() => props.run(() => DirectionService.Show(direction.id))}
            />
          ))}
        </ul>
      )}
      {directions.length < 3 && (
        <div className="paper-row">
          <label className="field">
            {t.papers.directionName}
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button
            className="secondary"
            disabled={props.busy || !name.trim()}
            onClick={() =>
              props.run(async () => {
                setView(await DirectionService.Add(name))
                setName('')
              })
            }
          >
            <Icon name="plus" />
            {t.papers.addDirection}
          </button>
        </div>
      )}
      {directions.length >= 2 && (
        <label className="field">
          {t.papers.clientSaid}
          <textarea rows={2} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      )}
      <p className="muted small">{view.chosen ? t.papers.chosenIn(view.file) : t.papers.notChosen}</p>
    </section>
  )
}

function DirectionCard(props: {
  direction: Direction
  busy: boolean
  canChoose: boolean
  onSave: (next: Direction) => void
  onChoose: () => void
  onShow: () => void
}) {
  const { t } = useSettings()
  const [d, setD] = useState(props.direction)
  const [colours, setColours] = useState((props.direction.colours ?? []).join(' '))
  const changed =
    d.name !== props.direction.name ||
    d.idea !== props.direction.idea ||
    d.fonts !== props.direction.fonts ||
    colours !== (props.direction.colours ?? []).join(' ')
  const images = props.direction.images ?? []
  // The stage is for the client to see real work, so a pick with nothing to
  // see is asked about first.
  const empty = images.length === 0 && !props.direction.preview
  const [asking, setAsking] = useState(false)
  return (
    <li className={`direction ${props.direction.chosen ? 'chosen' : ''}`}>
      {images.length > 0 ? (
        <div className="direction-images">
          {images.map((image, i) => (
            <img key={i} src={image} alt="" />
          ))}
        </div>
      ) : (
        <div className="ref-shot-empty">{t.papers.noImages}</div>
      )}
      <div className="ref-body">
        {props.direction.chosen && <p className="direction-chosen">{t.papers.chosen}</p>}
        {props.direction.problem && <p className="muted small">{t.papers.directionProblem}</p>}
        <label className="field">
          {t.papers.directionName}
          <input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </label>
        <label className="field">
          {t.papers.idea}
          <textarea rows={2} dir="auto" value={d.idea} onChange={(e) => setD({ ...d, idea: e.target.value })} />
        </label>
        <div className="paper-row">
          <label className="field">
            {t.papers.fonts}
            <input dir="auto" value={d.fonts} onChange={(e) => setD({ ...d, fonts: e.target.value })} />
          </label>
          <label className="field">
            {t.papers.colours}
            <input dir="ltr" value={colours} placeholder="#1a2b3c #f6efe6" onChange={(e) => setColours(e.target.value)} />
          </label>
        </div>
        {(props.direction.colours ?? []).length > 0 && (
          <span className="ref-swatches">
            {(props.direction.colours ?? []).map((colour) => (
              <span key={colour} title={colour} style={{ background: colour }} />
            ))}
          </span>
        )}
        <div className="actions">
          <button
            className="secondary"
            disabled={props.busy || !changed}
            onClick={() => props.onSave({ ...d, colours: colours.split(/[\s,]+/).filter(Boolean) })}
          >
            <Icon name="check" />
            {t.papers.saveCards}
          </button>
          <button className="ghost" disabled={props.busy} onClick={props.onShow}>
            <Icon name="read" />
            {props.direction.preview ? t.papers.showComponents : t.papers.showFolder}
          </button>
          <button
            className="primary"
            disabled={props.busy || changed || !props.canChoose || props.direction.chosen || asking}
            onClick={() => (empty ? setAsking(true) : props.onChoose())}
          >
            {t.papers.clientChose}
          </button>
        </div>
        {asking && (
          <div className="paper-ask" role="alertdialog" aria-label={t.papers.emptyDirection}>
            <p>{t.papers.emptyDirection}</p>
            <div className="actions">
              <button className="secondary" disabled={props.busy} onClick={() => setAsking(false)}>
                {t.papers.emptyWait}
              </button>
              <button
                className="primary"
                disabled={props.busy}
                onClick={() => {
                  setAsking(false)
                  props.onChoose()
                }}
              >
                {t.papers.emptyChooseAnyway}
              </button>
            </div>
          </div>
        )}
      </div>
    </li>
  )
}

// One system design per client project, and where the site's code is kept.
// GitHub is the person's choice: a private repository of site/ only.
function DesignPaper(props: { busy: boolean; run: Run; onProject: (next: Project) => void; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [view, setView] = useState<DesignView | null>(null)
  const [where, setWhere] = useState('local')
  const [name, setName] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    DesignService.Design().then((next) => {
      setView(next)
      setName(next.name)
    }, console.error)
  }, [])
  if (!view) return null

  const copy = async () => {
    try {
      await Clipboard.SetText(await DesignService.Prompt())
      setCopied(true)
    } catch (error) {
      props.onError(error)
    }
  }
  const keep = () =>
    props.run(async () => {
      setView(await DesignService.KeepCode(where, name.trim()))
      const next = await ProjectService.Current()
      if (next) props.onProject(next)
    })
  const repo = view.repo

  return (
    <section className="paper" aria-label={t.papers.design}>
      <h2>{t.papers.design}</h2>
      <p className="muted">
        {t.papers.designHint} <bdi className="path">{view.file}</bdi>
      </p>
      <div className="actions">
        {!view.exists && (
          <button className="secondary" disabled={props.busy} onClick={() => props.run(async () => setView(await DesignService.StartDesign()))}>
            <Icon name="edit" />
            {t.papers.startDesign}
          </button>
        )}
        <button className="secondary" disabled={!view.exists} onClick={copy}>
          <Icon name="clip" />
          {t.papers.copyDesignPrompt}
        </button>
        <button className="ghost" disabled={props.busy || !view.exists} onClick={() => props.run(() => DesignService.Show())}>
          <Icon name="folder" />
          {t.papers.showDesign}
        </button>
      </div>
      {copied && <p className="muted small">{t.papers.designCopied}</p>}

      <h3>{t.papers.whereCode}</h3>
      {repo.choice === 'github' ? (
        <p className="muted">
          {t.papers.onGitHub}{' '}
          <bdi className="path" dir="ltr">
            {repo.url || name}
          </bdi>
        </p>
      ) : (
        <>
          {repo.choice === 'local' && <p className="muted">{t.papers.keptHere}</p>}
          <div className="paper-row">
            <Segmented
              label={t.papers.whereCode}
              value={where}
              options={[
                { value: 'local', label: t.papers.thisComputer },
                { value: 'github', label: 'GitHub' },
              ]}
              onChange={setWhere}
            />
            {where === 'github' && (
              <label className="field">
                {t.papers.repoName}
                <input dir="ltr" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
          </div>
          <p className="muted small">{where === 'github' ? (view.canGitHub ? t.papers.githubNote : t.papers.needGh) : t.papers.localNote}</p>
          <div className="actions">
            <button
              className="secondary"
              disabled={props.busy || !view.canGit || (where === 'github' && (!view.canGitHub || !name.trim())) || (where === 'local' && repo.choice === 'local')}
              onClick={keep}
            >
              <Icon name={where === 'github' ? 'globe' : 'folder'} />
              {where === 'github' ? t.papers.makeRepo : t.papers.keepHere}
            </button>
          </div>
          {!view.canGit && <p className="muted small">{t.papers.needGit}</p>}
        </>
      )}
    </section>
  )
}

// The build stage: the site's dev server inside Studio. In development the site
// kit shows Agentation's toolbar on the page; when the page is shown here, its
// "Send" posts the notes to Studio, which keeps them and hands them to a chat.
// Notes not yet sent stay while the person opens a chat and comes back.
let unsentNotes = ''

function BuildPaper(props: { busy: boolean; run: Run; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [view, setView] = useState<PreviewView | null>(null)
  const [notes, setNotesState] = useState(unsentNotes)
  const setNotes = (next: string) => {
    unsentNotes = next
    setNotesState(next)
  }
  const [sent, setSent] = useState('')
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    PreviewService.Preview().then(setView, console.error)
  }, [])

  const url = view?.running ? view.url : ''
  useEffect(() => {
    if (!url) return
    const origin = new URL(url).origin
    const take = (event: MessageEvent) => {
      // Only the page in the preview, at its own address, may hand in notes.
      if (event.source !== frame.current?.contentWindow || event.origin !== origin) return
      const data = event.data as { type?: unknown; output?: unknown }
      if (data?.type !== 'doyen-notes' || typeof data.output !== 'string') return
      const markdown = data.output
      PreviewService.AddNotes(markdown).then((next) => {
        setView(next)
        setNotes(markdown)
        setSent('')
      }, props.onError)
    }
    window.addEventListener('message', take)
    return () => window.removeEventListener('message', take)
  }, [url])
  if (!view) return null

  const toChat = () =>
    props.run(async () => {
      const chat = ((await ChatService.Chats()) ?? []).find((c) => c.state === 'ready')
      if (!chat) {
        setSent(t.papers.noOpenChat)
        return
      }
      await ChatService.Send(chat.id, await PreviewService.NotesPrompt(notes), [])
      setNotes('')
      setSent(t.papers.notesSent)
    })
  const copy = async () => {
    try {
      await Clipboard.SetText(await PreviewService.NotesPrompt(notes))
      setSent(t.papers.notesCopied)
    } catch (error) {
      props.onError(error)
    }
  }

  return (
    <section className="paper" aria-label={t.papers.build}>
      <h2>{t.papers.build}</h2>
      <p className="muted">{t.papers.buildHint}</p>
      <div className="actions">
        {view.running ? (
          <>
            <button className="secondary" disabled={props.busy} onClick={() => props.run(async () => {
              await PreviewService.Stop()
              setView(await PreviewService.Preview())
            })}>
              <Icon name="stop" />
              {t.papers.stopPreview}
            </button>
            <button className="ghost" onClick={() => frame.current && (frame.current.src = view.url)}>
              <Icon name="refresh" />
              {t.papers.reloadPreview}
            </button>
          </>
        ) : (
          <button className="secondary" disabled={props.busy || !view.hasDev} onClick={() => props.run(async () => setView(await PreviewService.Start()))}>
            <Icon name="play" />
            {t.papers.startPreview}
          </button>
        )}
      </div>
      {!view.hasSite && <p className="muted small">{t.papers.noSite}</p>}
      {view.hasSite && !view.installed && <p className="muted small">{t.papers.notInstalled}</p>}
      {view.problem && !view.running && (
        <pre className="preview-problem" dir="ltr">
          {view.problem}
        </pre>
      )}
      {view.running && (
        <>
          {/* The project's own site runs here. Sandboxed, so its code can never take the app's window to another page. */}
          <iframe
            ref={frame}
            className="preview-frame"
            src={view.url}
            title={t.papers.build}
            sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals allow-downloads"
          />
          <p className="muted small">{t.papers.agentationHint}</p>
        </>
      )}
      {(notes || view.notes > 0) && (
        <p className="muted small">
          {t.papers.notesKept(view.notes)} <bdi className="path">{view.notesFile}</bdi>
        </p>
      )}
      {notes && (
        <div className="actions">
          <button className="primary" disabled={props.busy} onClick={toChat}>
            <Icon name="arrow" />
            {t.papers.sendNotes}
          </button>
          <button className="ghost" onClick={copy}>
            <Icon name="clip" />
            {t.papers.copyNotes}
          </button>
        </div>
      )}
      {sent && <p className="muted small">{sent}</p>}
    </section>
  )
}

// The last stage: the release runs in a terminal where the person answers
// doyen, then the domain is checked and the handover document is written.
function LaunchPaper(props: { busy: boolean; run: Run; onProject: (next: Project) => void; onOpen?: (session: string) => void; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [view, setView] = useState<LaunchView | null>(null)
  const [domain, setDomain] = useState('')
  const [copied, setCopied] = useState(false)
  const [hosts, setHosts] = useState<Host[]>([])

  useEffect(() => {
    LaunchService.Launch().then((next) => {
      setView(next)
      setDomain(next.launch.domain)
    }, console.error)
    LaunchService.Hosts().then((list) => setHosts(list ?? []), console.error)
  }, [])
  if (!view) return null

  const release = (target: string) =>
    props.run(async () => {
      const session = await LaunchService.Release(target)
      props.onOpen?.(session.id)
    })
  const check = () =>
    props.run(async () => {
      setView(await LaunchService.CheckDomain(domain))
      const next = await ProjectService.Current()
      if (next) props.onProject(next)
    })
  const copy = async () => {
    try {
      await Clipboard.SetText(await LaunchService.HandoverPrompt())
      setCopied(true)
    } catch (error) {
      props.onError(error)
    }
  }
  const launch = view.launch
  const releases = view.releases ?? []

  return (
    <section className="paper" aria-label={t.papers.launch}>
      <h2>{t.papers.launch}</h2>
      <p className="muted">{t.papers.launchHint}</p>

      <h3>{t.papers.hostWhere}</h3>
      <p className="muted small">{t.papers.hostWhereHint}</p>
      <ul className="hosts">
        {hosts.map((h) => {
          const info = t.papers.hostInfo[h.id]
          const picked = launch.host === h.id
          return (
            <li key={h.id} className={picked ? 'host picked' : 'host'}>
              <div className="host-head">
                <span className="host-mark" aria-hidden="true">
                  {h.name[0]}
                </span>
                <b>
                  <bdi>{h.name}</bdi>
                </b>
                <span className="badge">{info?.cost}</span>
              </div>
              {info && <p className="small">{info.fit}</p>}
              {info && <p className="muted small">{info.steps}</p>}
              <div className="actions">
                <button
                  className={picked ? 'secondary' : 'ghost'}
                  aria-pressed={picked}
                  disabled={props.busy}
                  onClick={() => props.run(async () => setView(await LaunchService.SetHost(picked ? '' : h.id)))}
                >
                  {picked ? `✓ ${t.papers.hostPicked}` : t.papers.hostPick}
                </button>
                <button className="link small" onClick={() => Browser.OpenURL(h.pricing)}>
                  {t.papers.hostPrices} ↗
                </button>
                <button className="link small" onClick={() => Browser.OpenURL(h.site)}>
                  {t.papers.hostSite} ↗
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      <h3>{t.papers.release}</h3>
      {!view.canDoyen ? (
        <p className="muted small">{t.papers.needDoyenRelease}</p>
      ) : !view.hasRelease ? (
        <p className="muted small">
          {t.papers.noReleaseCommand} <bdi className="path">site/.doyen/project.json</bdi>
        </p>
      ) : (
        <div className="actions">
          <button className="secondary" disabled={props.busy} onClick={() => release('staging')}>
            <Icon name="terminal" />
            {t.papers.releaseStaging}
          </button>
          <button className="secondary" disabled={props.busy} onClick={() => release('production')}>
            <Icon name="terminal" />
            {t.papers.releaseProduction}
          </button>
        </div>
      )}
      {releases.length > 0 && (
        <ul className="launch-releases">
          {releases.slice(0, 3).map((r) => (
            <li key={r.at + r.target}>
              <Icon name={r.ok ? 'check' : 'alert'} /> {t.papers.releaseTarget(r.target)} · <bdi dir="ltr">{new Date(r.at).toLocaleString()}</bdi>
              {r.url && (
                <>
                  {' '}
                  · <bdi className="path" dir="ltr">{r.url}</bdi>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <h3>{t.papers.domain}</h3>
      <div className="paper-row">
        <label className="field">
          {t.papers.domainLabel}
          <input dir="ltr" placeholder="nour-salon.com" value={domain} onChange={(e) => setDomain(e.target.value)} />
        </label>
        <button className="secondary" disabled={props.busy || !domain.trim()} onClick={check}>
          <Icon name="globe" />
          {t.papers.checkDomain}
        </button>
      </div>
      {launch.checkedAt && (
        <p className={launch.live ? 'small' : 'muted small'}>
          {launch.live ? t.papers.domainLive : launch.problem}
        </p>
      )}

      <h3>{t.papers.handover}</h3>
      <p className="muted small">
        {t.papers.handoverHint} <bdi className="path">{view.handoverFile}</bdi>
      </p>
      <div className="actions">
        {!view.handoverExists && (
          <button className="secondary" disabled={props.busy} onClick={() => props.run(async () => setView(await LaunchService.StartHandover()))}>
            <Icon name="edit" />
            {t.papers.startHandover}
          </button>
        )}
        <button className="ghost" disabled={!view.handoverExists} onClick={copy}>
          <Icon name="clip" />
          {t.papers.copyHandoverPrompt}
        </button>
      </div>
      {copied && <p className="muted small">{t.papers.designCopied}</p>}
    </section>
  )
}

// Pictures for the site, made on the person's own Cloudflare account: four
// from one description, the person keeps one, with its prompt and seed.
function ImagesPaper(props: { busy: boolean; run: Run; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [setup, setSetup] = useState<ImageSetup | null>(null)
  const [sizes, setSizes] = useState<ImageSize[]>([])
  const [kept, setKept] = useState<Kept[]>([])
  const [account, setAccount] = useState('')
  const [token, setToken] = useState('')
  const [prompt, setPrompt] = useState('')
  const [size, setSize] = useState('square')
  const [batch, setBatch] = useState<Batch | null>(null)
  const [name, setName] = useState('')

  useEffect(() => {
    ImageService.Setup().then((next) => {
      setSetup(next)
      setAccount(next.accountId)
    }, console.error)
    ImageService.Sizes().then((next) => setSizes(next ?? []), console.error)
    ImageService.Images().then((next) => setKept(next ?? []), console.error)
  }, [])
  if (!setup) return null
  const cost = sizes.find((s) => s.id === size)

  return (
    <section className="paper" aria-label={t.papers.images}>
      <h2>{t.papers.images}</h2>
      <p className="muted">{t.papers.imagesHint}</p>
      {!setup.ready ? (
        <>
          <p className="muted small">{t.papers.cloudflareHow}</p>
          <div className="paper-row">
            <label className="field">
              {t.papers.cloudflareAccount}
              <input dir="ltr" value={account} onChange={(e) => setAccount(e.target.value)} />
            </label>
            <label className="field">
              {t.papers.cloudflareToken}
              <input dir="ltr" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
            </label>
          </div>
          <div className="actions">
            <button
              className="secondary"
              disabled={props.busy || !account.trim()}
              onClick={() =>
                props.run(async () => {
                  try {
                    setSetup(await ImageService.SaveSetup(account, token))
                  } finally {
                    setToken('')
                  }
                })
              }
            >
              <Icon name="lock" />
              {t.papers.connectCloudflare}
            </button>
          </div>
        </>
      ) : (
        <>
          <label className="field">
            {t.papers.imagePrompt}
            <textarea rows={3} value={prompt} placeholder={t.papers.imagePromptHint} onChange={(e) => setPrompt(e.target.value)} />
          </label>
          <div className="paper-row">
            <Segmented
              label={t.papers.imageSize}
              value={size}
              options={sizes.map((s) => ({ value: s.id, label: t.papers.sizeName(s.id) }))}
              onChange={setSize}
            />
            <button className="primary" disabled={props.busy || !prompt.trim()} onClick={() => props.run(async () => setBatch(await ImageService.Generate(prompt, size)))}>
              <Icon name="plus" />
              {t.papers.makeFour}
            </button>
          </div>
          {cost && <p className="muted small">{t.papers.imageCost(cost.share)}</p>}
        </>
      )}

      {batch && (
        <>
          {batch.problem && <p className="muted small">{batch.problem}</p>}
          <label className="field">
            {t.papers.imageName}
            <input dir="ltr" placeholder="hero" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="image-grid">
            {(batch.drafts ?? []).map((d) => (
              <figure key={d.file}>
                <img src={d.image} alt={batch.prompt} />
                <figcaption>
                  <span className="muted small" dir="ltr">seed {d.seed}</span>
                  <button
                    className="secondary"
                    disabled={props.busy || !name.trim()}
                    onClick={() =>
                      props.run(async () => {
                        setKept((await ImageService.Keep(d.file, name)) ?? [])
                        setBatch(null)
                        setName('')
                      })
                    }
                  >
                    <Icon name="check" />
                    {t.papers.keepImage}
                  </button>
                </figcaption>
              </figure>
            ))}
          </div>
        </>
      )}

      {kept.length > 0 && (
        <>
          <h3>{t.papers.keptImages}</h3>
          <div className="image-grid small">
            {kept.map((k) => (
              <figure key={k.file} title={k.prompt}>
                {k.image && <img src={k.image} alt={k.prompt} />}
                <figcaption>
                  <bdi className="path">{k.file}</bdi>
                </figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function BannersPaper(props: { busy: boolean; run: Run; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [kept, setKept] = useState<Kept[]>([])
  const [made, setMade] = useState<Banner[]>([])
  const [draft, setDraft] = useState<Banner>({ id: '', image: '', headline: '', sub: '', size: 'square', place: 'bottom', ink: '#ffffff', shade: '#111111', font: '', file: '' })
  const [page, setPage] = useState('')
  const [problem, setProblem] = useState('')

  useEffect(() => {
    ImageService.Images().then((next) => {
      setKept(next ?? [])
      if (next?.length) setDraft((d) => ({ ...d, image: d.image || next[0].file }))
    }, console.error)
    BannerService.Banners().then((next) => setMade(next ?? []), console.error)
    // The chosen direction gives the first colours and font, to change freely.
    DirectionService.Directions().then((view) => {
      const chosen = (view.directions ?? []).find((d) => d.chosen)
      if (!chosen) return
      const colours = chosen.colours ?? []
      const font = (chosen.fonts ?? '').split(/[,/،+]/)[0].trim()
      setDraft((d) => ({ ...d, shade: colours[0] ?? d.shade, ink: colours[colours.length - 1] ?? d.ink, font: /^[\p{L}\p{N} -]{0,40}$/u.test(font) ? font : '' }))
    }, console.error)
  }, [])

  // The preview is the very page the PNG is made from.
  useEffect(() => {
    if (!draft.image || !draft.headline.trim()) {
      setPage('')
      setProblem('')
      return
    }
    const timer = setTimeout(() => {
      BannerService.Preview(draft).then(
        (next) => {
          setPage(next)
          setProblem('')
        },
        (error) => setProblem(String(error?.message ?? error)),
      )
    }, 300)
    return () => clearTimeout(timer)
  }, [draft])

  const set = (patch: Partial<Banner>) => setDraft((d) => ({ ...d, ...patch }))
  const [w, h] = ({ square: [1080, 1080], story: [1080, 1920], wide: [1200, 628] } as Record<string, number[]>)[draft.size] ?? [1080, 1080]
  const scale = Math.min(320 / w, 320 / h)

  return (
    <section className="paper" aria-label={t.papers.banners}>
      <h2>{t.papers.banners}</h2>
      <p className="muted">{t.papers.bannersHint}</p>
      {kept.length === 0 ? (
        <p className="muted small">{t.papers.needKeptImage}</p>
      ) : (
        <>
          <label className="field">
            {t.papers.bannerImage}
            <select value={draft.image} onChange={(e) => set({ image: e.target.value })}>
              {kept.map((k) => (
                <option key={k.file} value={k.file}>
                  {k.file}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t.papers.bannerHeadline}
            <input maxLength={80} value={draft.headline} onChange={(e) => set({ headline: e.target.value })} />
          </label>
          <label className="field">
            {t.papers.bannerSub}
            <input maxLength={140} value={draft.sub} onChange={(e) => set({ sub: e.target.value })} />
          </label>
          <div className="paper-row">
            <Segmented label={t.papers.bannerSize} value={draft.size} options={['square', 'story', 'wide'].map((id) => ({ value: id, label: t.papers.bannerSizeName(id) }))} onChange={(size) => set({ size })} />
            <Segmented label={t.papers.bannerPlace} value={draft.place} options={['top', 'middle', 'bottom'].map((id) => ({ value: id, label: t.papers.bannerPlaceName(id) }))} onChange={(place) => set({ place })} />
          </div>
          <div className="paper-row">
            <label className="field">
              {t.papers.bannerInk}
              <span className="colour-field"><i style={{ background: draft.ink }} /><input dir="ltr" maxLength={7} value={draft.ink} onChange={(e) => set({ ink: e.target.value.trim() })} /></span>
            </label>
            <label className="field">
              {t.papers.bannerShade}
              <span className="colour-field"><i style={{ background: draft.shade }} /><input dir="ltr" maxLength={7} value={draft.shade} onChange={(e) => set({ shade: e.target.value.trim() })} /></span>
            </label>
            <label className="field">
              {t.papers.bannerFont}
              <input dir="ltr" placeholder="Cairo" value={draft.font} onChange={(e) => set({ font: e.target.value })} />
            </label>
          </div>
          {problem && <p className="muted small">{problem}</p>}
          {page && (
            <div className="banner-preview" style={{ width: w * scale, height: h * scale }}>
              <iframe title={t.papers.banners} sandbox="" srcDoc={page} style={{ width: w, height: h, transform: `scale(${scale})` }} />
            </div>
          )}
          <div className="actions">
            <button
              className="primary"
              disabled={props.busy || !page}
              onClick={() =>
                props.run(async () => {
                  setMade((await BannerService.Make(draft)) ?? [])
                })
              }
            >
              <Icon name="check" />
              {draft.id ? t.papers.remakeBanner : t.papers.makeBanner}
            </button>
            {draft.id && (
              <button className="ghost" onClick={() => set({ id: '', file: '' })}>
                <Icon name="plus" />
                {t.papers.newBanner}
              </button>
            )}
          </div>
        </>
      )}
      {made.length > 0 && (
        <>
          <h3>{t.papers.madeBanners}</h3>
          <ul className="plain">
            {made.map((b) => (
              <li key={b.id}>
                <button className="ghost" onClick={() => setDraft({ ...b })}>
                  {b.headline}
                </button>{' '}
                <bdi className="path">{b.file}</bdi>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

// The logo is made by Claude in a terminal session with logo-design-skill, which
// Studio can only point to: it is someone else's plugin.
function LogoPaper(props: { busy: boolean; run: Run; onOpen?: (session: string) => void; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [view, setView] = useState<LogoView | null>(null)
  const [where, setWhere] = useState('')
  const [result, setResult] = useState('')
  const [copied, setCopied] = useState(false)

  const load = () => LogoService.Logo().then(setView, console.error)
  useEffect(() => {
    load()
  }, [])
  if (!view) return null
  const files = view.files ?? []

  const start = () =>
    props.run(async () => {
      await Clipboard.SetText(await LogoService.Prompt())
      setCopied(true)
      const session = await TerminalService.Start('claude', 120, 32)
      props.onOpen?.(session.id)
    })

  return (
    <section className="paper" aria-label={t.papers.logo}>
      <h2>{t.papers.logo}</h2>
      <p className="muted">{t.papers.logoHint}</p>
      {view.installed ? (
        <div className="actions">
          <button className="secondary" disabled={props.busy} onClick={start}>
            <Icon name="clip" />
            {t.papers.logoStart}
          </button>
          <button className="ghost" disabled={props.busy} onClick={() => props.run(load)}>
            {t.papers.logoReload}
          </button>
        </div>
      ) : (
        <>
          <p className="small">{t.papers.logoInstall}</p>
          <pre className="output" dir="ltr">
            {'/plugin marketplace add kaankiziltug/logo-design-skill\n/plugin install logo-design@logo-design-skill'}
          </pre>
        </>
      )}
      {copied && <p className="muted small">{t.papers.logoCopied}</p>}
      {files.length > 0 && (
        <div className="image-grid small">
          {files.map((f) => (
            <figure key={f.file}>
              {f.image && <img src={f.image} alt={f.file} />}
              <figcaption>
                <bdi className="path">{f.file}</bdi>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {view.guidelines && (
        <p className="small">
          {t.papers.logoGuidelines} <bdi className="path">{view.guidelines}</bdi>
        </p>
      )}

      <h3>{t.papers.trademark}</h3>
      <p className="muted small">{t.papers.trademarkHint}</p>
      {view.trademark.searched ? (
        <p className="small">{t.papers.trademarkDone(view.trademark.searched, view.trademark.where, view.trademark.result)}</p>
      ) : (
        <>
          <div className="paper-row">
            <label className="field">
              {t.papers.trademarkWhere}
              <input maxLength={80} value={where} onChange={(e) => setWhere(e.target.value)} />
            </label>
            <label className="field">
              {t.papers.trademarkResult}
              <input maxLength={280} value={result} onChange={(e) => setResult(e.target.value)} />
            </label>
          </div>
          <div className="actions">
            <button className="secondary" disabled={props.busy || !where.trim()} onClick={() => props.run(async () => setView(await LogoService.SaveTrademark(where, result)))}>
              <Icon name="check" />
              {t.papers.trademarkSave}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

// The promo video is made by Claude in a terminal session with the HyperFrames
// plugin, from the site's own tokens, and rendered on this computer.
function VideoPaper(props: { busy: boolean; run: Run; onOpen?: (session: string) => void; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [view, setView] = useState<VideoView | null>(null)
  const [copied, setCopied] = useState(false)
  const [playing, setPlaying] = useState('')
  const [unplayable, setUnplayable] = useState('')
  // Changes on every reload, so a new render of the same file is played afresh.
  const [loaded, setLoaded] = useState(0)

  const load = () =>
    VideoService.Video().then((next) => {
      setView(next)
      setLoaded(Date.now())
      const renders = next.renders ?? []
      setPlaying((now) => (renders.includes(now) ? now : (renders[renders.length - 1] ?? '')))
    }, console.error)
  useEffect(() => {
    load()
  }, [])
  if (!view) return null
  const renders = view.renders ?? []

  const start = () =>
    props.run(async () => {
      await Clipboard.SetText(await VideoService.Prompt())
      setCopied(true)
      const session = await TerminalService.Start('claude', 120, 32)
      props.onOpen?.(session.id)
    })

  return (
    <section className="paper" aria-label={t.papers.video}>
      <h2>{t.papers.video}</h2>
      <p className="muted">{t.papers.videoHint}</p>
      {!view.installed && (
        <>
          <p className="small">{t.papers.videoInstall}</p>
          <pre className="output" dir="ltr">
            {'/plugin marketplace add heygen-com/hyperframes\n/plugin install hyperframes@hyperframes'}
          </pre>
        </>
      )}
      {(!view.node || !view.ffmpeg) && <p className="muted small">{t.papers.videoNeeds(view.node, view.ffmpeg)}</p>}
      <p className="small">{view.tokens > 0 ? t.papers.videoTokens(view.tokens) : t.papers.videoNoTokens}</p>
      <div className="actions">
        <button className="secondary" disabled={props.busy} onClick={() => props.run(async () => setView(await VideoService.WriteTokens()))}>
          <Icon name="check" />
          {t.papers.videoTakeTokens}
        </button>
        {view.installed && (
          <button className="secondary" disabled={props.busy || view.tokens === 0} onClick={start}>
            <Icon name="clip" />
            {t.papers.videoStart}
          </button>
        )}
        <button className="ghost" disabled={props.busy} onClick={() => props.run(load)}>
          {t.papers.logoReload}
        </button>
      </div>
      {copied && <p className="muted small">{t.papers.logoCopied}</p>}
      {renders.length > 0 && (
        <>
          <h3>{t.papers.videoRenders}</h3>
          {playing && (
            // Served from the project folder by Studio, so a large render is not loaded into memory.
            <video
              key={playing + loaded}
              className="paper-video"
              controls
              preload="metadata"
              src={`/project-video/${playing.split('/').map(encodeURIComponent).join('/')}?v=${loaded}`}
              onError={() => setUnplayable(playing)}
              onLoadedMetadata={() => setUnplayable('')}
            >
              {t.papers.videoCannotPlay}
            </video>
          )}
          {/* Some systems lack the codec; the folder still opens in a player that has it. */}
          {unplayable === playing && playing && <p className="muted small">{t.papers.videoCannotPlay}</p>}
          <ul className="plain">
            {renders.map((file) => (
              <li key={file}>
                <button className="link small" aria-pressed={file === playing} onClick={() => setPlaying(file)}>
                  <bdi className="path">{file}</bdi>
                </button>
              </li>
            ))}
          </ul>
          <div className="actions">
            <button className="ghost" disabled={props.busy} onClick={() => props.run(() => VideoService.Show())}>
              <Icon name="folder" />
              {t.papers.videoShow}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

// Social posts go to the user's own Zernio account as drafts. Each draft is
// scheduled only when the user approves it with a time; Studio never posts.
function SocialPaper(props: { busy: boolean; run: Run }) {
  const { t } = useSettings()
  const [setup, setSetup] = useState<ZernioSetup | null>(null)
  const [key, setKey] = useState('')
  const [accounts, setAccounts] = useState<ZernioAccount[]>([])
  const [chosen, setChosen] = useState<string[]>([])
  const [text, setText] = useState('')
  const [drafts, setDrafts] = useState<ZernioPost[]>([])
  const [when, setWhen] = useState<Record<string, string>>({})
  const [done, setDone] = useState<ZernioPost[]>([])

  const load = async () => {
    setAccounts(((await ZernioService.Accounts()) ?? []).filter((a) => a.isActive))
    setDrafts((await ZernioService.Drafts()) ?? [])
  }
  useEffect(() => {
    ZernioService.Setup().then((next) => {
      setSetup(next)
      if (next.ready) load().catch(console.error)
    }, console.error)
  }, [])
  if (!setup) return null

  return (
    <section className="paper" aria-label={t.papers.social}>
      <h2>{t.papers.social}</h2>
      <p className="muted">{t.papers.socialHint}</p>
      {!setup.ready ? (
        <>
          <p className="muted small">{t.papers.zernioHow}</p>
          <label className="field">
            {t.papers.zernioKey}
            <input dir="ltr" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
          </label>
          <div className="actions">
            <button
              className="secondary"
              disabled={props.busy || !key.trim()}
              onClick={() =>
                props.run(async () => {
                  try {
                    setSetup(await ZernioService.SaveKey(key))
                    await load()
                  } finally {
                    setKey('')
                  }
                })
              }
            >
              <Icon name="lock" />
              {t.papers.connectZernio}
            </button>
          </div>
        </>
      ) : (
        <>
          <label className="field">
            {t.papers.postText}
            <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="field" role="group" aria-label={t.papers.postAccounts}>
            {t.papers.postAccounts}
            {accounts.length === 0 && <p className="muted small">{t.papers.noAccounts}</p>}
            {accounts.map((a) => (
              <label key={a._id} className="check-field">
                <input
                  type="checkbox"
                  checked={chosen.includes(a._id)}
                  onChange={(e) => setChosen(e.target.checked ? [...chosen, a._id] : chosen.filter((id) => id !== a._id))}
                />
                <bdi>
                  {a.platform} · {a.displayName || a.username}
                </bdi>
              </label>
            ))}
          </div>
          <div className="actions">
            <button
              className="primary"
              disabled={props.busy || !text.trim() || chosen.length === 0}
              onClick={() =>
                props.run(async () => {
                  const post = await ZernioService.Draft(text, chosen)
                  setDrafts([post, ...drafts.filter((d) => d._id !== post._id)])
                  setText('')
                })
              }
            >
              <Icon name="plus" />
              {t.papers.saveDraft}
            </button>
          </div>
        </>
      )}

      {drafts.length > 0 && (
        <>
          <h3>{t.papers.drafts}</h3>
          {drafts.map((d) => (
            <div key={d._id} className="paper-row">
              <p className="grow">{d.content}</p>
              <label className="field">
                {t.papers.postWhen}
                <input type="datetime-local" value={when[d._id] ?? ''} onChange={(e) => setWhen({ ...when, [d._id]: e.target.value })} />
              </label>
              <button
                className="secondary"
                disabled={props.busy || !when[d._id]}
                onClick={() =>
                  props.run(async () => {
                    const post = await ZernioService.Approve(d._id, when[d._id])
                    setDrafts(drafts.filter((x) => x._id !== d._id))
                    setDone([post, ...done])
                  })
                }
              >
                <Icon name="check" />
                {t.papers.approvePost}
              </button>
            </div>
          ))}
        </>
      )}
      {done.map((d) => (
        <p key={d._id} className="muted small">
          {t.papers.scheduledFor} <bdi>{new Date(d.scheduledFor ?? '').toLocaleString()}</bdi> · <bdi>{d.content}</bdi>
        </p>
      ))}
    </section>
  )
}
