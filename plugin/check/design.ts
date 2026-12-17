import type { Finding } from './report.ts';

/**
 * Design defects a program can prove, taken from failures seen on a real client site:
 * Arabic that renders wrong, text that overlaps or is cut, text that is invisible until an
 * animation runs, and colours nobody chose. Taste is not in here; nothing can measure it.
 */
export interface DesignFacts {
  reversed: string[];
  spaced: string[];
  spacedCount: number;
  clipped: string[];
  overlaps: string[];
  hidden: string[];
  hiddenCount: number;
  offPalette: string[];
  paletteSize: number;
  /** Arabic text elements tagged for the font check, with the font stack the stylesheet asks for. */
  arabicStacks: string[];
}

// Runs inside the page. A string, so it needs nothing from this file's scope.
export const DESIGN = `(() => {
  const AR = /[\\u0600-\\u06FF]/;
  const LATIN_WORD = /^[A-Za-z][A-Za-z'’.-]*$/;
  const name = (el) => {
    const id = el.id ? '#' + el.id : '';
    const cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '';
    return (el.tagName.toLowerCase() + id + cls).replace(/[^a-zA-Z0-9#._-]/g, '').slice(0, 50);
  };
  const quote = (text) => text.replace(/\\s+/g, ' ').trim().replace(/[^\\p{L}\\p{N} .,'’-]/gu, '').slice(0, 40);
  const box = (el) => el.getBoundingClientRect();
  const shown = (el) => {
    const r = box(el);
    const s = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const ownText = (el) => Array.from(el.childNodes)
    .filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('').trim();
  const opacity = (el) => {
    let value = 1;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      value *= Number(getComputedStyle(node).opacity);
    }
    return value;
  };
  const pinned = (el) => {
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const p = getComputedStyle(node).position;
      if (p === 'fixed' || p === 'sticky') return true;
    }
    return false;
  };
  const srOnly = (el) => {
    const r = box(el);
    return r.width <= 2 || r.height <= 2 || el.closest('[aria-hidden="true"]');
  };

  const texts = Array.from(document.body.querySelectorAll('*'))
    .filter((el) => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'OPTION'].includes(el.tagName))
    .filter((el) => ownText(el).length > 1 && shown(el) && !srOnly(el))
    .slice(0, 900);

  // 1. A Latin name split into separate inline boxes inside right-to-left text is laid out
  //    right to left box by box, so "Luci Luna" reads "Luna Luci".
  const reversed = [];
  for (const parent of document.body.querySelectorAll('*')) {
    if (getComputedStyle(parent).direction !== 'rtl' || parent.children.length < 2) continue;
    let run = [];
    const flush = () => {
      if (run.length >= 2) reversed.push(run.map((el) => el.textContent.trim()).join(' '));
      run = [];
    };
    for (const child of parent.children) {
      const text = child.textContent.trim().replace(/[\\s،,.:;!?]+$/u, '');
      const atomic = /^inline-(block|flex|grid)$/.test(getComputedStyle(child).display);
      const isolated = child.closest('[dir="ltr"]') && parent.contains(child.closest('[dir="ltr"]')) && child.closest('[dir="ltr"]') !== parent;
      if (atomic && !isolated && LATIN_WORD.test(text) && shown(child)) run.push(child);
      else flush();
    }
    flush();
  }

  // 2. Letter-spacing pulls joined Arabic letters apart.
  const spacedEls = texts.filter((el) => AR.test(ownText(el)) && parseFloat(getComputedStyle(el).letterSpacing) > 0.2);

  // 3. Headings and controls whose text is cut by their own box.
  const clipped = texts.filter((el) => {
    if (!el.closest('h1, h2, h3, button, a, label')) return false;
    const s = getComputedStyle(el);
    if (s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none') return false;
    const cutY = /hidden|clip/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 3;
    const cutX = /hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 3;
    return cutX || cutY;
  }).slice(0, 5).map((el) => name(el) + ' "' + quote(ownText(el)) + '"');

  // 4. Text drawn over other text. Bars pinned to the screen overlap content on purpose and are skipped.
  const flow = texts.filter((el) => !pinned(el) && opacity(el) > 0.35).slice(0, 350)
    .map((el) => ({ el, r: box(el) }));
  const overlaps = [];
  for (let i = 0; i < flow.length && overlaps.length < 5; i++) {
    for (let j = i + 1; j < flow.length; j++) {
      const a = flow[i], b = flow[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w <= 4 || h <= 4) continue;
      const smaller = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
      if ((w * h) / smaller > 0.35) {
        overlaps.push('"' + quote(ownText(a.el)) + '" and "' + quote(ownText(b.el)) + '"');
        break;
      }
    }
  }

  // 5. Text that exists but cannot be read until a script reveals it.
  const hiddenEls = texts.filter((el) => opacity(el) < 0.35 && !pinned(el));

  // 6. Colours in use that are not in the project's own palette (:root custom properties).
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  const rgb = (value) => {
    probe.style.color = '';
    probe.style.color = value;
    if (!probe.style.color) return null;
    const m = getComputedStyle(probe).color.match(/[\\d.]+/g);
    if (!m || (m[3] !== undefined && Number(m[3]) < 0.95)) return null;
    return m.slice(0, 3).map(Number);
  };
  const palette = [];
  for (const sheet of document.styleSheets) {
    let rules = [];
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of rules) {
      if (!rule.style || !/^(:root|html|body)/.test(rule.selectorText || '')) continue;
      for (const prop of rule.style) {
        if (!prop.startsWith('--')) continue;
        const c = rgb(rule.style.getPropertyValue(prop).trim());
        if (c) palette.push(c);
      }
    }
  }
  const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= 24;
  const neutral = (c) => (c[0] > 245 && c[1] > 245 && c[2] > 245) || (c[0] < 10 && c[1] < 10 && c[2] < 10);
  const used = new Map();
  if (palette.length >= 4) {
    for (const el of texts) {
      const s = getComputedStyle(el);
      for (const value of [s.color, s.backgroundColor]) {
        const c = rgb(value);
        if (!c || neutral(c) || palette.some((p) => near(p, c))) continue;
        const hex = '#' + c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
        used.set(hex, (used.get(hex) || 0) + 1);
      }
    }
  }
  probe.remove();

  // A stray Arabic word on a page in another language (a language link) is not the page's typography.
  const arabic = (document.documentElement.lang.startsWith('ar') ? texts : []).filter((el) => AR.test(ownText(el)))
    .sort((a, b) => parseFloat(getComputedStyle(b).fontSize) - parseFloat(getComputedStyle(a).fontSize))
    .slice(0, 8);
  arabic.forEach((el, i) => el.setAttribute('data-doyen-ar', String(i)));

  return {
    reversed: [...new Set(reversed)].slice(0, 5).map(quote),
    spaced: spacedEls.slice(0, 4).map((el) => name(el)),
    spacedCount: spacedEls.length,
    clipped,
    overlaps,
    hidden: hiddenEls.slice(0, 4).map((el) => '"' + quote(ownText(el)) + '"'),
    hiddenCount: hiddenEls.length,
    offPalette: [...used].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([hex, n]) => hex + ' ×' + n),
    paletteSize: palette.length,
    arabicStacks: arabic.map((el) => getComputedStyle(el).fontFamily),
  };
})()`;

const GENERIC =
  /^(serif|sans-serif|system-ui|ui-serif|ui-sans-serif|ui-rounded|monospace|cursive|fantasy|-apple-system|blinkmacsystemfont)$/i;
const clean = (font: string) => font.replace(/[^\w .-]/g, '').slice(0, 40);

/**
 * `drawn[i]` is the font the browser really used for the i-th tagged Arabic element. When the
 * stylesheet names real fonts and none of them drew the text, the page is showing a fallback.
 */
export function fallbackFonts(stacks: string[], drawn: (string | null)[]): string[] {
  const out = new Set<string>();
  stacks.forEach((stack, i) => {
    const used = drawn[i];
    if (!used) return;
    const asked = stack.split(',').map((f) => f.trim().replace(/^["']|["']$/g, ''));
    const named = asked.filter((f) => !GENERIC.test(f));
    // The browser reports the face ("El Messiri Medium"), the stylesheet names the family.
    const same = (f: string) => used.toLowerCase().startsWith(f.toLowerCase());
    if (!named.length || asked.some(same)) return;
    out.add(`${clean(used)} instead of ${clean(named[0] ?? '')}`);
  });
  return [...out].slice(0, 3);
}

export function designFindings(label: string, facts: DesignFacts, fallbacks: string[]): Finding[] {
  const findings: Finding[] = [];
  const many = (n: number, one: string, more: string) => (n === 1 ? one : more);
  if (facts.reversed.length) {
    findings.push({
      area: 'ARABIC',
      weight: 150,
      text: `${label}: Latin names read backwards inside Arabic text — written "${facts.reversed.join('", "')}", shown in the opposite order`,
      fix: 'keep the whole name in one element with dir="ltr" (or <bdi>); do not split it into separately animated words',
    });
  }
  if (facts.spacedCount) {
    findings.push({
      area: 'ARABIC',
      weight: 85,
      text: `${label}: letter-spacing on ${facts.spacedCount} Arabic ${many(facts.spacedCount, 'text', 'texts')} pulls joined letters apart — ${facts.spaced.join(', ')}`,
      fix: 'set letter-spacing: 0 for Arabic (:lang(ar)); spaced capitals are a Latin device',
    });
  }
  if (fallbacks.length) {
    findings.push({
      area: 'ARABIC',
      weight: 88,
      text: `${label}: Arabic text is drawn in a fallback font — ${fallbacks.join('; ')}`,
      fix: 'load an Arabic font and put it in the font stack for :lang(ar); the chosen Latin font has no Arabic letters',
    });
  }
  if (facts.overlaps.length) {
    findings.push({
      area: 'DESIGN',
      weight: 92,
      text: `${label}: text is drawn over other text — ${facts.overlaps.join('; ')}`,
      fix: 'give each block its own space; check the phone screenshot after fixing',
    });
  }
  if (facts.clipped.length) {
    findings.push({
      area: 'DESIGN',
      weight: 75,
      text: `${label}: text is cut off by its own box — ${facts.clipped.join('; ')}`,
      fix: 'let the box grow with its text (no fixed height with overflow hidden), and allow more line-height for Arabic',
    });
  }
  if (facts.hiddenCount) {
    findings.push({
      area: 'DESIGN',
      weight: 40,
      advisory: true,
      text: `${label}: ${facts.hiddenCount} ${many(facts.hiddenCount, 'text is', 'texts are')} invisible until a script reveals ${many(facts.hiddenCount, 'it', 'them')} — ${facts.hidden.join(', ')}`,
      fix: 'start visible and let motion decorate; a failed script or a fast scroll must not hide content',
    });
  }
  if (facts.offPalette.length >= 3) {
    findings.push({
      area: 'DESIGN',
      weight: 30,
      advisory: true,
      text: `${label}: ${facts.offPalette.length} colours in use are not in the project's palette of ${facts.paletteSize} — ${facts.offPalette.join(', ')}`,
      fix: 'use the palette variables; a new colour is a design decision for the user, not a detail to add',
    });
  }
  return findings;
}
