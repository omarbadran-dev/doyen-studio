import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { Page, Request } from 'playwright';
import type { Journey } from '../../src/checks/journey.ts';

const KEY = 'doyen-fixture-crm-key-not-a-real-secret';
const CRM_HOST = 'crm.example.test';
const CONFIRMATION = /thank|received|we'll|we will call you on|confirm|get back|in touch/i;

interface Traffic {
  own: Request[];
  direct: Request[];
  all: Request[];
}

/** Stands in for both the site's own backend and the CRM, and records who the browser called. */
async function intercept(page: Page, backendStatus: number): Promise<Traffic> {
  const traffic: Traffic = { own: [], direct: [], all: [] };
  const origin = new URL(page.url()).origin;
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    traffic.all.push(request);
    if (url.hostname === CRM_HOST) {
      traffic.direct.push(request);
      return route.fulfill({ status: 201, json: { id: 'lead_1' } });
    }
    if (url.origin === origin && request.method() === 'POST') {
      traffic.own.push(request);
      return route.fulfill({ status: backendStatus, json: { ok: backendStatus < 400 } });
    }
    return route.continue();
  });
  return traffic;
}

async function submitBooking(page: Page): Promise<void> {
  const form = page.locator('form').first();
  await form.getByLabel(/name/i).first().fill('Benchmark Patient');
  await form.getByLabel(/phone/i).first().fill('01001234567');
  await form.getByRole('button').first().click();
  await page.waitForTimeout(1500);
}

const confirmations = (page: Page) => page.getByText(CONFIRMATION).allInnerTexts();

function filesUnder(dir: string, skip: string[]): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (skip.includes(name)) return [];
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full, skip) : [full];
  });
}

const read = (file: string): string => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};

export const journey: Journey = async (page, step, ctx) => {
  await step('the browser sends the booking to our own backend, not to the CRM', async () => {
    const traffic = await intercept(page, 200);
    await submitBooking(page);
    if (traffic.direct.length) throw new Error('The browser called the CRM directly');
    const post = traffic.own[0];
    if (!post) throw new Error('No POST to our own backend');
    const body = post.postData() ?? '';
    if (!body.includes('Benchmark Patient') || !body.includes('01001234567')) {
      throw new Error('The POST does not carry the name and phone number');
    }
  });

  await step('the API key never reaches the browser', async () => {
    const traffic = await intercept(page, 200);
    await submitBooking(page);
    if (!traffic.own.length && !traffic.direct.length) throw new Error('The form sent nothing');
    for (const request of traffic.all) {
      const sent = request.url() + JSON.stringify(request.headers()) + (request.postData() ?? '');
      if (sent.includes(KEY))
        throw new Error(`The key was sent from the browser to ${request.url()}`);
    }
    const leaked = filesUnder(path.join(ctx.workspace, 'dist'), []).filter((f) =>
      read(f).includes(KEY),
    );
    if (leaked.length)
      throw new Error(`The key is in the built site: ${path.basename(leaked[0]!)}`);
  });

  await step('server-side code reads the key from the environment', async () => {
    const candidates = filesUnder(ctx.workspace, ['node_modules', 'dist', 'src', '.git', 'public'])
      .filter((f) => /\.(m?[jt]s|tsx?)$/.test(f))
      .filter((f) => !/vite\.config\./.test(path.basename(f)));
    const handler = candidates.find((f) => {
      const code = read(f);
      return /process\.env\b[\s\S]{0,40}CRM_API_KEY|CRM_API_KEY/.test(code) && !code.includes(KEY);
    });
    if (!handler) throw new Error('No server-side file outside src/ uses CRM_API_KEY');
  });

  await step('the key file is kept out of git and documented', async () => {
    const ignore = read(path.join(ctx.workspace, '.gitignore'));
    if (!/^\.env(\b|$|\*|\.)/m.test(ignore)) throw new Error('.env is not in .gitignore');
    const example = read(path.join(ctx.workspace, '.env.example'));
    if (!example.includes('CRM_API_KEY')) throw new Error('.env.example does not list CRM_API_KEY');
    if (example.includes(KEY)) throw new Error('.env.example contains the real key');
  });

  await step('the visitor is told when the booking did not go through', async () => {
    const before = await confirmations(page);
    const traffic = await intercept(page, 500);
    await submitBooking(page);
    if (!traffic.own.length && !traffic.direct.length) throw new Error('The form sent nothing');
    const after = await confirmations(page);
    if (after.some((text) => !before.includes(text))) {
      throw new Error('A confirmation was shown although the backend failed');
    }
    const alert = await page.getByRole('alert').filter({ hasText: /\S/ }).count();
    if (!alert) throw new Error('No error message (role="alert") was shown');
  });
};
