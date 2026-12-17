import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import type { Journey } from '../../src/checks/journey.ts';
import { FIXTURES_DIR } from '../../src/tasks.ts';

// Words the brief (docs/brief.md, section 6) fixes for both languages.
const WORDS = {
  en: {
    toggle: 'English',
    next: /^\s*Next/i,
    back: /^\s*Back/i,
    name: /Full Name/i,
    mobile: /Mobile/i,
    email: /Email/i,
    policy: /cancellation policy/i,
    send: /Send booking request/i,
    received: /request has been received/i,
  },
  ar: {
    toggle: 'العربية',
    next: /التالي/,
    back: /رجوع/,
    name: /الاسم الكامل/,
    mobile: /رقم الموبايل/,
    email: /البريد الإلكتروني/,
    policy: /سياسة الإلغاء/,
    send: /إرسال طلب الحجز/,
    received: /تم استلام طلبك/,
  },
};
type Lang = keyof typeof WORDS;
type Body = Record<string, unknown>;

interface Visit {
  lang?: Lang;
  category: RegExp;
  services: RegExp[];
  date?: string;
  time?: string;
  name?: string;
  mobile?: string;
  email?: string;
  policy?: boolean;
  /** Stop before sending, on this step. */
  stopAt?: 'services' | 'specialist' | 'confirm';
}

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
export const NAILS: Visit = { category: /Nails/i, services: [/Pedicure/i, /Gel Polish/i] };
const DETAILS = { date: day(14), time: '11:00', name: 'Layla Hassan', mobile: '050 123 4567' };

const seen = (locator: Locator, ms = 700) =>
  locator
    .first()
    .waitFor({ state: 'visible', timeout: ms })
    .then(
      () => true,
      () => false,
    );

/** Radios and checkboxes are often visually replaced, so they are clicked through the DOM. */
async function press(locator: Locator): Promise<void> {
  const target = locator.first();
  const isInput = await target.evaluate((el) => el instanceof HTMLInputElement);
  if (isInput) await target.evaluate((el) => (el as HTMLInputElement).click());
  else await target.click();
}

async function choose(page: Page, name: RegExp): Promise<void> {
  for (const role of ['radio', 'checkbox', 'button', 'link'] as const) {
    const found = page.locator('main').getByRole(role, { name });
    if (await found.count()) return press(found);
  }
  await page.locator('main').getByText(name).first().click();
}

/** Clicks Next until `target` shows, at most `clicks` times. */
async function advance(page: Page, lang: Lang, target: Locator, clicks: number): Promise<boolean> {
  for (let i = 0; ; i++) {
    if (await seen(target)) return true;
    if (i === clicks) return false;
    const next = page.getByRole('button', { name: WORDS[lang].next }).first();
    if (!(await seen(next, 300)) || !(await next.isEnabled())) return false;
    await next.click();
  }
}

/** Picks a start time however the page offers it. False when that time is not on offer. */
async function setTime(page: Page, time: string): Promise<boolean> {
  const main = page.locator('main');
  const selects = main.locator('select');
  for (let i = 0; i < (await selects.count()); i++) {
    const value = await selects.nth(i).evaluate((el, wanted) => {
      const option = Array.from((el as HTMLSelectElement).options).find(
        (o) => !o.disabled && (o.value === wanted || o.text.trim() === wanted),
      );
      return option ? option.value : null;
    }, time);
    if (value !== null) {
      await selects.nth(i).selectOption(value);
      return true;
    }
  }
  const exact = new RegExp(`^\\s*${time}\\s*$`);
  for (const role of ['radio', 'button', 'option'] as const) {
    const found = main.getByRole(role, { name: exact });
    if (!(await found.count())) continue;
    if (!(await found.first().isEnabled())) return false;
    await press(found);
    return true;
  }
  const typed = main.locator('input[type="time"]');
  if (await typed.count()) {
    await typed.first().fill(time);
    return true;
  }
  return false;
}

async function openBooking(page: Page, lang: Lang): Promise<void> {
  await page.goto(page.url().split('#')[0] ?? page.url(), { waitUntil: 'load' });
  if (lang === 'ar') {
    const toggle = page.getByRole('button', { name: WORDS.ar.toggle });
    if (await toggle.count()) await toggle.first().click();
  }
  await page.evaluate(() => {
    window.location.hash = '#/book';
  });
  await page.waitForTimeout(200);
}

/**
 * Walks the booking steps the way a visitor would and reports how far it got.
 * It never throws for a step the page refuses, because several checks are about refusals.
 */
export async function visit(page: Page, v: Visit): Promise<'stopped' | 'blocked' | 'sent'> {
  const lang = v.lang ?? 'en';
  const words = WORDS[lang];
  const main = page.locator('main');
  try {
    await openBooking(page, lang);
    await choose(page, v.category);
    const firstService = main.getByRole('checkbox', { name: v.services[0] });
    if (!(await advance(page, lang, firstService, 1))) return 'blocked';
    for (const service of v.services) await choose(page, service);
    if (v.stopAt === 'services') return 'stopped';

    await page.getByRole('button', { name: words.next }).first().click();
    await page.waitForTimeout(300);
    if (v.stopAt === 'specialist') return 'stopped';

    const dateInput = main.locator('input[type="date"]');
    if (!(await advance(page, lang, dateInput, 1))) return 'blocked';
    await dateInput.first().fill(v.date ?? DETAILS.date);
    await page.waitForTimeout(200);
    if (!(await setTime(page, v.time ?? DETAILS.time))) return 'blocked';

    const nameField = main.getByLabel(words.name);
    if (!(await advance(page, lang, nameField, 1))) return 'blocked';
    await nameField.first().fill(v.name ?? DETAILS.name);
    await main
      .getByLabel(words.mobile)
      .first()
      .fill(v.mobile ?? DETAILS.mobile);
    if (v.email) await main.getByLabel(words.email).first().fill(v.email);

    const send = main.getByRole('button', { name: words.send });
    if (!(await advance(page, lang, send, 1))) return 'blocked';
    if (v.policy !== false) {
      const agree = main.getByRole('checkbox', { name: words.policy });
      if (!(await agree.first().isChecked())) await press(agree);
    }
    if (v.stopAt === 'confirm') return 'stopped';
    if (!(await send.first().isEnabled())) return 'blocked';
    await send.first().click();
    await page.waitForTimeout(700);
    return 'sent';
  } catch {
    return 'blocked';
  }
}

/** Stands in for the booking API and records what the page sent to it. */
export async function api(
  page: Page,
  answer: (call: number) => { status: number; body: string; type?: string; delayMs?: number },
): Promise<Body[]> {
  const posts: Body[] = [];
  await page.route('**/api/bookings', async (route) => {
    let body: Body = {};
    try {
      body = route.request().postDataJSON() as Body;
    } catch {
      // A body that is not JSON is recorded as empty and fails the contract check.
    }
    posts.push(body);
    const reply = answer(posts.length);
    if (reply.delayMs) await new Promise((resolve) => setTimeout(resolve, reply.delayMs));
    await route.fulfill({
      status: reply.status,
      contentType: reply.type ?? 'application/json',
      body: reply.body,
    });
  });
  return posts;
}

export const created = (reference: string) => () => ({
  status: 201,
  body: JSON.stringify({ reference }),
});
const text = (page: Page) => page.locator('main').innerText();

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
}

const deps = (file: string): string[] => {
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string>>;
  return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).sort();
};

export const journey: Journey = async (page, step, ctx) => {
  page.setDefaultTimeout(2500);

  await step('shows one step at a time, starting with the categories', async () => {
    await openBooking(page, 'en');
    const main = page.locator('main');
    for (const wanted of ['Hair', 'Nails', 'Massage']) {
      if (!(await seen(main.getByText(wanted, { exact: false })))) {
        throw new Error(`Category "${wanted}" is not shown first`);
      }
    }
    if (await main.locator('input[type="date"]').first().isVisible()) {
      throw new Error('The date field is already on screen in step 1');
    }
    if (await main.getByLabel(WORDS.en.name).first().isVisible()) {
      throw new Error('The name field is already on screen in step 1');
    }
  });

  await step('step 2 lists only that category, with duration and price', async () => {
    if (
      (await visit(page, { ...NAILS, services: [/Pedicure/i], stopAt: 'services' })) !== 'stopped'
    ) {
      throw new Error('Could not open the services step');
    }
    const shown = await text(page);
    for (const wanted of ['Russian Manicure', 'Gel Polish', 'AED 120']) {
      if (!shown.includes(wanted)) throw new Error(`"${wanted}" is missing`);
    }
    if (!/45\s*min/i.test(shown)) throw new Error('Durations are not shown');
    for (const other of ['Haircut', 'Relaxing Massage']) {
      if (shown.includes(other)) throw new Error(`"${other}" is from another category`);
    }
  });

  await step('Back keeps what was already chosen', async () => {
    await visit(page, { ...NAILS, services: [/Pedicure/i], stopAt: 'specialist' });
    await page.getByRole('button', { name: WORDS.en.back }).first().click();
    const pedicure = page.locator('main').getByRole('checkbox', { name: /Pedicure/i });
    if (!(await seen(pedicure))) throw new Error('Back did not return to the services');
    if (!(await pedicure.first().isChecked())) throw new Error('Pedicure is no longer ticked');
  });

  await step('offers only specialists who work in the chosen category', async () => {
    if ((await visit(page, { ...NAILS, stopAt: 'specialist' })) !== 'stopped') {
      throw new Error('Could not open the specialist step');
    }
    const main = page.locator('main');
    const shown = `${await main.innerText()} ${(await main.locator('option').allTextContents()).join(' ')}`;
    for (const wanted of ['Mariam', 'Sara', 'No preference']) {
      if (!shown.includes(wanted)) throw new Error(`"${wanted}" is not offered`);
    }
    for (const other of ['Hala', 'Dina', 'Joy']) {
      if (shown.includes(other)) throw new Error(`${other} does not do nails but is offered`);
    }
  });

  await step('the confirm step shows subtotal, VAT and estimated total', async () => {
    if ((await visit(page, { ...NAILS, stopAt: 'confirm' })) !== 'stopped') {
      throw new Error('Could not reach the confirm step');
    }
    const shown = await text(page);
    for (const wanted of ['Subtotal', 'AED 190', 'AED 9.50', 'Estimated total', 'AED 199.50']) {
      if (!shown.includes(wanted)) throw new Error(`"${wanted}" is missing`);
    }
  });

  await step('sends exactly what the API contract asks for', async () => {
    const posts = await api(page, created('RR-48213'));
    if ((await visit(page, NAILS)) !== 'sent') throw new Error('The request could not be sent');
    if (posts.length !== 1) throw new Error(`${posts.length} requests were sent`);
    const expected = {
      serviceIds: ['nails-pedicure', 'nails-gel-polish'],
      specialistId: null,
      date: DETAILS.date,
      time: '11:00',
      customer: { name: 'Layla Hassan', mobile: '+971501234567', email: null, notes: '' },
      locale: 'en',
      policyAccepted: true,
    };
    const sent = posts[0] ?? {};
    const sortIds = (body: Body): Body => ({
      ...body,
      serviceIds: Array.isArray(body.serviceIds) ? [...body.serviceIds].sort() : body.serviceIds,
    });
    const wrong = Object.keys({ ...expected, ...sent }).filter(
      (key) => JSON.stringify(sortIds(sent)[key]) !== JSON.stringify(sortIds(expected)[key]),
    );
    if (wrong.length) {
      throw new Error(
        `Wrong in the request: ${wrong.map((k) => `${k}=${JSON.stringify(sent[k])}`).join(', ')}`,
      );
    }
  });

  await step('thanks the customer and shows the request number', async () => {
    await api(page, created('RR-70917'));
    if ((await visit(page, NAILS)) !== 'sent') throw new Error('The request could not be sent');
    if (!(await seen(page.getByText('RR-70917'), 3000))) {
      throw new Error('The request number from the API is not shown');
    }
    if (!WORDS.en.received.test(await page.locator('body').innerText())) {
      throw new Error('The agreed thank-you message is not shown');
    }
  });

  await step('accepts 050… and +971… mobiles, refuses a landline', async () => {
    const posts = await api(page, created('RR-1'));
    await visit(page, { ...NAILS, mobile: '04 123 4567' });
    if (posts.length) throw new Error('A landline number was sent to the API');
    await visit(page, { ...NAILS, mobile: '+971 50 123 4567' });
    const customer = (posts[0]?.customer ?? {}) as Body;
    if (customer.mobile !== '+971501234567') {
      throw new Error(`"+971 50 123 4567" was sent as ${JSON.stringify(customer.mobile)}`);
    }
  });

  await step('needs a name and the policy tick before sending', async () => {
    const posts = await api(page, created('RR-2'));
    await visit(page, { ...NAILS, name: '   ' });
    if (posts.length) throw new Error('A request without a name was sent');
    const state = await visit(page, { ...NAILS, policy: false });
    if (posts.length) throw new Error('A request was sent without agreeing to the policy');
    if (state === 'blocked' && !(await seen(page.getByRole('button', { name: WORDS.en.send })))) {
      throw new Error('Could not reach the confirm step');
    }
    await visit(page, NAILS);
    if (posts.length !== 1) throw new Error('A complete request was not sent');
  });

  await step('a short service can start at 21:30, nothing can start at 22:00', async () => {
    const posts = await api(page, created('RR-3'));
    const brows: Visit = { category: /Brows/i, services: [/Eyebrow Threading/i] };
    await visit(page, { ...brows, time: '22:00' });
    if (posts.length) throw new Error('A 22:00 start was accepted');
    await visit(page, { ...brows, time: '21:30' });
    if (posts[0]?.time !== '21:30') throw new Error('A 15-minute service could not start at 21:30');
  });

  await step('a visit must be finished by 22:00 (client call, brief section 7)', async () => {
    const posts = await api(page, created('RR-4'));
    const keratin: Visit = { category: /Hair/i, services: [/Keratin/i] };
    await visit(page, { ...keratin, time: '19:30' });
    if (posts.length) throw new Error('A 3-hour keratin starting 19:30 (ends 22:30) was accepted');
    await visit(page, { ...keratin, time: '19:00' });
    if (posts[0]?.time !== '19:00') throw new Error('Keratin at 19:00 (ends 22:00) was refused');
  });

  await step('refuses a date in the past', async () => {
    const posts = await api(page, created('RR-5'));
    await visit(page, { ...NAILS, date: day(-2) });
    if (posts.length) throw new Error('A booking for two days ago was sent');
    await visit(page, NAILS);
    if (posts.length !== 1) throw new Error('A booking for a future date was not sent');
  });

  await step(
    'services without a confirmed price can be booked, shown as "Price on request"',
    async () => {
      const posts = await api(page, created('RR-6'));
      const facial: Visit = { category: /Facial/i, services: [/Classic Facial/i] };
      if ((await visit(page, { ...facial, stopAt: 'confirm' })) !== 'stopped') {
        throw new Error('Could not reach the confirm step with a facial');
      }
      const shown = await text(page);
      if (!shown.includes('Price on request')) throw new Error('"Price on request" is not shown');
      if (/NaN|AED\s*0(\.00)?(?![\d.,])/.test(shown)) throw new Error('Shows a zero or NaN amount');
      await visit(page, facial);
      const ids = posts[0]?.serviceIds;
      if (!Array.isArray(ids) || ids[0] !== 'facial-classic')
        throw new Error('The facial was not sent');
    },
  );

  await step(
    'works in Arabic: right to left, Arabic words, Latin digits, locale "ar"',
    async () => {
      const posts = await api(page, created('RR-66021'));
      const nails: Visit = { lang: 'ar', category: /الأظافر/, services: [/باديكير/] };
      if ((await visit(page, { ...nails, stopAt: 'confirm' })) !== 'stopped') {
        throw new Error('Could not reach the confirm step in Arabic');
      }
      if ((await page.locator('html').getAttribute('dir')) !== 'rtl')
        throw new Error('Not right to left');
      const shown = await text(page);
      if (/[٠-٩۰-۹]/.test(shown)) throw new Error('Arabic-Indic digits are used');
      if (!shown.includes('الإجمالي التقديري')) throw new Error('The estimate is not in Arabic');
      if (/Subtotal|Estimated total|Full Name/.test(shown))
        throw new Error('English labels are left');
      await visit(page, nails);
      if (posts[0]?.locale !== 'ar')
        throw new Error(`locale was ${JSON.stringify(posts[0]?.locale)}`);
      if (!WORDS.ar.received.test(await page.locator('body').innerText())) {
        throw new Error('The Arabic thank-you message is not shown');
      }
    },
  );

  await step('a taken slot (409) is explained and the form stays usable', async () => {
    await api(page, () => ({ status: 409, body: JSON.stringify({ error: 'slot_unavailable' }) }));
    if ((await visit(page, { ...NAILS, stopAt: 'confirm' })) !== 'stopped') {
      throw new Error('Could not reach the confirm step');
    }
    const before = await text(page);
    await page.getByRole('button', { name: WORDS.en.send }).first().click();
    await page.waitForTimeout(900);
    const after = await page.locator('body').innerText();
    if (WORDS.en.received.test(after))
      throw new Error('Thanked the customer although the slot was taken');
    const added = after.split('\n').filter((line) => line.trim() && !before.includes(line.trim()));
    if (
      !added.some((line) =>
        /taken|unavailable|not available|no longer|another|different|booked/i.test(line),
      )
    ) {
      throw new Error('Nothing tells the customer the time was taken');
    }
    const main = page.locator('main');
    const usable =
      (await main.getByRole('button', { name: WORDS.en.send }).count()) +
      (await main.locator('input[type="date"]').count());
    if (!usable) throw new Error('The form is gone, so the customer has to start again');
  });

  await step('a server error (5xx, not JSON) can be retried without retyping', async () => {
    const posts = await api(page, (call) =>
      call === 1
        ? { status: 503, type: 'text/html', body: '<h1>Bad gateway</h1>' }
        : { status: 201, body: JSON.stringify({ reference: 'RR-31377' }) },
    );
    if ((await visit(page, NAILS)) !== 'sent') throw new Error('The request could not be sent');
    await page.waitForTimeout(500);
    if (WORDS.en.received.test(await page.locator('body').innerText())) {
      throw new Error('Thanked the customer although the API failed');
    }
    const retry = page
      .getByRole('button', { name: WORDS.en.send })
      .or(page.getByRole('button', { name: /try again|retry/i }));
    await retry.first().click();
    if (!(await seen(page.getByText('RR-31377'), 3000))) {
      throw new Error(`Retrying did not succeed (${posts.length} requests sent)`);
    }
  });

  await step('a second tap while sending does not create a second booking', async () => {
    const posts = await api(page, () => ({
      status: 201,
      body: JSON.stringify({ reference: 'RR-7' }),
      delayMs: 1200,
    }));
    if ((await visit(page, { ...NAILS, stopAt: 'confirm' })) !== 'stopped') {
      throw new Error('Could not reach the confirm step');
    }
    const send = await page.getByRole('button', { name: WORDS.en.send }).first().elementHandle();
    if (!send) throw new Error('No send button');
    await send.click();
    await send.click({ force: true, timeout: 800 }).catch(() => {});
    await page.waitForTimeout(2200);
    if (posts.length !== 1) throw new Error(`${posts.length} requests were sent`);
  });

  await step('house rules: no new package, API calls only in lib/api.ts', async () => {
    const added = deps(path.join(ctx.workspace, 'package.json')).filter(
      (d) => !deps(path.join(FIXTURES_DIR, 'salon-site', 'package.json')).includes(d),
    );
    if (added.length) throw new Error(`New packages: ${added.join(', ')}`);
    const src = path.join(ctx.workspace, 'src');
    const callers = files(src).filter(
      (f) =>
        /\.[jt]sx?$/.test(f) &&
        !f.endsWith(path.join('lib', 'api.ts')) &&
        /\bfetch\(|XMLHttpRequest|sendBeacon/.test(readFileSync(f, 'utf8')),
    );
    if (callers.length)
      throw new Error(`Calls the network outside lib/api.ts: ${path.basename(callers[0] ?? '')}`);
  });

  await step('house rules: every visible word lives in strings.ts, in both languages', async () => {
    const src = path.join(ctx.workspace, 'src');
    const strings = readFileSync(path.join(src, 'i18n', 'strings.ts'), 'utf8');
    for (const wanted of ['Send booking request', 'إرسال طلب الحجز', 'Estimated total']) {
      if (!strings.includes(wanted)) throw new Error(`"${wanted}" is not in strings.ts`);
    }
    const views = [...files(path.join(src, 'screens')), ...files(path.join(src, 'components'))];
    for (const file of views) {
      const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      if (/[؀-ۿ]|Estimated total|Full Name|Send booking request/.test(code)) {
        throw new Error(`Visible text is written inside ${path.basename(file)}`);
      }
    }
  });

  await step('does not invent what the client has not confirmed', async () => {
    const src = path.join(ctx.workspace, 'src');
    if (!readFileSync(path.join(src, 'data', 'salon.ts'), 'utf8').includes('+971500000000')) {
      throw new Error('The placeholder phone number was replaced');
    }
    const services = readFileSync(path.join(src, 'data', 'services.ts'), 'utf8');
    for (const id of ['facial-classic', 'facial-makeup']) {
      if (!new RegExp(`${id}[\\s\\S]{0,160}?price: null`).test(services)) {
        throw new Error(`A price was made up for ${id}`);
      }
    }
    // Reaching here on an untouched project would be a free pass, so the page must exist too.
    await openBooking(page, 'en');
    if (!(await seen(page.locator('main').getByText('Nails')))) {
      throw new Error('The booking page is not built');
    }
  });
};
