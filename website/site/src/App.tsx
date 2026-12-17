import { lazy, Suspense, useEffect, useRef } from 'react';
import { copy, type Lang } from './content';
import { Download, End, Faq, Film, Footer, Gather, Header, Hero, Inside, Make, Noise, Open, useOS, Verbs } from './sections';

// Click-to-comment toolbar for the coding agent. Development only: never in the built site.
const Feedback = import.meta.env.DEV ? lazy(() => import('agentation').then((m) => ({ default: m.Agentation }))) : null;

export default function App({ lang }: { lang: Lang }) {
  const t = copy[lang];
  const os = useOS();
  const field = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    // The motion and the 3D load after the page has drawn its words.
    let stop: (() => void) | undefined;
    let cancelled = false;
    const go = () =>
      import('./story').then(({ startStory }) => {
        if (!cancelled && field.current) stop = startStory(field.current);
      });
    const idle = (window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(go, { timeout: 600 });
    else setTimeout(go, 120);
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  // Inside Doyen Studio's build preview, "Send" hands the notes to Studio, which keeps them and
  // passes them to the chat.
  const inStudio = typeof window !== 'undefined' && window.parent !== window;
  const toStudio = inStudio ? (output: string) => window.parent.postMessage({ type: 'doyen-notes', output }, '*') : undefined;

  return (
    <>
      <div className="paper" aria-hidden="true" />
      <canvas ref={field} className="field" aria-hidden="true" />
      <Header t={t} />
      <main>
        <Hero t={t} os={os} />
        <Noise t={t} />
        <Gather t={t} />
        <Verbs t={t} />
        <Make t={t} />
        <Inside t={t} />
        <Film t={t} />
        <Open t={t} />
        <Faq lang={lang} />
        <Download t={t} os={os} lang={lang} />
        <End t={t} />
      </main>
      <Footer t={t} />
      {Feedback && (
        <Suspense>
          <Feedback endpoint="http://localhost:4747" onSubmit={toStudio} />
        </Suspense>
      )}
    </>
  );
}
