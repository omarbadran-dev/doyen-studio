// Doyen site effects: bigger moments for a page, to use sparingly.
// MIT licence, part of Doyen.
//
// Each effect keeps the real content in the page for screen readers and search,
// runs only while it is on screen, and stops once it is done. Visitors who asked
// their system for less motion get the finished page straight away. They need
// React and nothing else. docs/site-effects.md has what each one weighs and how
// it ran on a slow phone.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
const CSS = `
.de-flood { position: fixed; inset: 0; z-index: 2147483000; pointer-events: none; clip-path: circle(0 at var(--x) var(--y)); animation: de-flood .65s cubic-bezier(.7,0,.3,1) forwards; }
@keyframes de-flood { to { clip-path: circle(150vmax at var(--x) var(--y)); } }
.de-flood.de-flood-out { clip-path: none; animation: de-fade .45s ease-out forwards; }
@keyframes de-fade { to { opacity: 0; } }
.de-grain-svg { position: absolute; width: 0; height: 0; }
.de-reveal { position: relative; overflow: hidden; touch-action: pan-y; }
.de-reveal-under { position: absolute; inset: 0; }
.de-reveal-over { position: relative; }
.de-particles { position: relative; }
.de-particles canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.de-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) {
  .de-flood { clip-path: none; animation: de-fade .2s reverse both; }
  .de-flood.de-flood-out { animation: de-fade .2s forwards; }
}
`;
function addStyles() {
    if (typeof document === 'undefined' || document.getElementById('doyen-effects'))
        return;
    const style = document.createElement('style');
    style.id = 'doyen-effects';
    style.textContent = CSS;
    document.head.appendChild(style);
}
const asksForStillness = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Calls start once the element first comes on screen. */
function useOnceOnScreen(ref, start, ready = true) {
    useEffect(() => {
        const element = ref.current;
        if (!element || !ready)
            return;
        let stop;
        const watcher = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting)
                return;
            watcher.disconnect();
            stop = start();
        });
        watcher.observe(element);
        return () => {
            watcher.disconnect();
            stop?.();
        };
        // start is read once, when the element first shows
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ref, ready]);
}
/**
 * Fills the screen with a colour that grows from where the visitor clicked, then
 * calls then (to change page) and fades away. Keyboard clicks grow from the middle.
 *
 *   const flood = useColorFlood()
 *   <a href="/menu" onClick={(e) => { e.preventDefault(); flood(e, '#c8391a', () => navigate('/menu')) }}>
 */
export function useColorFlood() {
    useEffect(addStyles, []);
    return (from, color, then) => {
        addStyles();
        const layer = document.createElement('div');
        layer.className = 'de-flood';
        layer.setAttribute('aria-hidden', 'true');
        layer.style.background = color;
        const fromKeyboard = !from || (from.clientX === 0 && from.clientY === 0);
        layer.style.setProperty('--x', `${fromKeyboard ? innerWidth / 2 : from.clientX}px`);
        layer.style.setProperty('--y', `${fromKeyboard ? innerHeight / 2 : from.clientY}px`);
        document.body.appendChild(layer);
        let covered = false;
        const cover = () => {
            if (covered)
                return;
            covered = true;
            then?.();
            layer.classList.add('de-flood-out');
            layer.addEventListener('animationend', () => layer.remove(), { once: true });
            setTimeout(() => layer.remove(), 900); // in case animations are switched off
        };
        layer.addEventListener('animationend', cover, { once: true });
        setTimeout(cover, 1000);
    };
}
/**
 * Shows its content by dissolving it in through fine grain, once, when it first
 * comes on screen. grain is the size of the specks: 0.9 is fine sand, 0.02 is
 * large blots. Without JavaScript the content simply shows.
 */
export function GrainDissolve({ children, duration = 1200, grain = 0.9, className, style }) {
    const id = `de-grain-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    const box = useRef(null);
    const alpha = useRef(null);
    const [state, setState] = useState('shown');
    const [armed, setArmed] = useState(false);
    useLayoutEffect(() => {
        addStyles();
        if (asksForStillness())
            return;
        setState('hidden');
        setArmed(true);
    }, []);
    useOnceOnScreen(box, () => {
        setState('dissolving');
        const start = performance.now();
        let frame = 0;
        let flip = false;
        const step = (now) => {
            const t = Math.min(1, (now - start) / duration);
            const eased = t * t * (3 - 2 * t);
            // The grain's values sit between about 0.2 and 0.8, so this sweeps from
            // none of it shown to all of it across the whole time.
            alpha.current?.setAttribute('intercept', String(-8 + 7 * eased));
            // Safari and other WebKit browsers keep the old picture when only the
            // filter's inside changes, so the filter line changes too, each frame.
            if (box.current)
                box.current.style.filter = `url(#${id})${(flip = !flip) ? ' opacity(1)' : ''}`;
            if (t < 1)
                frame = requestAnimationFrame(step);
            else
                setState('shown');
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, armed);
    return (<div ref={box} className={className} style={{ ...style, filter: state === 'shown' ? undefined : `url(#${id})` }}>
      {state !== 'shown' && (<svg className="de-grain-svg" aria-hidden="true" focusable="false">
          <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency={grain} numOctaves={2} seed={7}/>
            <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0"/>
            <feComponentTransfer result="mask">
              <feFuncA ref={alpha} type="linear" slope="10" intercept="-8"/>
            </feComponentTransfer>
            <feComposite in="SourceGraphic" in2="mask" operator="in"/>
          </filter>
        </svg>)}
      {children}
    </div>);
}
/**
 * Wipes away its content under the pointer with a soft, trailing blob, showing
 * what is under it: put a photo or a second look in under. On a phone it
 * follows a finger dragged across it. under is decoration, so screen readers skip it.
 */
export function CursorReveal({ under, children, size = 130, className, style }) {
    const box = useRef(null);
    const over = useRef(null);
    useEffect(() => {
        addStyles();
        const element = box.current;
        const top = over.current;
        if (!element || !top)
            return;
        const trail = Array.from({ length: 6 }, () => ({ x: 0, y: 0, r: 0 }));
        let aim = { x: 0, y: 0, r: 0 };
        let frame = 0;
        const draw = () => {
            const holes = trail
                .filter((p) => p.r > 1)
                .map((p) => `radial-gradient(circle at ${p.x.toFixed(1)}px ${p.y.toFixed(1)}px, transparent ${(p.r * 0.55).toFixed(1)}px, #000 ${p.r.toFixed(1)}px)`);
            const mask = holes.length ? holes.join(', ') : 'none';
            top.style.maskImage = mask;
            top.style.webkitMaskImage = mask;
            top.style.maskComposite = 'intersect';
            top.style.setProperty('-webkit-mask-composite', 'source-in');
        };
        const step = () => {
            const still = asksForStillness();
            let moving = false;
            trail.forEach((p, i) => {
                const lead = i === 0 ? aim : trail[i - 1];
                const pull = still ? 1 : 0.35 - i * 0.03;
                const r = aim.r * (1 - i * 0.12);
                p.x += (lead.x - p.x) * pull;
                p.y += (lead.y - p.y) * pull;
                p.r += (r - p.r) * (still ? 1 : 0.2);
                if (Math.abs(lead.x - p.x) + Math.abs(lead.y - p.y) + Math.abs(r - p.r) > 0.5)
                    moving = true;
            });
            draw();
            frame = moving ? requestAnimationFrame(step) : 0;
        };
        const wake = () => {
            if (!frame)
                frame = requestAnimationFrame(step);
        };
        const move = (event) => {
            const at = element.getBoundingClientRect();
            const x = event.clientX - at.left;
            const y = event.clientY - at.top;
            if (aim.r === 0)
                trail.forEach((p) => Object.assign(p, { x, y }));
            aim = { x, y, r: size };
            wake();
        };
        const leave = () => {
            aim = { ...aim, r: 0 };
            wake();
        };
        element.addEventListener('pointermove', move);
        element.addEventListener('pointerdown', move);
        element.addEventListener('pointerleave', leave);
        element.addEventListener('pointercancel', leave);
        return () => {
            cancelAnimationFrame(frame);
            element.removeEventListener('pointermove', move);
            element.removeEventListener('pointerdown', move);
            element.removeEventListener('pointerleave', leave);
            element.removeEventListener('pointercancel', leave);
        };
    }, [size]);
    return (<div ref={box} className={`de-reveal ${className ?? ''}`} style={style}>
      <div className="de-reveal-under" aria-hidden="true">
        {under}
      </div>
      <div ref={over} className="de-reveal-over">
        {children}
      </div>
    </div>);
}
/**
 * A heading that gathers from scattered specks when it first comes on screen.
 * The words stay in the page as real text; the specks are only drawn. Works for
 * Arabic as well as English. gap is the space between specks in pixels.
 */
export function ParticleText({ text, height = 160, gap = 4, color, font, className, style }) {
    const box = useRef(null);
    const canvas = useRef(null);
    useEffect(addStyles, []);
    useOnceOnScreen(box, () => {
        const element = box.current;
        const paper = canvas.current;
        const pen = paper.getContext('2d');
        if (!pen)
            return;
        const look = getComputedStyle(element);
        const ink = color ?? look.color;
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        const width = element.clientWidth;
        paper.width = Math.round(width * ratio);
        paper.height = Math.round(height * ratio);
        pen.scale(ratio, ratio);
        // Where the specks belong: the text drawn once, then read back.
        const sketch = document.createElement('canvas');
        sketch.width = width;
        sketch.height = height;
        const draft = sketch.getContext('2d', { willReadFrequently: true });
        draft.font = font ?? `700 ${Math.round(height * 0.6)}px ${look.fontFamily}`;
        draft.direction = look.direction === 'rtl' ? 'rtl' : 'ltr';
        draft.textAlign = 'center';
        draft.textBaseline = 'middle';
        draft.fillText(text, width / 2, height / 2);
        const pixels = draft.getImageData(0, 0, width, height).data;
        let step = Math.max(2, gap);
        const spots = () => {
            const found = [];
            for (let y = 0; y < height; y += step)
                for (let x = 0; x < width; x += step)
                    if (pixels[(y * width + x) * 4 + 3] > 128)
                        found.push({ x, y });
            return found;
        };
        let targets = spots();
        while (targets.length > 2200) {
            step += 1; // keep slow phones smooth
            targets = spots();
        }
        const dot = Math.max(1.5, step * 0.72);
        pen.fillStyle = ink;
        const finish = () => {
            pen.clearRect(0, 0, width, height);
            for (const t of targets)
                pen.fillRect(t.x, t.y, dot, dot);
        };
        if (asksForStillness()) {
            finish();
            return;
        }
        const specks = targets.map((t) => ({ ...t, fromX: Math.random() * width, fromY: Math.random() * height, wait: Math.random() * 350 }));
        const length = 1100;
        const start = performance.now();
        let frame = 0;
        const draw = (now) => {
            pen.clearRect(0, 0, width, height);
            let done = true;
            for (const s of specks) {
                const t = Math.min(1, Math.max(0, (now - start - s.wait) / length));
                if (t < 1)
                    done = false;
                const e = 1 - Math.pow(1 - t, 4);
                pen.fillRect(s.fromX + (s.x - s.fromX) * e, s.fromY + (s.y - s.fromY) * e, dot, dot);
            }
            frame = done ? 0 : requestAnimationFrame(draw);
            if (done)
                finish();
        };
        frame = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(frame);
    });
    return (<div ref={box} className={`de-particles ${className ?? ''}`} style={{ height, ...style }}>
      <span className="de-hidden">{text}</span>
      <canvas ref={canvas} aria-hidden="true"/>
    </div>);
}
