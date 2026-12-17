// The scroll story: one timeline per section, and the eye field that runs behind all of them.
// Loaded after the first paint. With reduced motion, the eye is drawn once and nothing moves.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createEyeField, type EyeField } from './three/eyeField';

const ARRIVE = 'expo.out';
const LEAVE = 'power3.in';

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll(sel)) as T[];

/** Wraps each word of an element in a span, once, for word-by-word reveals. */
function words(el: HTMLElement) {
  if (!el.dataset.split) {
    el.dataset.split = '1';
    el.innerHTML = el.textContent!.split(/(\s+)/).map((w) => (w.trim() ? `<span class="w">${w}</span>` : w)).join('');
  }
  return $$('.w', el);
}

export function startStory(canvas: HTMLCanvasElement) {
  gsap.registerPlugin(ScrollTrigger);
  const root = document.documentElement;
  const rtl = root.dir === 'rtl';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = innerWidth < 834;

  let field: EyeField | null = null;
  if (hasWebGL()) {
    try {
      field = createEyeField(canvas, { count: small ? 2600 : 7200 });
      canvas.addEventListener('webglcontextlost', () => root.classList.add('no-webgl'));
    } catch {
      field = null;
    }
  }
  if (import.meta.env.DEV) (window as unknown as { __field?: unknown }).__field = field;
  if (!field) root.classList.add('no-webgl');
  else root.classList.add('has-field');
  // A stand-in when there is no WebGL: tweens still have somewhere to write.
  const s = field?.state ?? { noise: 0, grid: 0, blink: 0, beat: 0, ring: 0, alpha: 1, spin: 0, lift: 0 };

  if (reduced) {
    Object.assign(s, { noise: 0, grid: 0, alpha: 1, lift: small ? 0.62 : 0.74 });
    field?.setRunning(false);
    field?.still();
    const redraw = () => field?.still();
    addEventListener('resize', redraw);
    return () => {
      removeEventListener('resize', redraw);
      field?.dispose();
    };
  }

  // Each scene moves its own copy of the eye's state, and the eye shows the copy of the latest
  // scene the page has reached. (With one shared state, every scrubbed scene would write its own
  // start values into it when the page loads.)
  type Look = typeof s;
  const look = (o: Partial<Look> = {}): Look => ({ noise: 0, grid: 0, blink: 0, beat: 0, ring: 0, alpha: 1, spin: 0, lift: 0, ...o });
  type Scene = { st?: ScrollTrigger; look: Look };
  let branch: Scene[] = [];

  root.classList.add('moving');
  const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9 });
  lenis.on('scroll', ScrollTrigger.update);
  const tick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  const onAnchor = (e: Event) => {
    const a = (e.target as HTMLElement).closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    lenis.scrollTo(a.getAttribute('href')!, { duration: 1.6 });
  };
  document.addEventListener('click', onAnchor);

  const onPointer = (e: PointerEvent) => field?.point((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
  addEventListener('pointermove', onPointer, { passive: true });

  // Buttons lean toward the pointer a little.
  const magnets = $$('[data-magnet]').map((el) => {
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.18, y: (e.clientY - r.top - r.height / 2) * 0.28, duration: 0.4, ease: 'power3.out' });
    };
    const leave = () => gsap.to(el, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1, 0.5)' });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  });

  // --- the opening, on load ---
  const lift = small ? 0.62 : 0.74;
  const heroLook = look({ noise: 1, lift });
  const intro = gsap.timeline({ delay: 0.05 });
  intro
    .to(heroLook, { noise: 0, duration: 2.6, ease: 'expo.out' }, 0)
    .from('#hero [data-line]', { yPercent: 115, duration: 1.2, ease: ARRIVE, stagger: 0.12 }, 0.45)
    .from('#hero [data-rise]', { autoAlpha: 0, y: 18, duration: 0.9, ease: ARRIVE, stagger: 0.08 }, 0.75)
    .from('.top', { autoAlpha: 0, y: -12, duration: 0.8, ease: ARRIVE }, 0.9);

  const mm = gsap.matchMedia();

  // --- wide screens: pinned scenes ---
  mm.add('(min-width: 834px)', () => {
    const staged = $$('#noise, #verbs, #make, #inside, #gather');
    staged.forEach((el) => el.classList.add('staged'));

    // hero: the eye drifts up and away as the words go
    gsap.timeline({ scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 0.6 } })
      .to(heroLook, { lift: lift + 0.35, spin: 0.25, ease: 'none' }, 0)
      .to('#hero .display, #hero .lead, #hero .actions, #hero .kicker', { y: -80, autoAlpha: 0, ease: 'power1.in', stagger: 0.03 }, 0);

    // the noise: windows pile up and the eye breaks apart; then the calm field
    const wins = $$('#noise [data-win]');
    const toasts = $$('#noise [data-toast]');
    const noiseLook = look({ lift: lift + 0.35, spin: 0.25 });
    const noise = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '#noise', start: 'top top', end: '+=260%', scrub: 0.8, pin: '#noise .pin' },
    });
    noise
      .fromTo('[data-say="a"]', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: ARRIVE }, 0)
      .to(noiseLook, { noise: 1, lift: 0, spin: 0, duration: 2.2 }, 0)
      .fromTo(wins, { autoAlpha: 0, scale: 0.7, y: 120 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.6, ease: 'back.out(1.6)', stagger: 0.35 }, 0.3)
      .to('[data-say="a"]', { autoAlpha: 0, y: -30, duration: 0.3, ease: LEAVE }, 1.9)
      .fromTo('[data-say="b"]', { autoAlpha: 0, scale: 1.4 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: 'power4.out' }, 2.1)
      .fromTo(toasts, { autoAlpha: 0, x: rtl ? -40 : 40 }, { autoAlpha: 1, x: 0, duration: 0.3, ease: ARRIVE, stagger: 0.12 }, 2.2)
      .to(wins, { x: () => gsap.utils.random(-30, 30), y: () => gsap.utils.random(-20, 20), rotate: () => gsap.utils.random(-9, 9), duration: 0.6, stagger: 0.02 }, 2.4)
      // the clear: everything leaves, the field lies down calm
      .to([...wins, ...toasts], { autoAlpha: 0, y: -60, scale: 0.92, duration: 0.6, ease: LEAVE, stagger: 0.03 }, 3.3)
      .to('[data-say="b"]', { autoAlpha: 0, duration: 0.3, ease: LEAVE }, 3.4)
      .to(noiseLook, { noise: 0, grid: 1, duration: 1.2, ease: 'power2.inOut' }, 3.4)
      .fromTo('[data-say="c"]', { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: ARRIVE }, 4.1)
      .to(noiseLook, { ring: 1, duration: 1.4 }, 4.1)
      .to({}, { duration: 0.5 });

    // gather: the field rises back into the eye, the AIs orbit and spiral into the pupil
    const tiles = $$('#gather [data-tile]');
    const orbit = { phase: 0, radius: 1, tilt: 0.3 };
    const placeTiles = () => {
      const R = Math.min(innerWidth, innerHeight) * 0.36 * orbit.radius;
      tiles.forEach((tile, i) => {
        const a = (i / tiles.length) * Math.PI * 2 + orbit.phase;
        const z = Math.cos(a) * R;
        gsap.set(tile, {
          x: Math.sin(a) * R,
          y: Math.cos(a) * R * orbit.tilt,
          z,
          zIndex: Math.round(z + 1000),
          scale: 0.4 + 0.6 * orbit.radius,
        });
      });
    };
    placeTiles();
    const gatherLook = look({ grid: 1, ring: 1 });
    const gather = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '#gather', start: 'top top', end: '+=240%', scrub: 0.8, pin: '#gather .pin' },
    });
    gather
      .to(gatherLook, { grid: 0, ring: 0, duration: 1.2, ease: 'power2.inOut' }, 0)
      .fromTo('#gather .title', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: ARRIVE }, 0.4)
      .fromTo(tiles, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4, stagger: 0.04 }, 0.6)
      .fromTo(orbit, { phase: -1.2, radius: 1.6 }, { phase: Math.PI * 1.4, radius: 1, duration: 2, ease: 'power1.inOut', onUpdate: placeTiles }, 0.6)
      .to(orbit, { phase: Math.PI * 3.2, radius: 0.02, duration: 0.9, ease: 'power2.in', onUpdate: placeTiles }, 2.6)
      .to(tiles, { autoAlpha: 0, duration: 0.15, stagger: 0.02 }, 3.3)
      .to('#gather .title', { autoAlpha: 0, y: -30, duration: 0.3, ease: LEAVE }, 3.0)
      // the heartbeat, lub-dub, and rings run out
      .to(gatherLook, { beat: 1, duration: 0.12, ease: 'power2.out' }, 3.5)
      .to(gatherLook, { beat: 0, duration: 0.25, ease: 'power2.in' }, 3.62)
      .to(gatherLook, { beat: 0.7, duration: 0.1, ease: 'power2.out' }, 3.9)
      .to(gatherLook, { beat: 0, duration: 0.3, ease: 'power2.in' }, 4.0)
      .fromTo('#gather [data-pulse]', { scale: 0.2, autoAlpha: 0.9 }, { scale: 7, autoAlpha: 0, duration: 1, ease: 'power2.out', stagger: 0.3 }, 3.5)
      .fromTo('#gather .gather-foot [data-rise]', { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: ARRIVE, stagger: 0.12 }, 4.0)
      .to(gatherLook, { lift: 0.75, duration: 1 }, 4.0)
      .to({}, { duration: 0.6 });

    // Ask. Build. Check.: one hard cut each
    const verbs = $$('#verbs [data-verb]');
    const dots = $$('#verbs [data-verb-dot]');
    const verbsLook = look({ lift: 0.75 });
    const vt = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '#verbs', start: 'top top', end: '+=240%', scrub: true, pin: '#verbs .pin' },
    });
    vt.to(verbsLook, { alpha: 0.09, lift: 0, duration: 0.6 }, 0);
    gsap.set(verbs, { autoAlpha: 0 });
    verbs.forEach((v, i) => {
      const at = 0.2 + i;
      vt.set(verbs, { autoAlpha: 0 }, at)
        .set(v, { autoAlpha: 1 }, at)
        .set(dots, { className: '' }, at)
        .set(dots[i], { className: 'on' }, at)
        .fromTo($('h2', v), { scale: 1.12, filter: 'blur(6px)' }, { scale: 1, filter: 'blur(0px)', duration: 0.18, ease: 'power4.out' }, at)
        .fromTo($('p', v), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: ARRIVE }, at + 0.12)
        .to(verbsLook, { beat: 0.5, duration: 0.06 }, at)
        .to(verbsLook, { beat: 0, duration: 0.2 }, at + 0.06);
    });
    vt.to({}, { duration: 0.6 });

    // Make: the brief types in, the plan draws, glass layers stack, the page appears
    const briefWords = words($('#make [data-brief]'));
    const steps = $$('#make [data-step]');
    const blue = $$('#make [data-blueprint] > *') as unknown as SVGGeometryElement[];
    blue.forEach((p) => {
      const len = p.getTotalLength?.() ?? 1000;
      gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
    });
    const layers = $$('#make [data-layer]');
    const makeLook = look({ alpha: 0.09 });
    const mt = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '#make', start: 'top top', end: '+=300%', scrub: 0.8, pin: '#make .pin' },
    });
    const stepOn = (i: number, at: number) => mt.set(steps, { className: '' }, at).set(steps[i], { className: 'on' }, at);
    mt.to(makeLook, { alpha: 0, duration: 0.4 }, 0);
    stepOn(0, 0);
    mt.fromTo(briefWords, { autoAlpha: 0.12 }, { autoAlpha: 1, duration: 0.05, stagger: 1.2 / briefWords.length }, 0.1)
      .to('#make [data-brief]', { y: -10, scale: 0.94, transformOrigin: rtl ? '100% 0' : '0 0', duration: 0.4, ease: 'power2.inOut' }, 1.4);
    stepOn(1, 1.4);
    mt.to(blue, { strokeDashoffset: 0, duration: 0.9, stagger: 0.12, ease: 'power1.inOut' }, 1.5);
    stepOn(2, 2.6);
    mt.fromTo(
      layers,
      { autoAlpha: 0, z: 700, rotationX: 22, rotationY: rtl ? 18 : -18 },
      { autoAlpha: 1, z: (i) => -i * 70, rotationX: 22, rotationY: rtl ? 18 : -18, duration: 0.6, ease: ARRIVE, stagger: 0.2 },
      2.6,
    );
    stepOn(3, 3.6);
    mt.to(layers, { z: 0, rotationX: 0, rotationY: 0, duration: 0.5, ease: 'power2.inOut' }, 3.6)
      .to('#make [data-blueprint]', { autoAlpha: 0, duration: 0.3 }, 3.7)
      .fromTo('#make [data-site]', { autoAlpha: 0, clipPath: 'inset(48% 48% 48% 48% round 16px)' }, { autoAlpha: 1, clipPath: 'inset(0% 0% 0% 0% round 16px)', duration: 0.6, ease: 'power3.inOut' }, 3.9)
      .to(layers, { autoAlpha: 0, duration: 0.2 }, 4.3)
      .from('#make .site-arch img', { scale: 1.25, duration: 0.8, ease: 'power2.out' }, 3.9)
      .to({}, { duration: 0.5 });

    // Inside: the screens are dealt like cards. The one in front rests, the next rises from
    // below, and the ones already seen sink into a stack behind it.
    const cards = $$('#inside [data-screen]');
    const rows = $$('#inside [data-index] li');
    const rest = gsap.parseEase('power2.inOut');
    const deal = (progress: number) => {
      const x = Math.min(progress, 0.9999) * (cards.length - 1);
      const base = Math.floor(x);
      const p = base + rest(x - base);
      cards.forEach((card, i) => {
        const d = i - p;
        if (d >= 1) gsap.set(card, { yPercent: 105, y: 0, rotationX: 16, scale: 1, autoAlpha: 0, zIndex: 100 + i });
        else if (d > 0) gsap.set(card, { yPercent: d * 105, y: 0, rotationX: d * 16, scale: 1, autoAlpha: 1 - d * 0.6, zIndex: 100 + i });
        else {
          const k = -d;
          gsap.set(card, { yPercent: 0, y: -26 * k, scale: 1 - 0.055 * k, rotationX: 0, autoAlpha: Math.max(0, 1 - 0.3 * k), zIndex: 50 - Math.round(k * 10) });
        }
      });
      const on = Math.round(p);
      rows.forEach((r, i) => r.classList.toggle('on', i === on));
    };
    deal(0);
    const insideTrigger = ScrollTrigger.create({
      trigger: '#inside',
      start: 'top top',
      end: `+=${cards.length * 70}%`,
      pin: '#inside .pin',
      onUpdate: (self) => deal(self.progress),
    });

    branch = [
      { st: noise.scrollTrigger, look: noiseLook },
      { st: gather.scrollTrigger, look: gatherLook },
      { st: vt.scrollTrigger, look: verbsLook },
      { st: mt.scrollTrigger, look: makeLook },
    ];
    return () => {
      insideTrigger.kill();
      gsap.set(cards, { clearProps: 'all' });
      branch = [];
      staged.forEach((el) => el.classList.remove('staged'));
    };
  });

  // --- narrow screens: no pins; the eye follows along ---
  mm.add('(max-width: 833px)', () => {
    const noiseLook = look({ lift });
    const gatherLook = look({ grid: 1 });
    const noise = gsap
      .timeline({ scrollTrigger: { trigger: '#noise', start: 'top bottom', end: 'bottom bottom', scrub: 0.6 } })
      .to(noiseLook, { noise: 1, lift: 0, ease: 'none', duration: 1 })
      .to(noiseLook, { noise: 0, grid: 1, ease: 'none', duration: 1 });
    // on phones the calm field fades as the AIs come up; the eye is back at the end
    const gather = gsap
      .timeline({ scrollTrigger: { trigger: '#gather', start: 'top bottom', end: 'top 35%', scrub: 0.6 } })
      .to(gatherLook, { alpha: 0, ease: 'none' });
    branch = [
      { st: noise.scrollTrigger, look: noiseLook },
      { st: gather.scrollTrigger, look: gatherLook },
    ];
    return () => {
      branch = [];
    };
  });

  // --- every screen ---
  // titles below the scenes come up behind a mask, once
  $$('#film .title, #open .title, #download .title, #faq .title').forEach((el) => {
    gsap.from(el, { yPercent: 40, autoAlpha: 0, duration: 1, ease: ARRIVE, scrollTrigger: { trigger: el, start: 'top 85%' } });
  });
  // the end: the eye comes back, blinks twice, the wordmark rises
  const endLook = look({ alpha: 0, noise: 0.7, lift: 0.9 });
  const endIn = gsap
    .timeline({ scrollTrigger: { trigger: '#end', start: 'top 70%', end: 'top 10%', scrub: 0.6 } })
    .to(endLook, { alpha: 1, noise: 0, lift: small ? 0.45 : 0.4, ease: 'power2.out' });
  ScrollTrigger.create({
    trigger: '#end',
    start: 'top 20%',
    once: true,
    onEnter: () => {
      gsap
        .timeline()
        .to(endLook, { blink: 1, duration: 0.09, ease: 'power2.in' })
        .to(endLook, { blink: 0, duration: 0.16, ease: 'power2.out' })
        .from('#end [data-wordmark]', { yPercent: 40, autoAlpha: 0, duration: 1.1, ease: ARRIVE }, 0.15)
        .from('#end [data-rise]', { autoAlpha: 0, y: 14, duration: 0.8, ease: ARRIVE }, 0.5)
        .to(endLook, { blink: 1, duration: 0.08, ease: 'power2.in' }, 2.1)
        .to(endLook, { blink: 0, duration: 0.18, ease: 'power2.out' });
    },
  });

  // every frame: the eye takes the look of the latest scene reached
  const compose = () => {
    let cur = heroLook;
    for (const sc of [...branch, { st: endIn.scrollTrigger, look: endLook }]) if (sc.st && scrollY >= sc.st.start) cur = sc.look;
    Object.assign(s, cur);
  };
  gsap.ticker.add(compose);

  const refresh = () => ScrollTrigger.refresh();
  addEventListener('load', refresh);
  document.fonts?.ready.then(refresh);

  return () => {
    mm.revert();
    intro.kill();
    ScrollTrigger.getAll().forEach((st) => st.kill());
    gsap.ticker.remove(tick);
    gsap.ticker.remove(compose);
    lenis.destroy();
    magnets.forEach((off) => off());
    document.removeEventListener('click', onAnchor);
    removeEventListener('pointermove', onPointer);
    removeEventListener('load', refresh);
    root.classList.remove('moving', 'has-field');
    field?.dispose();
  };
}
