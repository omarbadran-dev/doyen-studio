import { describe, expect, it } from 'vitest';
import { renderDashboard } from '../../plugin/console/dashboard.ts';
import type { Snapshot } from '../../plugin/console/data.ts';

const empty: Snapshot = {
  events: [],
  sessions: [],
  approvals: [],
  lessons: [],
  checks: [],
  bench: null,
};
const apps = [
  { app: 'figcraft' as const, installed: '0.18.1', claude: true, codex: false },
  { app: 'effectcraft' as const, installed: null, claude: false, codex: false },
];

describe('dashboard page', () => {
  it('has no script and cannot approve anything', () => {
    const html = renderDashboard(empty, apps, 0);
    expect(html).not.toMatch(/<script|<form|onclick=|javascript:/i);
    expect(html).toContain('All quiet');
    expect(html).toContain('Nothing is waiting');
    expect(html).toContain('doyen craft install effectcraft');
    expect(html).not.toContain('doyen craft install figcraft');
  });

  it('escapes what agents wrote and shows hidden characters instead of applying them', () => {
    const now = Date.now();
    const html = renderDashboard(
      {
        ...empty,
        events: [
          {
            t: now,
            type: 'deny',
            agent: 'codex',
            session: 's',
            project: '/p/shop',
            text: 'npm i x <img src=x onerror=alert(1)>',
          },
        ],
        approvals: [
          {
            id: 'abc123',
            cls: 'D',
            summary: 'npm i x ‮evil',
            detail: 'npm i x\n</pre><script>alert(1)</script>',
            action: 'h',
            created: now,
            project: '/p/shop',
          },
        ],
      },
      apps,
      now,
    );
    expect(html).not.toMatch(/<script|<img/i);
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('‮');
    expect(html).toContain('\\u202eevil');
    expect(html).toContain('doyen approve abc123');
    expect(html).toContain('1 thing needs you');
  });

  it('refreshes itself only when asked to', () => {
    expect(renderDashboard(empty, apps, 0)).not.toContain('http-equiv="refresh"');
    expect(renderDashboard(empty, apps, 0, 5)).toContain('http-equiv="refresh" content="5"');
  });
});
