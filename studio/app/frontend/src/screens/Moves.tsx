// The small moves (#128): each one shown live here, and all of them added to the
// project's site as one file. Studio shows the same file the site gets.
import { Clipboard } from '@wailsio/runtime'
import { useEffect, useState, type ReactNode } from 'react'
import { ComponentService, type Added, type Site } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import {
  AvatarGroup,
  CardStack,
  CheckboxDraw,
  ClearableInput,
  Confetti,
  DropdownMorph,
  IconSwap,
  LearnMore,
  LikeButton,
  NumberPop,
  OrganicShimmer,
  PlusReveal,
  Shake,
  ShimmerText,
  Skeleton,
  SuccessCheck,
  TextReveal,
  TextSwap,
  Tilt,
  Toast,
} from '../kit3d/moves'
import { useSettings } from '../settings'
import { Icon } from '../ui/icons'

function NumberDemo() {
  const [n, setN] = useState(1280)
  return (
    <button className="secondary move-demo-button" onClick={() => setN(n + 17)}>
      <NumberPop value={n} />
    </button>
  )
}
function TextDemo() {
  const { t } = useSettings()
  const [i, setI] = useState(0)
  const words = t.moves.swapWords
  return (
    <button className="secondary move-demo-button" onClick={() => setI((i + 1) % words.length)}>
      <TextSwap text={words[i]} />
    </button>
  )
}
function CheckDemo() {
  const [k, setK] = useState(0)
  return (
    <button className="ghost move-demo-button" onClick={() => setK(k + 1)}>
      <SuccessCheck key={k} size={52} />
    </button>
  )
}
function ShakeDemo() {
  const { t } = useSettings()
  const [times, setTimes] = useState(0)
  return (
    <Shake times={times}>
      <button className="secondary move-demo-button" onClick={() => setTimes(times + 1)}>
        {t.moves.wrong}
      </button>
    </Shake>
  )
}
function BoxDemo() {
  const { t } = useSettings()
  const [on, setOn] = useState(false)
  return (
    <CheckboxDraw checked={on} onChange={setOn}>
      {t.moves.agree}
    </CheckboxDraw>
  )
}
function ShimmerDemo() {
  const { t } = useSettings()
  return <ShimmerText>{t.moves.thinking}</ShimmerText>
}
function SkeletonDemo() {
  const { t } = useSettings()
  const [loading, setLoading] = useState(true)
  return (
    <button className="ghost move-demo-button wide" onClick={() => setLoading(!loading)}>
      <Skeleton loading={loading} height={44}>
        <span className="move-loaded">{t.moves.loaded}</span>
      </Skeleton>
    </button>
  )
}
function IconDemo() {
  const { t } = useSettings()
  const [open, setOpen] = useState(false)
  return (
    <button className="secondary move-demo-button" aria-label={t.moves.menu} aria-expanded={open} onClick={() => setOpen(!open)}>
      <IconSwap showing={open ? 'on' : 'off'} on={<Icon name="close" size={20} />} off={<Icon name="dots" size={20} />} />
    </button>
  )
}
function LikeDemo() {
  const { t } = useSettings()
  const [liked, setLiked] = useState(false)
  return (
    <span className="move-like">
      <LikeButton liked={liked} onChange={setLiked} label={t.moves.like} />
    </span>
  )
}
function TiltDemo() {
  const { t } = useSettings()
  return (
    <Tilt style={{ width: '100%' }}>
      <div className="move-tilt-card">{t.moves.tiltCard}</div>
    </Tilt>
  )
}

function ConfettiDemo() {
  const { t } = useSettings()
  const [times, setTimes] = useState(0)
  return (
    <Confetti times={times}>
      <button className="primary" onClick={() => setTimes(times + 1)}>
        {t.moves.order}
      </button>
    </Confetti>
  )
}
function PlusDemo() {
  const { t } = useSettings()
  const [open, setOpen] = useState(false)
  return (
    <PlusReveal open={open} onChange={setOpen} label={t.moves.plus}>
      <div className="move-panel">{t.moves.panel}</div>
    </PlusReveal>
  )
}
function AvatarsDemo() {
  return <AvatarGroup people={[{ name: 'Omar' }, { name: 'Laila' }, { name: 'Karim' }, { name: 'Nour' }]} />
}
function StackDemo() {
  return (
    <CardStack>
      <div className="move-card">3</div>
      <div className="move-card">2</div>
      <div className="move-card">1</div>
    </CardStack>
  )
}
function ClearDemo() {
  const { t } = useSettings()
  const [value, setValue] = useState(t.moves.typed)
  return <ClearableInput value={value} onChange={setValue} label={t.moves.search} clearLabel={t.moves.clear} />
}
function RevealDemo() {
  const { t } = useSettings()
  const [k, setK] = useState(0)
  return (
    <button className="ghost move-demo-button" onClick={() => setK(k + 1)}>
      <TextReveal key={k} text={t.moves.revealLine} />
    </button>
  )
}
function OrganicDemo() {
  const { t } = useSettings()
  return (
    <OrganicShimmer style={{ width: '100%', padding: '26px 12px', textAlign: 'center' }}>
      <strong>{t.moves.hero}</strong>
    </OrganicShimmer>
  )
}
function DropDemo() {
  const { t } = useSettings()
  return (
    <DropdownMorph label={<span className="secondary move-drop-button">{t.moves.sort}</span>}>
      <ul className="move-menu">
        {t.moves.sortBy.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </DropdownMorph>
  )
}
function ToastDemo() {
  const { t } = useSettings()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const close = setTimeout(() => setOpen(false), 2400)
    return () => clearTimeout(close)
  }, [open])
  return (
    <>
      <button className="secondary move-demo-button" onClick={() => setOpen(true)}>
        {t.moves.save}
      </button>
      <Toast open={open}>
        <div className="move-toast">{t.moves.saved}</div>
      </Toast>
    </>
  )
}
function MoreDemo() {
  const { t } = useSettings()
  return (
    <LearnMore href="#">
      <span onClick={(e) => e.preventDefault()}>{t.moves.more}</span>
    </LearnMore>
  )
}

const MOVES: Piece[] = [
  { id: 'NumberPop', usage: '<NumberPop value={count} />', Demo: NumberDemo },
  { id: 'TextSwap', usage: "<TextSwap text={sent ? 'Sent' : 'Send'} />", Demo: TextDemo },
  { id: 'SuccessCheck', usage: '<SuccessCheck size={56} label="Done" />', Demo: CheckDemo },
  { id: 'Shake', usage: '<Shake times={wrongTries}>{field}</Shake>', Demo: ShakeDemo },
  { id: 'CheckboxDraw', usage: '<CheckboxDraw checked={on} onChange={setOn}>I agree</CheckboxDraw>', Demo: BoxDemo },
  { id: 'ShimmerText', usage: '<ShimmerText>Thinking…</ShimmerText>', Demo: ShimmerDemo },
  { id: 'Skeleton', usage: '<Skeleton loading={loading} height={120}>{content}</Skeleton>', Demo: SkeletonDemo },
  { id: 'IconSwap', usage: "<IconSwap showing={open ? 'on' : 'off'} on={<X />} off={<Menu />} />", Demo: IconDemo },
  { id: 'LikeButton', usage: '<LikeButton liked={liked} onChange={setLiked} />', Demo: LikeDemo },
  { id: 'Tilt', usage: '<Tilt max={8}>{card}</Tilt>', Demo: TiltDemo },
  { id: 'Confetti', usage: '<Confetti times={orders}>{button}</Confetti>', Demo: ConfettiDemo },
  { id: 'PlusReveal', usage: '<PlusReveal open={open} onChange={setOpen} label="Add">{panel}</PlusReveal>', Demo: PlusDemo },
  { id: 'AvatarGroup', usage: "<AvatarGroup people={[{ name: 'Omar', picture: '/omar.jpg' }]} />", Demo: AvatarsDemo },
  { id: 'CardStack', usage: '<CardStack>{cards}</CardStack>', Demo: StackDemo },
  { id: 'ClearableInput', usage: '<ClearableInput value={q} onChange={setQ} label="Search" />', Demo: ClearDemo },
  { id: 'TextReveal', usage: '<TextReveal text="Made for the way you work" />', Demo: RevealDemo },
  { id: 'OrganicShimmer', usage: '<OrganicShimmer>{hero}</OrganicShimmer>', Demo: OrganicDemo },
  { id: 'DropdownMorph', usage: '<DropdownMorph label="Sort">{menu}</DropdownMorph>', Demo: DropDemo },
  { id: 'Toast', usage: '<Toast open={saved}>Saved</Toast>', Demo: ToastDemo },
  { id: 'LearnMore', usage: '<LearnMore href="/about">Learn more</LearnMore>', Demo: MoreDemo },
]

export type Piece = { id: string; usage: string; Demo: () => ReactNode }

/** One kit file of many small parts: each part shown live, all added to the site at once. */
export function PieceList(props: { piece: string; title: string; hint: string; add: string; uses: Record<string, string>; items: Piece[]; site: Site | null; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [added, setAdded] = useState<Added | null>(null)
  const add = () => ComponentService.Add(props.piece).then(setAdded, props.onError)
  return (
    <section className="moves">
      <div className="moves-head">
        <div>
          <h3>{props.title}</h3>
          <p className="muted">{props.hint}</p>
        </div>
        <button className="primary" disabled={!props.site?.react} onClick={add}>
          {props.add}
        </button>
      </div>
      {added && (
        <p className="moves-added" role="status">
          {added.written?.length ? t.pieces.written(added.written.length) : t.pieces.already}
          {added.kept?.length ? ` ${t.pieces.kept(added.kept.join(', '))}` : ''}
        </p>
      )}
      <ul className="moves-list">
        {props.items.map(({ id, usage, Demo }) => (
          <li key={id} className="move">
            <div className="move-stage">
              <Demo />
            </div>
            <h4 dir="ltr">{id}</h4>
            <p className="muted small">{props.uses[id]}</p>
            {added && <MoveCode code={`import { ${id} } from '${added.module}'\n\n${usage}`} />}
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Moves({ site, onError }: { site: Site | null; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  return <PieceList piece="moves" title={t.moves.title} hint={t.moves.hint} add={t.moves.add} uses={t.moves.uses} items={MOVES} site={site} onError={onError} />
}

function MoveCode({ code }: { code: string }) {
  const { t } = useSettings()
  const [copied, setCopied] = useState(false)
  return (
    <button
      className={`move-code ${copied ? 'copied' : ''}`}
      dir="ltr"
      title={t.pieces.copy}
      onClick={() =>
        Clipboard.SetText(code).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        })
      }
    >
      <pre>{code}</pre>
      <span>{copied ? t.pieces.copied : t.pieces.copy}</span>
    </button>
  )
}
