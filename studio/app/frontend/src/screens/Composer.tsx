// The box a message is written in: files, the microphone, the model, and Run or Pause.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ChatService, FileService, VoiceService, type Chat } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { draftOf, setDraft, useDraft } from '../chats'
import { record } from '../mic'
import { useSettings } from '../settings'
import { Icon } from '../ui/icons'

export default function Composer({ chat, onError }: { chat: Chat; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const draft = useDraft(chat.id)
  const [picking, setPicking] = useState(false)
  const [stopRecording, setStopRecording] = useState<{ stop: () => Promise<string> } | null>(null)
  const [writing, setWriting] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const busy = chat.state === 'working' || chat.state === 'waiting'
  const ready = chat.state === 'ready' && !chat.checking && (draft.text.trim() !== '' || draft.files.length > 0)

  // The box grows with its text up to the CSS max-height; WebKit has no field-sizing yet.
  useEffect(() => {
    const el = box.current
    if (!el || CSS.supports('field-sizing', 'content')) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [draft.text])

  useEffect(() => {
    box.current?.focus()
    setPicking(false)
  }, [chat.id])

  async function send(event?: FormEvent) {
    event?.preventDefault()
    if (!ready) return
    const sent = draftOf(chat.id)
    setDraft(chat.id, { text: '', files: [] })
    setPicking(false)
    try {
      await ChatService.Send(chat.id, sent.text, sent.files)
    } catch (error) {
      setDraft(chat.id, sent) // nothing was sent, so nothing is lost
      onError(error)
    }
  }

  function keys(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    send()
  }

  async function talk() {
    try {
      if (!stopRecording) {
        const voice = await VoiceService.Status()
        if (!voice.program || !voice.model) throw new Error(t.chat.micMissing(voice.folder))
        setStopRecording({
          stop: await record().catch(() => {
            throw new Error(t.chat.micDenied)
          }),
        })
        return
      }
      setStopRecording(null)
      setWriting(true)
      const words = await VoiceService.Transcribe(await stopRecording.stop())
      const typed = draftOf(chat.id).text
      if (words) setDraft(chat.id, { text: typed ? `${typed} ${words}` : words })
      box.current?.focus()
    } catch (error) {
      onError(error)
    } finally {
      setWriting(false)
    }
  }

  function pick(file: string) {
    const files = draftOf(chat.id).files
    setDraft(chat.id, { files: files.includes(file) ? files.filter((f) => f !== file) : [...files, file].slice(0, 10) })
  }

  return (
    <form className="composer" onSubmit={send}>
      {picking && <FilePicker chosen={draft.files} onPick={pick} onClose={() => setPicking(false)} />}
      <div className="composer-box">
        {draft.files.length > 0 && (
          <ul className="attached">
            {draft.files.map((file) => (
              <li key={file}>
                <bdi dir="ltr">{file}</bdi>
                <button type="button" aria-label={t.chat.detach(file)} onClick={() => pick(file)}>
                  <Icon name="close" size={12} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <textarea
          ref={box}
          dir="auto"
          rows={1}
          value={draft.text}
          placeholder={chat.chatOnly ? t.chat.placeholderOnly : t.chat.placeholder}
          aria-label={t.chat.message}
          onChange={(event) => setDraft(chat.id, { text: event.target.value })}
          onKeyDown={keys}
        />
        <div className="composer-row">
          <button
            type="button"
            className="icon-button"
            aria-label={t.chat.attach}
            title={t.chat.attach}
            aria-pressed={picking}
            onClick={() => setPicking(!picking)}
          >
            <Icon name="clip" />
          </button>
          <button
            type="button"
            className={`icon-button ${stopRecording ? 'recording' : ''}`}
            aria-label={stopRecording ? t.chat.micStop : t.chat.mic}
            title={stopRecording ? t.chat.micStop : t.chat.mic}
            aria-pressed={stopRecording !== null}
            disabled={writing}
            onClick={talk}
          >
            <Icon name="mic" />
          </button>
          {writing && <span className="muted small">{t.chat.transcribing}</span>}
          <span className="grow" />
          <ModelPicker chat={chat} onError={onError} />
          {busy ? (
            <button type="button" className="primary pause" onClick={() => ChatService.Stop(chat.id).catch(onError)}>
              <Icon name="pause" size={16} />
              {t.chat.pause}
            </button>
          ) : (
            <button type="submit" className="primary" disabled={!ready}>
              <Icon name="play" size={16} />
              {t.chat.run}
            </button>
          )}
        </div>
      </div>
    </form>
  )
}

/** Which model answers next. "Auto" lets Studio pick for each message. */
function ModelPicker({ chat, onError }: { chat: Chat; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const models = chat.models ?? []
  if (!chat.canRoute && models.length === 0) return null
  const value = chat.auto ? 'auto' : chat.model
  const label = (id: string) => models.find((model) => model.id === id)?.label ?? id
  return (
    <select
      className="model-picker"
      aria-label={t.chat.model}
      title={t.chat.model}
      value={value}
      disabled={chat.state === 'connecting'}
      onChange={(event) => ChatService.SetModel(chat.id, event.target.value).catch(onError)}
    >
      {chat.canRoute && <option value="auto">{t.chat.auto(label(chat.model))}</option>}
      {!chat.canRoute && !models.some((model) => model.id === value) && (
        <option value={value} disabled>
          {t.chat.aiPicks}
        </option>
      )}
      {models.map((model) => (
        <option key={model.id} value={model.id}>
          {model.label}
        </option>
      ))}
    </select>
  )
}

/** The project's files, to attach to the message. */
function FilePicker({ chosen, onPick, onClose }: { chosen: string[]; onPick: (file: string) => void; onClose: () => void }) {
  const { t } = useSettings()
  const [files, setFiles] = useState<string[] | null>(null)
  const [find, setFind] = useState('')

  useEffect(() => {
    FileService.List().then(
      (list) => setFiles((list ?? []).filter((entry) => !entry.dir).map((entry) => entry.path)),
      () => setFiles([]),
    )
  }, [])

  const shown = (files ?? []).filter((file) => file.toLowerCase().includes(find.toLowerCase())).slice(0, 80)
  return (
    <div className="picker" role="dialog" aria-label={t.chat.attach} onKeyDown={(event) => event.key === 'Escape' && onClose()}>
      <input
        autoFocus
        value={find}
        placeholder={t.chat.attachFind}
        aria-label={t.chat.attachFind}
        onChange={(event) => setFind(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault() // not the message's Enter
          if (shown[0]) onPick(shown[0])
        }}
      />
      <ul>
        {shown.map((file) => (
          <li key={file}>
            <button type="button" aria-pressed={chosen.includes(file)} onClick={() => onPick(file)}>
              <Icon name={chosen.includes(file) ? 'check' : 'files'} size={14} />
              <bdi dir="ltr">{file}</bdi>
            </button>
          </li>
        ))}
        {files && shown.length === 0 && <li className="muted small">{t.chat.noFiles}</li>}
      </ul>
    </div>
  )
}
