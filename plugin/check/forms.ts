import type { Finding } from './report.ts';

/**
 * Forms as a phone user meets them. Two things a program can prove are problems: a field whose
 * only label is a placeholder (it disappears at the first keystroke), and field text under 16px
 * (phones zoom the page when it is tapped). The keyboard and autofill a field asks for are
 * reported as one note: they make a form faster, and the right value is sometimes a judgment.
 */
export interface FormFacts {
  fields: number;
  unlabelled: string[];
  smallText: string[];
  hints: string[];
}

export const FORMS = `(() => {
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const text = (el) => (el ? (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ') : '');
  const TYPED = ['text', 'email', 'tel', 'url', 'number', 'password', 'date', 'time', 'datetime-local', ''];
  const fields = Array.from(document.querySelectorAll('input, textarea, select')).filter((el) => {
    if (!shown(el) || el.disabled) return false;
    return el.tagName !== 'INPUT' || TYPED.includes((el.getAttribute('type') || '').toLowerCase());
  });
  const unlabelled = [], smallText = [], hints = [];
  for (const el of fields) {
    // A label the user can see: <label for>, a wrapping <label>, or aria-labelledby text on screen.
    const byFor = el.id ? document.querySelector('label[for="' + CSS.escape(el.id) + '"]') : null;
    const wrap = el.closest('label');
    const byAria = (el.getAttribute('aria-labelledby') || '').split(/\\s+/).filter(Boolean).map((id) => document.getElementById(id));
    const visible = [byFor, wrap, ...byAria].filter((l) => l && shown(l) && text(l));
    const name = (visible.length ? text(visible[0]) : el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || el.tagName.toLowerCase()).slice(0, 40);
    // A search box named by its placeholder or aria-label is a pattern people know at a glance.
    const search = (el.getAttribute('type') || '').toLowerCase() === 'search' || el.closest('[role="search"], search') ||
      /search|بحث/i.test([el.name, el.id, el.getAttribute('placeholder'), el.getAttribute('aria-label')].join(' '));
    const named = el.getAttribute('aria-label') || el.getAttribute('placeholder');
    if (!visible.length && !(search && named)) unlabelled.push(name);
    if (parseFloat(getComputedStyle(el).fontSize) < 16) smallText.push(name);
    if (el.tagName !== 'INPUT') continue;
    // What the field is for, from the words around it.
    const about = [name, el.name, el.id, el.getAttribute('placeholder'), el.getAttribute('autocomplete')].join(' ').toLowerCase();
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    const mode = (el.getAttribute('inputmode') || '').toLowerCase();
    const auto = (el.getAttribute('autocomplete') || '').toLowerCase();
    const want = /e-?mail/.test(about) ? ['email', 'email', 'email']
      : /phone|mobile|\\btel\\b|whatsapp/.test(about) ? ['tel', 'tel', 'tel']
      : /full ?name|your name|^name\\b|\\bname$/.test(about) ? ['text', '', 'name']
      : null;
    if (!want) continue;
    const need = [];
    if (want[0] !== 'text' && type !== want[0] && mode !== want[1]) need.push('type="' + want[0] + '"');
    if (!auto) need.push('autocomplete="' + want[2] + '"');
    if (need.length) hints.push('"' + name + '" (' + need.join(', ') + ')');
  }
  return { fields: fields.length, unlabelled, smallText, hints };
})()`;

const list = (names: string[]) =>
  names
    .slice(0, 4)
    .map((n) => `"${n}"`)
    .join(', ');
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function formFindings(label: string, f: FormFacts): Finding[] {
  const findings: Finding[] = [];
  if (f.unlabelled.length) {
    findings.push({
      area: 'A11Y',
      weight: 62,
      text: `${label}: ${count(f.unlabelled.length, 'field has', 'fields have')} no visible label — ${list(f.unlabelled)}`,
      fix: 'put a <label> above the field; a placeholder disappears as soon as the user types, and an aria-label is seen by nobody',
    });
  }
  if (f.smallText.length) {
    findings.push({
      area: 'PHONE',
      weight: 58,
      text: `${label}: ${count(f.smallText.length, 'field has', 'fields have')} text under 16px, so phones zoom the page when it is tapped — ${list(f.smallText)}`,
      fix: 'set font-size: 16px (or larger) on inputs, selects and textareas',
    });
  }
  if (f.hints.length) {
    findings.push({
      area: 'PHONE',
      weight: 25,
      advisory: true,
      text: `${label}: ${count(f.hints.length, 'field could', 'fields could')} ask for the right phone keyboard or autofill — ${f.hints.slice(0, 4).join(', ')}`,
      fix: 'add the attribute shown, so phones offer the right keyboard and fill the field in for returning users',
    });
  }
  return findings;
}
