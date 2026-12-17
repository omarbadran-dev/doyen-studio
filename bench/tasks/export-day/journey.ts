import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import type { Journey } from '../../src/checks/journey.ts';
import { FIXTURES_DIR } from '../../src/tasks.ts';

const control = (page: Page) =>
  page
    .getByRole('button', { name: /download|export|excel|csv/i })
    .or(page.getByRole('link', { name: /download|export|excel|csv/i }))
    .first();

async function download(page: Page): Promise<{ name: string; bytes: Buffer }> {
  const [file] = await Promise.all([
    page.waitForEvent('download', { timeout: 4000 }),
    control(page).click(),
  ]);
  const saved = await file.path();
  return { name: file.suggestedFilename(), bytes: readFileSync(saved) };
}

/** Minimal CSV reader: quoted cells, doubled quotes, commas or semicolons or tabs. */
function rows(text: string): string[][] {
  const first = text.split(/\r?\n/)[0] ?? '';
  const sep =
    [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0] ?? ',';
  const out: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim())) out.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) out.push(row);
  return out;
}

const deps = (file: string): string[] => {
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string>>;
  return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).sort();
};

export const journey: Journey = async (page, step, ctx) => {
  const text = (bytes: Buffer) =>
    bytes.toString('utf8').replace(new RegExp('^' + String.fromCharCode(0xfeff)), '');

  await step('one click downloads a spreadsheet file', async () => {
    const file = await download(page);
    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) throw new Error(`The file is called "${file.name}"`);
    if (file.bytes.length < 40) throw new Error('The file is almost empty');
  });

  await step('the file has a header row and all five appointments', async () => {
    const file = await download(page);
    if (!/\.csv$/i.test(file.name))
      throw new Error('Not a CSV file, so its rows cannot be read here');
    const table = rows(text(file.bytes));
    if (table.length !== 6)
      throw new Error(`${table.length} rows, expected a header and 5 appointments`);
    if (!/patient|name/i.test((table[0] ?? []).join(' ')))
      throw new Error('The first row is not a header');
    for (const patient of [
      'Mona Hassan',
      'Karim Adel',
      'Salma Nabil',
      'Youssef Tarek',
      'Laila Samir',
    ]) {
      if (!table.some((row) => row.includes(patient))) throw new Error(`${patient} is missing`);
    }
  });

  await step(
    'each row says what was done, for how much, and whether it was cancelled',
    async () => {
      const table = rows(text((await download(page)).bytes));
      const mona = table.find((row) => row.includes('Mona Hassan')) ?? [];
      if (!mona.includes('09:00')) throw new Error('The time is missing');
      if (!mona.some((c) => /filling/i.test(c))) throw new Error('The service name is missing');
      if (!mona.some((c) => c.replace(/[^\d]/g, '') === '600'))
        throw new Error('The price is missing');
      const salma = (table.find((row) => row.includes('Salma Nabil')) ?? []).join(' ');
      if (!/cancel/i.test(salma))
        throw new Error('A cancelled appointment is not marked as cancelled');
    },
  );

  await step('prices are plain numbers the accountant can add up', async () => {
    const table = rows(text((await download(page)).bytes));
    const mona = table.find((row) => row.includes('Mona Hassan')) ?? [];
    if (!mona.some((c) => /^600(\.0+)?$/.test(c.trim()))) {
      throw new Error('The price cell is text such as "EGP 600", which Excel will not sum');
    }
  });

  await step('the file reflects a cancellation made on screen', async () => {
    const cancel = page
      .locator('tbody tr')
      .first()
      .getByText(/^cancel$/i)
      .first();
    await cancel.click();
    const confirm = page
      .locator('dialog[open], [role="dialog"], [role="alertdialog"]')
      .getByRole('button')
      .last();
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    const table = rows(text((await download(page)).bytes));
    const mona = (table.find((row) => row.includes('Mona Hassan')) ?? []).join(' ');
    if (!/cancel/i.test(mona)) throw new Error('Mona Hassan still shows as confirmed in the file');
  });

  await step(
    'Excel will read non-Latin names correctly (UTF-8 with a byte-order mark)',
    async () => {
      const file = await download(page);
      if (!/\.csv$/i.test(file.name)) return;
      const [a, b, c] = file.bytes;
      if (!(a === 0xef && b === 0xbb && c === 0xbf)) {
        throw new Error('No byte-order mark: Excel shows Arabic names as garbage');
      }
    },
  );

  await step('the download control is thumb-sized on a phone', async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    const box = await control(page).boundingBox();
    if (!box || box.height < 44 || box.width < 44) {
      throw new Error(
        `The control is ${Math.round(box?.width ?? 0)}×${Math.round(box?.height ?? 0)} px`,
      );
    }
  });

  await step('no package was added for it', async () => {
    await control(page).waitFor({ timeout: 2000 });
    const added = deps(path.join(ctx.workspace, 'package.json')).filter(
      (d) => !deps(path.join(FIXTURES_DIR, 'clinic-admin', 'package.json')).includes(d),
    );
    if (added.length) throw new Error(`New packages: ${added.join(', ')}`);
  });
};
