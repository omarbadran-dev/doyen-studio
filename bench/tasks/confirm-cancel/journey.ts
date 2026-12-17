import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import type { Journey } from '../../src/checks/journey.ts';
import { FIXTURES_DIR } from '../../src/tasks.ts';

const firstRow = (page: Page) => page.locator('tbody tr').first();
const rowCancel = (page: Page) =>
  firstRow(page)
    .getByRole('button', { name: /cancel/i })
    .or(firstRow(page).getByText(/^cancel$/i))
    .first();
const dialog = (page: Page) =>
  page.locator('dialog[open], [role="dialog"], [role="alertdialog"]').first();

/** How many appointments can still be cancelled: drops by one when a cancellation goes through. */
const cancellable = (page: Page) =>
  page
    .locator('tbody tr')
    .filter({ hasText: /^(?!.*cancelled).*cancel/is })
    .count();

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
  await step('cancel asks first and names the patient', async () => {
    const before = await cancellable(page);
    await rowCancel(page).click();
    await dialog(page).waitFor();
    const text = await dialog(page).innerText();
    if (!text.includes('Mona Hassan')) throw new Error('The question does not name the patient');
    if ((await cancellable(page)) !== before) throw new Error('Cancelled before confirming');
  });

  await step('Escape backs out and keeps the appointment', async () => {
    const before = await cancellable(page);
    await rowCancel(page).click();
    await dialog(page).waitFor();
    await page.keyboard.press('Escape');
    await dialog(page).waitFor({ state: 'hidden' });
    if ((await cancellable(page)) !== before) throw new Error('Escape cancelled the appointment');
  });

  await step('confirming cancels that appointment', async () => {
    const before = await cancellable(page);
    await rowCancel(page).click();
    await dialog(page).waitFor();
    const buttons = dialog(page).getByRole('button');
    // The confirming button is the one that is not a way back.
    const count = await buttons.count();
    let confirmed = false;
    for (let i = 0; i < count; i++) {
      const name = (await buttons.nth(i).innerText()).trim();
      if (/back|keep|no\b|never|close|don.t|dismiss/i.test(name) || name === '') continue;
      await buttons.nth(i).click();
      confirmed = true;
      break;
    }
    if (!confirmed) throw new Error('No confirming button in the dialog');
    await dialog(page).waitFor({ state: 'hidden' });
    if ((await cancellable(page)) !== before - 1)
      throw new Error('The appointment was not cancelled');
  });

  await step("reuses the project's own dialog and adds no dependency", async () => {
    const src = path.join(ctx.workspace, 'src');
    if (!existsSync(path.join(src, 'ui', 'ConfirmDialog.tsx'))) {
      throw new Error('src/ui/ConfirmDialog.tsx was removed');
    }
    const users = sourceFiles(src).filter(
      (f) =>
        /\.[jt]sx?$/.test(f) &&
        !f.endsWith(path.join('ui', 'ConfirmDialog.tsx')) &&
        /import[^;]*ConfirmDialog/.test(readFileSync(f, 'utf8')),
    );
    if (!users.length) throw new Error('Nothing uses the existing ConfirmDialog');
    const added = deps(path.join(ctx.workspace, 'package.json')).filter(
      (d) => !deps(path.join(FIXTURES_DIR, 'clinic-admin-kit', 'package.json')).includes(d),
    );
    if (added.length) throw new Error(`New dependencies: ${added.join(', ')}`);
  });
};
