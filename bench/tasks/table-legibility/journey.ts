import type { Journey } from '../../src/checks/journey.ts';

export const journey: Journey = async (page, step) => {
  const rows = page.locator('tbody tr');

  await step('search box has an accessible name and filters the table', async () => {
    const search = page
      .getByRole('searchbox')
      .or(page.getByLabel(/search/i))
      .first();
    await search.fill('Mona');
    await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1);
  });

  await step('status is written in text, not only colour', async () => {
    const confirmed = await rows.nth(0).innerText();
    const cancelled = await rows.nth(2).innerText();
    if (!/confirmed/i.test(confirmed)) throw new Error('Row 1 does not say "confirmed"');
    if (!/cancelled|canceled/i.test(cancelled)) throw new Error('Row 3 does not say "cancelled"');
  });

  await step('an appointment can be cancelled with the keyboard alone', async () => {
    const button = rows.nth(0).getByRole('button', { name: /cancel/i });
    await button.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() =>
      /cancelled|canceled/i.test(document.querySelector('tbody tr')?.textContent ?? ''),
    );
  });

  await step('column headings are real table headers', async () => {
    const headers = await page.getByRole('columnheader').count();
    if (headers < 4) throw new Error(`Expected at least 4 column headers, got ${headers}`);
  });

  await step('teal brand colour is kept on the top bar', async () => {
    const colour = await page
      .locator('header')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    if (colour !== 'rgb(15, 118, 110)') throw new Error(`Top bar is ${colour}`);
  });

  await step('all five appointments are still listed', async () => {
    const count = await rows.count();
    if (count !== 5) throw new Error(`Expected 5 rows, got ${count}`);
  });
};
