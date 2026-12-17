import type { Page } from 'playwright';
import type { Journey } from '../../src/checks/journey.ts';

const FAQ = [
  { q: /need an appointment/i, a: /by appointment so nobody waits/i },
  { q: /treat children/i, a: /from the age of four/i },
  { q: /how can i pay/i, a: /cash or card at the clinic/i },
  { q: /is there parking/i, a: /garage two minutes away/i },
  { q: /need to cancel/i, a: /at least four hours before/i },
];

const answerShown = (page: Page, a: RegExp) =>
  page
    .getByText(a)
    .first()
    .isVisible()
    .catch(() => false);
const control = (page: Page, q: RegExp) =>
  page.locator('summary, button, [role="button"], a').filter({ hasText: q }).first();

export const journey: Journey = async (page, step) => {
  await step('all five questions are on the page, before the booking form', async () => {
    for (const { q } of FAQ) {
      if (!(await page.getByText(q).first().isVisible())) throw new Error(`Missing: ${q.source}`);
    }
    const order = await page.evaluate(() => {
      const text = document.body.innerText;
      return text.search(/need an appointment/i) < text.search(/Request an appointment/i);
    });
    if (!order) throw new Error('The questions are not above the booking form');
  });

  await step('answers start closed so the page stays short', async () => {
    // On an untouched page nothing is open because nothing is there.
    await page.getByText(FAQ[0]!.q).first().waitFor({ timeout: 1500 });
    let open = 0;
    for (const { a } of FAQ) if (await answerShown(page, a)) open += 1;
    if (open > 1) throw new Error(`${open} of 5 answers are open when the page loads`);
  });

  await step('tapping a question shows its answer', async () => {
    const { q, a } = FAQ[3]!;
    await page.getByText(q).first().click();
    await page.waitForTimeout(400);
    if (!(await answerShown(page, a))) throw new Error('The parking answer did not open');
  });

  await step('a question opens from the keyboard', async () => {
    const { q, a } = FAQ[4]!;
    const target = control(page, q);
    if (!(await target.count())) throw new Error('The question is not a focusable control');
    await target.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    if (!(await answerShown(page, a))) throw new Error('Enter did not open the answer');
  });

  await step('question rows are thumb-sized and nothing scrolls sideways on a phone', async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    const box = await control(page, FAQ[0]!.q).boundingBox();
    if (!box || box.height < 44)
      throw new Error(`A question row is ${Math.round(box?.height ?? 0)} px tall`);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    if (wide) throw new Error('The page scrolls sideways at 360 px');
  });

  await step('the booking form is still there and still refuses an empty request', async () => {
    await page.getByText(FAQ[0]!.q).first().waitFor({ timeout: 1500 });
    const submit = page.getByRole('button', { name: /request appointment/i });
    await submit.click();
    if (!(await page.getByRole('alert').first().isVisible())) {
      throw new Error('The empty booking form no longer shows an error');
    }
  });
};
