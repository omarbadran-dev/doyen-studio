// Scripts that run inside the page under test. Plain strings, so they need nothing from Node's
// scope; anything they return is page-controlled text and is treated as data.

const HELPERS = `
  const own = (el) => Array.from(el.childNodes).filter((n) => n.nodeType === 3)
    .map((n) => n.nodeValue).join('').replace(/\\s+/g, ' ').trim();
  const quote = (t) => String(t).replace(/\\s+/g, ' ').trim()
    .replace(/[^\\p{L}\\p{N} .,'’:+()-]/gu, '').slice(0, 48);
  const opacity = (el) => {
    let v = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) v *= Number(getComputedStyle(n).opacity);
    return v;
  };
  const alpha = (c) => {
    if (!c || c === 'transparent') return 0;
    const m = c.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return 1;
    const p = m[1].split(/[\\s,/]+/).filter(Boolean);
    if (p.length < 4) return 1;
    return p[3].endsWith('%') ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
  };
  const texts = (limit, inView) => {
    const out = [];
    const vw = Math.min(innerWidth, document.documentElement.clientWidth || innerWidth), vh = innerHeight;
    for (const el of document.body.querySelectorAll('*')) {
      if (/^(SCRIPT|STYLE|NOSCRIPT|OPTION|TEMPLATE|TITLE)$/.test(el.tagName)) continue;
      const t = own(el);
      if (t.length < 2) continue;
      const s = getComputedStyle(el);
      if (s.display === 'none') continue;
      if (el.closest('[aria-hidden="true"],[inert],[hidden]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (inView && (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw)) continue;
      out.push({ el, t, r, s });
      if (out.length >= limit) break;
    }
    return out;
  };
`;

/**
 * One screen of the scroll storyboard: text that is on screen but still invisible, and text drawn
 * on top of other text with nothing opaque between them (the stacked-card bleed seen on a client
 * site). Controls under a pinned header are not reported here: that is a scroll position, not a defect.
 */
export const FRAME = `(() => {
  ${HELPERS}
  const vw = Math.min(innerWidth, document.documentElement.clientWidth || innerWidth), vh = innerHeight;
  const solid = (el) => {
    if (/^(IMG|VIDEO|CANVAS|PICTURE|IFRAME|svg)$/i.test(el.tagName)) return true;
    const s = getComputedStyle(el);
    if (s.backdropFilter && s.backdropFilter !== 'none') return true;
    return alpha(s.backgroundColor) >= 0.95 || s.backgroundImage !== 'none';
  };
  const ownTextAt = (el, x, y) => {
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const b of range.getClientRects()) {
        if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return true;
      }
    }
    return false;
  };
  const stuck = [];
  const clash = [];
  const seen = [];
  for (const { el, t, r, s } of texts(500, true)) {
    const o = s.visibility === 'hidden' ? 0 : opacity(el);
    const fully = r.top >= 0 && r.bottom <= vh && r.left >= 0 && r.right <= vw;
    if (o < 0.35) {
      if (fully) stuck.push(quote(t));
      continue;
    }
    if (fully && seen.length < 400) seen.push(quote(t));
    let x = null, y = null;
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const b = range.getClientRects()[0];
      if (b) { x = b.left + Math.min(b.width / 2, 24); y = b.top + b.height / 2; }
      break;
    }
    if (x === null || x < 0 || y < 0 || x >= vw || y >= vh) continue;
    const stack = document.elementsFromPoint(x, y);
    const at = stack.indexOf(el);
    if (at <= 0) continue;
    for (const above of stack.slice(0, at)) {
      if (el.contains(above)) continue;
      if (solid(above)) break;
      const other = own(above);
      if (other.length > 1 && opacity(above) > 0.35 && ownTextAt(above, x, y)) {
        clash.push('"' + quote(t) + '" shows through "' + quote(other) + '"');
        break;
      }
    }
  }
  return {
    stuck: [...new Set(stuck)].slice(0, 40),
    seen: [...new Set(seen)],
    clash: [...new Set(clash)].slice(0, 6),
    // What the visitor sees: the visible area can be panned inside a layout grown by overflow.
    y: Math.round(scrollY + (window.visualViewport ? visualViewport.offsetTop : 0)),
    viewHeight: Math.round(window.visualViewport ? visualViewport.height : innerHeight),
    // Where the content ends: a page wider than the phone stretches the layout far below it.
    height: Math.min(
      document.documentElement.scrollHeight,
      Math.ceil(Math.max(0, ...Array.from(document.body.querySelectorAll('*'), (el) => {
        const b = el.getBoundingClientRect();
        return b.width > 0 && b.height > 0 ? b.bottom + scrollY : 0;
      }))),
    ),
  };
})()`;

/**
 * Confirms each candidate really stays invisible: scrolls it to the middle of the screen, waits, and
 * looks again. Text revealed by scroll-scrubbed effects lights up here and is dropped.
 */
export const verifyStuckScript = (candidates: string[]) => `(async (candidates) => {
  ${HELPERS}
  const invisible = (el) => getComputedStyle(el).visibility === 'hidden' || opacity(el) < 0.35;
  const stuck = [];
  const late = [];
  for (const wanted of candidates.slice(0, 24)) {
    const match = texts(3000, false).find(({ t }) => quote(t) === wanted);
    if (!match) continue;
    match.el.scrollIntoView({ block: 'center' });
    await new Promise((resolve) => setTimeout(resolve, 1200));
    if (!invisible(match.el)) continue;
    // Scroll-scrubbed reveals finish further up the screen: try a quarter of the way down.
    window.scrollBy(0, match.el.getBoundingClientRect().top - innerHeight * 0.25);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    (invisible(match.el) ? stuck : late).push(wanted);
  }
  return { stuck, late };
})(${JSON.stringify(candidates)})`;

/** How much of the page's text is actually visible, for the scripts-off and reduced-motion passes. */
export const TEXT_STATE = `(() => {
  ${HELPERS}
  let total = 0, chars = 0, hidden = 0, hiddenChars = 0;
  const sample = [];
  for (const { el, t, s } of texts(3000, false)) {
    total += 1;
    chars += t.length;
    if (s.visibility === 'hidden' || opacity(el) < 0.35) {
      hidden += 1;
      hiddenChars += t.length;
      if (sample.length < 5) sample.push(quote(t));
    }
  }
  return { total, chars, hidden, hiddenChars, sample };
})()`;

/** Links on the page: same-site paths for the route check, and links that go nowhere. */
export const LINKS = `(() => {
  ${HELPERS}
  const paths = [];
  const dead = [];
  for (const a of document.querySelectorAll('a')) {
    const r = a.getBoundingClientRect();
    const s = getComputedStyle(a);
    const shown = r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    const label = quote(a.innerText || a.getAttribute('aria-label') || '');
    const raw = a.getAttribute('href');
    if (raw === null || raw.trim() === '' || raw.trim() === '#' || /^\\s*javascript:/i.test(raw)) {
      if (shown && label && !a.getAttribute('role')) dead.push('"' + label + '"');
      continue;
    }
    let url;
    try { url = new URL(raw, location.href); } catch { continue; }
    if (url.origin !== location.origin) continue;
    paths.push(url.pathname);
  }
  return { paths: [...new Set(paths)].slice(0, 400), dead: [...new Set(dead)].slice(0, 8) };
})()`;

/** Draft and placeholder text a visitor can read. Known drafts are passed in and skipped. */
export const draftsScript = (known: string[]) => `((known) => {
  const text = document.body ? document.body.innerText : '';
  const patterns = [
    /lorem ipsum/i,
    /\\b(TODO|TBD|FIXME)\\b/,
    /\\[\\s*(?:⚠|placeholder|tbd|todo)[^\\]]{0,40}\\]/i,
    /⚠️/,
    /\\bplaceholder\\b/i,
    /\\bexample\\.(?:com|org|net)\\b/i,
    /\\b000[\\s-]?0000\\b/,
    /\\bXXX+\\b/,
    /\\byour (?:company|business|logo|name) here\\b/i,
  ];
  const found = [];
  for (const pattern of patterns) {
    const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
    let m;
    while ((m = re.exec(text)) && found.length < 12) {
      const start = Math.max(0, m.index - 24);
      const snippet = text.slice(start, m.index + m[0].length + 24).replace(/\\s+/g, ' ').trim();
      if (known.some((k) => snippet.includes(k) || k.includes(m[0]))) continue;
      found.push(snippet.replace(/[^\\p{L}\\p{N} .,'’:+()\\[\\]⚠️#-]/gu, '').slice(0, 80));
    }
  }
  return [...new Set(found)].slice(0, 8);
})(${JSON.stringify(known)})`;

/**
 * Sharing metadata: title, description, Open Graph and Twitter Card tags. Returns the names of
 * what is missing, so the finding can say exactly what to add.
 */
export const META = `(() => {
  const head = document.head;
  const title = document.title && document.title.trim();
  const meta = (sel) => {
    const el = head.querySelector(sel);
    const v = el && (el.getAttribute('content') || '').trim();
    return v && v.length > 1 ? v : null;
  };
  const missing = [];
  if (!title) missing.push('<title>');
  if (!meta('meta[name="description"]')) missing.push('meta[name="description"]');
  if (!meta('meta[property="og:title"]')) missing.push('og:title');
  if (!meta('meta[property="og:description"]')) missing.push('og:description');
  if (!meta('meta[property="og:image"]')) missing.push('og:image');
  if (!meta('meta[property="og:url"]') && !meta('link[rel="canonical"]')) missing.push('og:url or canonical');
  if (!meta('meta[name="twitter:card"]')) missing.push('twitter:card');
  return { title: title || null, missing };
})()`;
