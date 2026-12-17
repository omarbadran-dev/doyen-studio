import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { evaluate, load, openPage } from './browser.ts';
import type { Browser } from './cdp.ts';
import type { Finding } from './report.ts';

/**
 * Every distinct control on a page, photographed in each state it can be in, so a person can
 * review the controls in one place. The states are forced through the browser's own DevTools
 * switch, so the page is not changed. A control that looks the same pressed as at rest gives the
 * user no sign that the tap landed: a note, because how it should look is a design decision.
 */
export type ControlState = 'default' | 'hover' | 'focus' | 'pressed' | 'disabled';

export interface ControlSheet {
  name: string;
  kind: string;
  states: { state: ControlState; file: string }[];
  /** States that render exactly like the default one. */
  unchanged: ControlState[];
}

interface Picked {
  index: number;
  name: string;
  kind: string;
  disabled: boolean;
}

const MAX_CONTROLS = 12;

// One of each kind: the same tag, type and classes are the same control to a reviewer.
const PICK = `(() => {
  const seen = new Set(); const out = [];
  const all = document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="switch"]');
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || getComputedStyle(el).visibility === 'hidden') continue;
    const disabled = el.matches(':disabled, [aria-disabled="true"]');
    const kind = el.tagName.toLowerCase() + (el.getAttribute('type') ? '[' + el.getAttribute('type') + ']' : '');
    const key = kind + '|' + Array.from(el.classList).sort().join('.') + '|' + disabled;
    if (seen.has(key)) continue;
    seen.add(key);
    const name = (el.getAttribute('aria-label') || el.innerText || el.textContent || el.getAttribute('placeholder') || el.getAttribute('name') || kind)
      .trim().replace(/\\s+/g, ' ').slice(0, 40) || kind;
    el.setAttribute('data-doyen-control', String(out.length));
    out.push({ index: out.length, name, kind, disabled });
    if (out.length >= ${MAX_CONTROLS}) break;
  }
  return out;
})()`;

const FORCED: Record<Exclude<ControlState, 'default' | 'disabled'>, string[]> = {
  hover: ['hover'],
  focus: ['focus', 'focus-visible'],
  pressed: ['hover', 'active'],
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function controlStates(
  browser: Browser,
  url: string,
  width: number,
  label: string,
  outDir: string,
): Promise<ControlSheet[]> {
  const session = await openPage(browser);
  const slug = label.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';
  const dir = path.join(outDir, 'controls');
  mkdirSync(dir, { recursive: true });
  try {
    await load(browser, session, url, width, 1200);
    await browser.send('DOM.enable', {}, session);
    await browser.send('CSS.enable', {}, session);
    const picked = await evaluate<Picked[]>(browser, session, PICK);
    const root = (await browser.send('DOM.getDocument', { depth: 0 }, session)) as {
      root: { nodeId: number };
    };
    const sheets: ControlSheet[] = [];
    for (const control of picked) {
      const selector = `[data-doyen-control="${control.index}"]`;
      const { nodeId } = (await browser.send(
        'DOM.querySelector',
        { nodeId: root.root.nodeId, selector },
        session,
      )) as { nodeId: number };
      if (!nodeId) continue;
      // Centred on screen, and measured in page coordinates, with room for a focus ring.
      const box = await evaluate<{ x: number; y: number; width: number; height: number }>(
        browser,
        session,
        `(() => { const el = document.querySelector('${selector}'); el.scrollIntoView({ block: 'center', inline: 'nearest' });
          const r = el.getBoundingClientRect(); const pad = 8;
          const x = Math.max(0, r.left + scrollX - pad), y = Math.max(0, r.top + scrollY - pad);
          return { x, y, width: Math.min(r.width + pad * 2, document.documentElement.clientWidth - (x - scrollX)), height: Math.min(r.height + pad * 2, 400) }; })()`,
      );
      const shoot = async (state: ControlState, forced: string[]) => {
        await browser.send(
          'CSS.forcePseudoState',
          { nodeId, forcedPseudoClasses: forced },
          session,
        );
        // Long enough for a control's own transition to finish.
        await pause(forced.length ? 350 : 120);
        const shot = (await browser.send(
          'Page.captureScreenshot',
          { format: 'png', clip: { ...box, scale: 2 } },
          session,
        )) as { data: string };
        const file = path.join(dir, `${slug}-${control.index}-${state}.png`);
        writeFileSync(file, Buffer.from(shot.data, 'base64'));
        return { state, file, data: shot.data };
      };
      const shots = control.disabled
        ? [await shoot('disabled', [])]
        : [
            await shoot('default', []),
            await shoot('hover', FORCED.hover),
            await shoot('focus', FORCED.focus),
            await shoot('pressed', FORCED.pressed),
          ];
      await browser.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }, session);
      sheets.push({
        name: control.name,
        kind: control.kind,
        states: shots.map(({ state, file }) => ({ state, file })),
        unchanged: shots
          .slice(1)
          .filter((s) => s.data === shots[0]!.data)
          .map((s) => s.state),
      });
    }
    return sheets;
  } finally {
    await browser.closePage(session);
  }
}

/** One note per page naming the controls that give no sign of being pressed. */
export function controlFindings(label: string, sheets: ControlSheet[]): Finding[] {
  // Buttons act, so a tap must show; a text link's pressed look is left to the design.
  const silent = sheets.filter(
    (s) =>
      /^(?:button|summary|input\[(?:submit|button|reset)\])/.test(s.kind) &&
      s.unchanged.includes('pressed'),
  );
  if (!silent.length) return [];
  return [
    {
      area: 'DESIGN',
      weight: 30,
      advisory: true,
      text: `${label}: ${silent.length} control${silent.length === 1 ? ' looks' : 's look'} the same pressed as at rest — ${silent
        .slice(0, 4)
        .map((s) => `"${s.name}"`)
        .join(', ')}`,
      fix: 'give it a pressed state that shows at once (a darker fill or a slight scale); see the control sheet in the report',
    },
  ];
}
