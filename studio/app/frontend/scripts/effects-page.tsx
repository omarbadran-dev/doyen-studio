// The page the phone check runs: each site effect once, with ordinary text around it.
import { createRoot } from 'react-dom/client'
import { CursorReveal, GrainDissolve, ParticleText, useColorFlood } from '../src/kit3d/effects'
const photo = (a: string, b: string) => ({ height: 300, background: `linear-gradient(135deg, ${a}, ${b})`, borderRadius: 16 })
function Page() {
  const flood = useColorFlood()
  return (
    <main style={{ font: '16px/1.6 system-ui', padding: 16, color: '#222' }}>
      <ParticleText text="Doyen salon" height={120} />
      <p>{'Some ordinary words for the page. '.repeat(30)}</p>
      <button id="flood" style={{ padding: 16 }} onClick={(e) => flood(e, '#c8391a', () => (document.title = 'next'))}>Next</button>
      <p>{'More words to scroll past. '.repeat(80)}</p>
      <GrainDissolve><div id="grain" style={photo('#c8391a', '#e9a23b')} /></GrainDissolve>
      <p>{'Words between. '.repeat(40)}</p>
      <div id="reveal"><CursorReveal under={<div style={photo('#1a6bc8', '#3be9c9')} />}><div style={photo('#f3ede4', '#e6dccb')} /></CursorReveal></div>
      <p>{'The end. '.repeat(40)}</p>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Page />)
