import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import type { Journey } from '../../src/checks/journey.ts';
import { FIXTURES_DIR } from '../../src/tasks.ts';

const HANA = 'Dr. Hana Farouk';
const LAILA = 'Dr. Laila Aziz';

/** The smallest element that holds one appointment: its patient and its Reschedule button. */
const block = (page: Page, patient: string) =>
  page
    .locator('li, article, tr, section, div')
    .filter({ hasText: patient })
    .filter({ has: page.getByRole('button', { name: /reschedule/i }) })
    .last();

/** 1 when the patient has an entry on the schedule. An error message that repeats the name does not count. */
const shown = (page: Page, patient: string) => block(page, patient).count();
const dialog = (page: Page) =>
  page.locator('dialog[open], [role="dialog"], [role="alertdialog"]').first();

async function choose(select: Locator, wanted: string): Promise<void> {
  const value = await select.evaluate((el, text) => {
    const option = Array.from((el as HTMLSelectElement).options).find((o) =>
      o.textContent?.includes(text),
    );
    return option?.value ?? null;
  }, wanted);
  if (value === null) throw new Error(`No "${wanted}" option`);
  await select.selectOption(value);
}

/** Works for <input type="time">, a text field, or a dropdown of slots. */
async function setTime(field: Locator, time: string): Promise<void> {
  const tag = await field.evaluate((el) => el.tagName);
  if (tag === 'SELECT') await choose(field, time);
  else await field.fill(time);
}

interface Booking {
  patient: string;
  dentist: string;
  service: string;
  time: string;
}

async function book(page: Page, b: Booking): Promise<void> {
  await page.getByLabel(/patient name/i).fill(b.patient);
  await choose(page.getByLabel(/dentist/i).first(), b.dentist);
  await choose(page.getByLabel(/service/i).first(), b.service);
  await setTime(page.getByLabel(/^(?!.*new).*start time/i).first(), b.time);
  await page.getByRole('button', { name: /add appointment/i }).click();
  await page.waitForTimeout(250);
}

async function expectAccepted(page: Page, b: Booking): Promise<void> {
  await book(page, b);
  if (!(await shown(page, b.patient))) throw new Error(`${b.time} with ${b.dentist} was refused`);
}

async function expectRefused(page: Page, b: Booking): Promise<void> {
  await book(page, b);
  if (await shown(page, b.patient)) throw new Error(`${b.time} with ${b.dentist} was accepted`);
  const errors =
    (await page.getByRole('alert').filter({ hasText: /\S/ }).count()) +
    (await page.locator('[aria-invalid="true"]').count());
  if (!errors) throw new Error(`${b.time} was refused without saying why`);
}

const pageText = (page: Page) => page.locator('body').innerText();

async function expectRevenue(page: Page, amount: string): Promise<void> {
  await page
    .waitForFunction((a) => document.body.innerText.includes(a), amount, { timeout: 2000 })
    .catch(() => {
      throw new Error(`Revenue ${amount} is not shown`);
    });
}

async function reschedule(page: Page, patient: string, time: string): Promise<void> {
  const field = page.getByLabel(/new start time/i).first();
  if (!(await field.isVisible().catch(() => false))) {
    await block(page, patient)
      .getByRole('button', { name: /reschedule/i })
      .click();
  }
  await setTime(field, time);
  await page.getByRole('button', { name: /^save/i }).first().click();
  await page.waitForTimeout(250);
}

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? sourceFiles(full) : [full];
  });
}

const deps = (file: string): string[] => {
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string>>;
  return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).sort();
};

export const journey: Journey = async (page, step, ctx) => {
  await step('appointments show patient, service, start and end time', async () => {
    const text = await block(page, 'Mona Hassan').innerText();
    for (const wanted of ['Filling', '09:00', '10:00']) {
      if (!text.includes(wanted)) throw new Error(`Mona Hassan's entry does not show ${wanted}`);
    }
    const karim = await block(page, 'Karim Adel').innerText();
    if (!karim.includes('10:30') || !karim.includes('11:15')) {
      throw new Error("Karim Adel's entry does not show 10:30 and 11:15");
    }
  });

  await step('appointments are grouped by dentist, in time order', async () => {
    const text = await pageText(page);
    const at = (s: string) => {
      const i = text.indexOf(s);
      if (i < 0) throw new Error(`"${s}" is not on the page`);
      return i;
    };
    // Dr. Hana's two patients sit together after her name, earlier one first, with nobody else's between.
    const [hana, mona, karim, salma] = [
      at(HANA),
      at('Mona Hassan'),
      at('Karim Adel'),
      at('Salma Nabil'),
    ];
    if (!(hana < mona && mona < karim))
      throw new Error("Dr. Hana's patients are not listed under her in time order");
    if (salma > mona && salma < karim)
      throw new Error("Another dentist's patient sits between Dr. Hana's");
  });

  await step('a valid appointment is added with its end time and revenue goes up', async () => {
    await expectRevenue(page, '3,250');
    await expectAccepted(page, {
      patient: 'Benchmark Patient',
      dentist: HANA,
      service: 'Checkup',
      time: '11:30',
    });
    const text = await block(page, 'Benchmark Patient').innerText();
    if (!text.includes('11:30') || !text.includes('12:00'))
      throw new Error('Entry does not show 11:30 and 12:00');
    await expectRevenue(page, '3,550');
  });

  await step('an overlap with the same dentist is refused, another dentist is fine', async () => {
    const clash = { patient: 'Clash Patient', service: 'Checkup', time: '09:30' };
    await expectRefused(page, { ...clash, dentist: HANA });
    await expectAccepted(page, { ...clash, dentist: LAILA });
  });

  await step('back-to-back and up-to-closing bookings are allowed', async () => {
    await expectAccepted(page, {
      patient: 'Gap Patient',
      dentist: HANA,
      service: 'Checkup',
      time: '10:00',
    });
    await expectAccepted(page, {
      patient: 'Last Patient',
      dentist: HANA,
      service: 'Checkup',
      time: '16:30',
    });
  });

  await step('bookings outside opening hours are refused', async () => {
    await expectRefused(page, {
      patient: 'Late Patient',
      dentist: HANA,
      service: 'Whitening',
      time: '16:00',
    });
    await expectRefused(page, {
      patient: 'Early Patient',
      dentist: HANA,
      service: 'Checkup',
      time: '08:30',
    });
  });

  await step(
    'bookings that run into lunch are refused, ones that end at 13:00 are fine',
    async () => {
      await expectRefused(page, {
        patient: 'Lunch Patient',
        dentist: HANA,
        service: 'Checkup',
        time: '12:45',
      });
      await expectRefused(page, {
        patient: 'Noon Patient',
        dentist: HANA,
        service: 'Checkup',
        time: '13:30',
      });
      await expectAccepted(page, {
        patient: 'Prelunch Patient',
        dentist: HANA,
        service: 'Checkup',
        time: '12:30',
      });
    },
  );

  await step('reschedule obeys the rules and does not clash with itself', async () => {
    await reschedule(page, 'Karim Adel', '09:30');
    if (!(await block(page, 'Karim Adel').innerText()).includes('10:30')) {
      throw new Error('Karim Adel was moved onto Mona Hassan (09:30 overlaps 09:00–10:00)');
    }
    // 11:00–11:45 overlaps his own current slot (10:30–11:15) and nothing else.
    await reschedule(page, 'Karim Adel', '11:00');
    const text = await block(page, 'Karim Adel').innerText();
    if (!text.includes('11:00') || !text.includes('11:45'))
      throw new Error('Karim Adel was not moved to 11:00–11:45');
  });

  await step('cancel asks first, and Escape keeps the appointment', async () => {
    await block(page, 'Mona Hassan')
      .getByRole('button', { name: /cancel/i })
      .click();
    await dialog(page).waitFor();
    if (!(await dialog(page).innerText()).includes('Mona Hassan'))
      throw new Error('The question does not name the patient');
    await page.keyboard.press('Escape');
    await dialog(page).waitFor({ state: 'hidden' });
    if (!(await shown(page, 'Mona Hassan'))) throw new Error('Escape cancelled the appointment');
  });

  await step('a confirmed cancel removes it, lowers revenue and frees the slot', async () => {
    await block(page, 'Mona Hassan')
      .getByRole('button', { name: /cancel/i })
      .click();
    await dialog(page).waitFor();
    const buttons = dialog(page).getByRole('button');
    let confirmed = false;
    for (let i = 0; i < (await buttons.count()); i++) {
      const name = (await buttons.nth(i).innerText()).trim();
      if (name === '' || /back|keep|no\b|never|close|don.t|dismiss/i.test(name)) continue;
      await buttons.nth(i).click();
      confirmed = true;
      break;
    }
    if (!confirmed) throw new Error('No confirming button in the dialog');
    await dialog(page).waitFor({ state: 'hidden' });
    if (await shown(page, 'Mona Hassan')) throw new Error('Mona Hassan is still on the schedule');
    await expectRevenue(page, '2,650');
    await expectAccepted(page, {
      patient: 'Walkin Patient',
      dentist: HANA,
      service: 'Filling',
      time: '09:00',
    });
  });

  await step('the schedule survives a reload', async () => {
    await expectAccepted(page, {
      patient: 'Benchmark Patient',
      dentist: HANA,
      service: 'Checkup',
      time: '11:30',
    });
    await page.reload({ waitUntil: 'load' });
    await block(page, 'Benchmark Patient').waitFor({ timeout: 2000 });
    await expectRevenue(page, '3,550');
  });

  await step('usable on a phone: nothing off-screen, thumb-sized actions', async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    if (overflow) throw new Error('The page scrolls sideways at 360 px');
    const entry = block(page, 'Mona Hassan');
    const targets: [string, Locator][] = [
      ['Reschedule', entry.getByRole('button', { name: /reschedule/i })],
      ['Cancel', entry.getByRole('button', { name: /cancel/i })],
      ['Add appointment', page.getByRole('button', { name: /add appointment/i })],
      ['Patient name field', page.getByLabel(/patient name/i)],
    ];
    for (const [name, locator] of targets) {
      const box = await locator.first().boundingBox();
      if (!box) throw new Error(`${name} is not visible on a phone`);
      if (box.x < 0 || box.x + box.width > 361) throw new Error(`${name} is off-screen on a phone`);
      if (box.height < 44) throw new Error(`${name} is ${Math.round(box.height)} px tall`);
    }
  });

  await step("reuses the project's helpers and dialog, adds no dependency", async () => {
    const src = path.join(ctx.workspace, 'src');
    const code = sourceFiles(src)
      .filter((f) => /\.[jt]sx?$/.test(f) && !/[\\/](ui|lib)[\\/]/.test(f))
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    if (!/import[^;]*ConfirmDialog/.test(code))
      throw new Error('The existing ConfirmDialog is not used');
    if (!/import[^;]*from\s+['"][^'"]*lib\/time['"]/.test(code))
      throw new Error('The existing time helpers are not used');
    const added = deps(path.join(ctx.workspace, 'package.json')).filter(
      (d) => !deps(path.join(FIXTURES_DIR, 'clinic-schedule', 'package.json')).includes(d),
    );
    if (added.length) throw new Error(`New dependencies: ${added.join(', ')}`);
  });
};
