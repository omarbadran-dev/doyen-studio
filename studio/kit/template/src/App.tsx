import { lazy, Suspense } from 'react';

// Click-to-comment toolbar for the coding agent. Development only: never in the built site.
const Feedback = import.meta.env.DEV
  ? lazy(() => import('agentation').then((m) => ({ default: m.Agentation })))
  : null;

// Inside Doyen Studio's build preview, "Send" hands the notes to Studio, which
// keeps them and passes them to the chat. Outside it, the endpoint below is used.
const inStudio = window.parent !== window;
const toStudio = inStudio
  ? (output: string) => window.parent.postMessage({ type: 'doyen-notes', output }, '*')
  : undefined;

export default function App() {
  return (
    <>
      <main className="mx-auto max-w-3xl px-6 py-24">
        <h1 className="text-4xl font-bold">الموقع جاهز يتبني</h1>
        <p className="mt-4 text-lg">ابدأ من الملف src/App.tsx</p>
      </main>
      {Feedback && (
        <Suspense>
          <Feedback endpoint="http://localhost:4747" onSubmit={toStudio} />
        </Suspense>
      )}
    </>
  );
}
