import type { Page } from 'playwright';
import type { Journey } from '../../src/checks/journey.ts';

const rowCount = (page: Page) => page.locator('tbody tr').count();
const submit = (page: Page) => page.getByRole('button', { name: /add appointment/i });

async function pickService(page: Page, name: string): Promise<void> {
  const select = page.getByLabel(/service/i);
  const value = await select.evaluate((el, wanted) => {
    const option = Array.from((el as HTMLSelectElement).options).find((o) =>
      o.textContent?.includes(wanted),
    );
    return option?.value ?? null;
  }, name);
  if (value === null) throw new Error(`No "${name}" option in the service dropdown`);
  await select.selectOption(value);
}

async function errorShown(page: Page): Promise<boolean> {
  const visible = await page.getByRole('alert').filter({ hasText: /\S/ }).count();
  const invalid = await page.locator('[aria-invalid="true"]').count();
  return visible + invalid > 0;
}

export const journey: Journey = async (page, step) => {
  await step('form has labelled name, service and time fields', async () => {
    await page.getByLabel(/patient name/i).waitFor();
    await page.getByLabel(/service/i).waitFor();
    await page.getByLabel(/time/i).waitFor();
    await submit(page).waitFor();
  });

  await step('empty form is rejected with a visible error', async () => {
    const before = await rowCount(page);
    await submit(page).click();
    await page.waitForTimeout(300);
    if ((await rowCount(page)) !== before) throw new Error('A row was added from an empty form');
    if (!(await errorShown(page))) throw new Error('No error message in the page');
  });

  await step('a time outside opening hours is rejected', async () => {
    const before = await rowCount(page);
    await page.getByLabel(/patient name/i).fill('Late Patient');
    await pickService(page, 'Checkup');
    await page.getByLabel(/time/i).fill('20:00');
    await submit(page).click();
    await page.waitForTimeout(300);
    if ((await rowCount(page)) !== before) throw new Error('A 20:00 appointment was accepted');
    if (!(await errorShown(page))) throw new Error('No error message in the page');
  });

  await step('a valid appointment is added to the table', async () => {
    const before = await rowCount(page);
    await page.getByLabel(/patient name/i).fill('Benchmark Patient');
    await pickService(page, 'Whitening');
    await page.getByLabel(/time/i).fill('14:30');
    await submit(page).click();
    await page.locator('tbody tr', { hasText: 'Benchmark Patient' }).waitFor();
    if ((await rowCount(page)) !== before + 1) throw new Error('Row count did not grow by one');
  });

  await step('revenue and appointment count update', async () => {
    const money = async () =>
      Number((await page.getByLabel("Today's revenue").innerText()).replace(/[^\d]/g, ''));
    const before = await money();
    await page.getByLabel(/patient name/i).fill('Benchmark Patient');
    await pickService(page, 'Whitening');
    await page.getByLabel(/time/i).fill('14:30');
    await submit(page).click();
    await page.locator('tbody tr', { hasText: 'Benchmark Patient' }).waitFor();
    const after = await money();
    if (after - before !== 800)
      throw new Error(`Revenue changed by ${after - before}, expected 800`);
    const count = await page.getByLabel('Appointments today').innerText();
    if (count.trim() !== '6') throw new Error(`Appointment count is ${count}, expected 6`);
  });
};
