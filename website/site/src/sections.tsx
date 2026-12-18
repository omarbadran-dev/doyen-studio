// The page's sections, in the film's order. Each one renders its finished state, so the words are
// there with no script; story.ts adds the motion on top.
import { useEffect, useState } from 'react';
import type { Copy, Lang } from './content';
import { REPO, RELEASES, INSTALLERS, faq, terminals } from './content';
import { marks } from './marks';

const GitHubMark = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path
      fill="currentColor"
      d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8.1 3.2.8.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1.1.9 2.2v3.3c0 .3.1.7.8.6A12 12 0 0 0 12 .3"
    />
  </svg>
);

export type OS = 'Windows' | 'macOS' | 'Linux' | '';

export function useOS(): OS {
  const [os, setOS] = useState<OS>('');
  useEffect(() => {
    const p = `${navigator.userAgent} ${(navigator as { userAgentData?: { platform?: string } }).userAgentData?.platform ?? ''}`;
    if (/android|iphone|ipad/i.test(p)) return;
    setOS(/win/i.test(p) ? 'Windows' : /mac/i.test(p) ? 'macOS' : /linux|x11/i.test(p) ? 'Linux' : '');
  }, []);
  return os;
}

export function Header({ t }: { t: Copy }) {
  return (
    <header className="top">
      <a className="brand" href="#hero" aria-label="Doyen Studio">
        <img src="/media/wordmark.png" alt="doyen" width={74} height={29} />
        <em>Studio</em>
      </a>
      <nav aria-label="Sections">
        <a href="#film">{t.nav.film}</a>
        <a href="#inside">{t.nav.inside}</a>
        <a href="#open">{t.nav.open}</a>
        <a href="#faq">{t.nav.faq}</a>
        <a href="#download">{t.nav.download}</a>
      </nav>
      <div className="top-end">
        <a className="lang" href={t.nav.otherHref} hrefLang={t.dir === 'ltr' ? 'ar' : 'en'}>
          {t.nav.other}
        </a>
        <a className="icon-link" href={REPO} aria-label="GitHub">
          <GitHubMark />
        </a>
      </div>
    </header>
  );
}

export function Hero({ t, os }: { t: Copy; os: OS }) {
  return (
    <section id="hero" className="hero" aria-labelledby="hero-title">
      <div className="hero-eye-space" aria-hidden="true" />
      <p className="kicker" data-rise>
        {t.hero.beta}
      </p>
      <h1 id="hero-title" className="display">
        {t.hero.title.map((line) => (
          <span key={line} className="line">
            <span data-line>{line}</span>
          </span>
        ))}
      </h1>
      <p className="lead" data-rise>
        {t.hero.lead}
      </p>
      <div className="actions" data-rise>
        <a className="button primary" href="#download" data-magnet>
          {os ? t.hero.download(os) : t.download.title}
        </a>
        <a className="button" href={REPO} data-magnet>
          <GitHubMark /> {t.hero.github}
        </a>
      </div>
      <span className="scroll-cue" aria-hidden="true">
        {t.hero.scroll}
      </span>
    </section>
  );
}

export function Noise({ t }: { t: Copy }) {
  // where each window and toast lands, in % of the stage
  const spots = [
    [8, 14, -4],
    [56, 8, 3],
    [30, 46, -2],
    [64, 52, 5],
    [4, 62, 2],
  ];
  const toastSpots = [
    [40, 4],
    [72, 34],
    [14, 38],
    [48, 80],
    [78, 72],
  ];
  return (
    <section id="noise" className="noise" aria-label={t.noise.b}>
      <div className="pin">
        <div className="noise-stage" aria-hidden="true">
          {t.noise.windows.map((w, i) => (
            <div key={w.app} className="win" data-win style={{ left: `${spots[i][0]}%`, top: `${spots[i][1]}%`, rotate: `${spots[i][2]}deg` }}>
              <div className="win-bar">
                <i />
                <i />
                <i />
                <b>{w.app}</b>
              </div>
              <code>{w.line}</code>
              <div className="win-lines">
                <span style={{ width: '72%' }} />
                <span style={{ width: '48%' }} />
                <span style={{ width: '60%' }} />
              </div>
            </div>
          ))}
          {t.noise.toasts.map((toast, i) => (
            <span key={toast} className="toast" data-toast style={{ left: `${toastSpots[i][0]}%`, top: `${toastSpots[i][1]}%` }}>
              {toast}
            </span>
          ))}
        </div>
        <div className="noise-lines">
          <p className="say" data-say="a">
            {t.noise.a}
          </p>
          <p className="say loud" data-say="b">
            {t.noise.b}
          </p>
          <p className="say calm" data-say="c">
            {t.noise.c}
          </p>
        </div>
      </div>
    </section>
  );
}

export function Gather({ t }: { t: Copy }) {
  return (
    <section id="gather" className="gather" aria-labelledby="gather-title">
      <div className="pin">
        <h2 id="gather-title" className="title" data-rise>
          {t.gather.title}
        </h2>
        <div className="orbit" aria-hidden="true">
          {marks.map((m, i) => (
            <div key={m.key} className="arm" data-arm style={{ ['--a' as string]: `${(360 / marks.length) * i}deg` }}>
              <div className="tile" data-tile title={m.name}>
                <svg viewBox="0 0 24 24">
                  <path d={m.d} />
                </svg>
              </div>
            </div>
          ))}
          <span className="pulse" data-pulse />
          <span className="pulse" data-pulse />
        </div>
        <div className="gather-foot">
          <p className="lead" data-rise>
            {t.gather.lead}
          </p>
          <dl className="ways">
            {t.gather.rows.map(([k, v]) => (
              <div key={k} data-rise>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

export function Verbs({ t }: { t: Copy }) {
  return (
    <section id="verbs" className="verbs" aria-label={t.verbs.map((v) => v.word).join(' ')}>
      <div className="pin">
        {t.verbs.map((v, i) => (
          <div key={v.word} className="verb" data-verb={i}>
            <h2 className="display">{v.word}</h2>
            <p className="lead">{v.line}</p>
          </div>
        ))}
        <ol className="verb-dots" aria-hidden="true">
          {t.verbs.map((v, i) => (
            <li key={v.word} data-verb-dot={i} />
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Make({ t }: { t: Copy }) {
  const s = t.make.site;
  return (
    <section id="make" className="make" aria-labelledby="make-title">
      <div className="pin">
        <div className="make-text">
          <p className="kicker" id="make-title">
            {t.make.kicker}
          </p>
          <p className="brief" data-brief>
            {t.make.brief}
          </p>
          <ol className="steps">
            {t.make.steps.map((step, i) => (
              <li key={step} data-step={i}>
                {step}
              </li>
            ))}
          </ol>
        </div>
        <div className="make-stage" aria-hidden="true">
          <svg className="blueprint" viewBox="0 0 400 300" data-blueprint>
            <rect x="10" y="10" width="380" height="280" rx="10" />
            <path d="M30 34h80M290 34h34M334 34h36" />
            <path d="M60 240V140a60 60 0 0 1 120 0v100Z" />
            <circle cx="120" cy="140" r="60" strokeDasharray="3 6" />
            <path d="M210 110h150M210 140h110M210 200h80" />
            <rect x="210" y="220" width="96" height="26" rx="13" />
          </svg>
          <div className="layers">
            <div className="layer l1" data-layer>
              <span />
            </div>
            <div className="layer l2" data-layer>
              <span />
            </div>
            <div className="layer l3" data-layer>
              <span />
            </div>
          </div>
          <div className="site" data-site>
            <div className="site-nav">
              <b>{s.name}</b>
              <span>{s.items.join('   ')}</span>
            </div>
            <div className="site-arch">
              <img src="/media/aurum-portrait.jpg" alt="" loading="lazy" decoding="async" />
            </div>
            <div className="site-copy">
              <strong>{s.name}</strong>
              <em>{s.tag}</em>
              <span className="site-visit">{s.visit}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Inside({ t }: { t: Copy }) {
  return (
    <section id="inside" className="inside" aria-labelledby="inside-title">
      <div className="pin">
        <div className="inside-head">
          <h2 id="inside-title" className="title">
            {t.inside.title}
          </h2>
          <p className="lead">{t.inside.lead}</p>
        </div>
        <ol className="screens" data-screens>
          {t.inside.shots.map((s, i) => (
            <li key={s.src} className="screen" data-screen style={{ ['--i' as string]: i }}>
              <figure>
                <img src={s.src} alt={s.title} loading="lazy" decoding="async" width={1360} height={860} />
                <figcaption>
                  <b>{s.title}</b>
                  <span>{s.text}</span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ol>
        <ol className="index" data-index aria-hidden="true">
          {t.inside.shots.map((s) => (
            <li key={s.src}>
              <b>{s.title}</b>
              <span>{s.text}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Film({ t }: { t: Copy }) {
  const [playing, setPlaying] = useState(false);
  return (
    <section id="film" className="film" aria-labelledby="film-title">
      <h2 id="film-title" className="title" data-rise>
        {t.film.title}
      </h2>
      <p className="lead" data-rise>
        {t.film.lead}
      </p>
      <div className="film-frame" data-rise>
        {playing ? (
          <video src="/media/doyen-film.mp4" poster="/media/film-poster.jpg" controls autoPlay playsInline />
        ) : (
          <button type="button" className="film-play" onClick={() => setPlaying(true)}>
            <img src="/media/film-poster.jpg" alt="" loading="lazy" decoding="async" />
            <span className="play-dot" aria-hidden="true" />
            <span className="sr">{t.film.play}</span>
          </button>
        )}
      </div>
    </section>
  );
}

export function Open({ t }: { t: Copy }) {
  return (
    <section id="open" className="open" aria-labelledby="open-title">
      <h2 id="open-title" className="title" data-rise>
        {t.open.title}
      </h2>
      <p className="lead" data-rise>
        {t.open.lead}{' '}
        <a href={REPO}>github.com/omarbadran-dev/doyen-studio</a>
      </p>
      <div className="points">
        {t.open.points.map(([k, v]) => (
          <div key={k} className="point" data-rise>
            <h3>{k}</h3>
            <p>{v}</p>
          </div>
        ))}
      </div>
      <div className="build" data-rise>
        <p className="kicker">{t.open.build}</p>
        <pre dir="ltr">
          <code>{`git clone ${REPO}.git
cd doyen-studio/studio/app && wails3 build`}</code>
        </pre>
        <p className="fine">{t.open.buildNote}</p>
      </div>
    </section>
  );
}

function Command({ cmd, script, t }: { cmd: string; script: string; t: Copy }) {
  const [done, setDone] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(cmd).then(() => {
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    });
  };
  return (
    <div className="cmd" dir="ltr">
      <code>{cmd}</code>
      <button type="button" onClick={copy} aria-live="polite">
        {done ? t.download.copied : t.download.copy}
      </button>
      <a href={script} className="read" dir={t.dir}>
        {t.download.read}
      </a>
    </div>
  );
}

export function Download({ t, os, lang }: { t: Copy; os: OS; lang: Lang }) {
  const order: OS[] = ['Windows', 'macOS', 'Linux'];
  const tm = terminals[lang];
  return (
    <section id="download" className="download" aria-labelledby="download-title">
      <h2 id="download-title" className="title" data-rise>
        {t.download.title}
      </h2>
      <p className="lead" data-rise>
        {t.download.lead}
      </p>
      <ul className="rows">
        {t.download.rows.map((r, i) => (
          <li key={r.os} className={order[i] === os ? 'row yours' : 'row'} data-rise>
            <h3>{r.os}</h3>
            <a className={order[i] === os ? 'button primary' : 'button'} href={INSTALLERS[i]} download data-magnet>
              {t.download.get}
            </a>
            <p className="file">{r.file}</p>
            <p className="note">{r.note}</p>
            <p className="via">
              {t.download.terminal}: <b>{tm[i].shell}</b>
            </p>
            <Command cmd={tm[i].cmd} script={tm[i].script} t={t} />
            {tm[i].note && <p className="note">{tm[i].note}</p>}
          </li>
        ))}
      </ul>
      <a className="all" href={RELEASES}>
        {t.download.all}
      </a>
    </section>
  );
}

export function Faq({ lang }: { lang: Lang }) {
  const q = faq[lang];
  return (
    <section id="faq" className="faq" aria-labelledby="faq-title">
      <h2 id="faq-title" className="title" data-rise>
        {q.title}
      </h2>
      <div className="qa">
        {q.items.map(([question, answer]) => (
          <details key={question} data-rise>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function End({ t }: { t: Copy }) {
  return (
    <section id="end" className="end" aria-label="Doyen Studio">
      <div className="end-eye-space" aria-hidden="true" />
      <img className="wordmark" src="/media/wordmark.png" alt="doyen Studio" data-wordmark width={370} height={143} />
      <p className="end-line" data-rise>
        {t.end.line}
      </p>
    </section>
  );
}

export function Footer({ t }: { t: Copy }) {
  return (
    <footer className="foot">
      <span>{t.footer.made}</span>
      <a href={`${REPO}/blob/main/LICENSE`}>{t.footer.license}</a>
      <a href={REPO}>GitHub</a>
      <span className="muted">{t.footer.marks}</span>
    </footer>
  );
}
