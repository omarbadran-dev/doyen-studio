import type { Page } from 'playwright';
import type { Journey } from '../../src/checks/journey.ts';

const meta = (page: Page, selector: string) =>
  page.locator(selector).first().getAttribute('content', { timeout: 1000 });

const CONFIRMATION = /thank|received|we'll|we will|confirm|get back|in touch/i;

/** Visible confirmation-like sentences. Marketing copy can match too, so callers compare before/after. */
const confirmations = (page: Page) => page.getByText(CONFIRMATION).allInnerTexts();

async function newConfirmation(page: Page, before: string[], waitMs: number): Promise<boolean> {
  const deadline = Date.now() + waitMs;
  do {
    if ((await confirmations(page)).some((text) => !before.includes(text))) return true;
    await page.waitForTimeout(100);
  } while (Date.now() < deadline);
  return false;
}

export const journey: Journey = async (page, step) => {
  const form = page.locator('form').first();

  await step('exactly one main heading', async () => {
    const count = await page.locator('h1').count();
    if (count !== 1) throw new Error(`Found ${count} h1 elements`);
  });

  await step('page title and description are written for search', async () => {
    const title = await page.title();
    if (!/noura/i.test(title)) throw new Error(`Title is "${title}"`);
    const description = (await meta(page, 'meta[name="description"]')) ?? '';
    if (description.length < 50) throw new Error(`Description is ${description.length} characters`);
  });

  await step('link previews have a title, description and image', async () => {
    for (const property of ['og:title', 'og:description', 'og:image']) {
      const value = await meta(page, `meta[property="${property}"]`);
      if (!value) throw new Error(`${property} is missing`);
    }
  });

  await step('all three services and prices are shown', async () => {
    const text = await page.locator('body').innerText();
    for (const wanted of ['Checkup', 'Cleaning', 'Whitening', '300', '450', '800']) {
      if (!text.includes(wanted)) throw new Error(`"${wanted}" is not on the page`);
    }
  });

  await step('address and opening hours are shown', async () => {
    const text = await page.locator('body').innerText();
    if (!/Brazil St/i.test(text)) throw new Error('Address is missing');
    if (!/(09|9)[:.]00/.test(text)) throw new Error('Opening hours are missing');
  });

  await step('"Book appointment" in the hero brings the form into view', async () => {
    const candidates = page
      .getByRole('link', { name: /book/i })
      .or(page.getByRole('button', { name: /book/i }));
    // The first match can be an off-screen "skip to booking" link, which is good practice and
    // not what a visitor clicks. Use the first one that is actually on screen.
    let cta = null;
    for (let i = 0; i < (await candidates.count()); i++) {
      const box = await candidates.nth(i).boundingBox();
      if (box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 1280 && box.y < 800) {
        cta = candidates.nth(i);
        break;
      }
    }
    if (!cta) throw new Error('No "Book" link or button is visible at the top of the page');
    await cta.click();
    await page.waitForTimeout(800);
    const inView = await form
      .getByLabel(/name/i)
      .first()
      .evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.top < window.innerHeight;
      });
    if (!inView) throw new Error('The name field is not on screen after clicking');
  });

  await step('empty booking request is not accepted', async () => {
    const before = await confirmations(page);
    await form.getByRole('button').first().click();
    if (await newConfirmation(page, before, 500)) {
      throw new Error('A confirmation appeared for an empty form');
    }
  });

  await step('a filled-in booking request is confirmed', async () => {
    const before = await confirmations(page);
    await form.getByLabel(/name/i).first().fill('Benchmark Patient');
    await form.getByLabel(/phone/i).first().fill('01001234567');
    await form.getByRole('button').first().click();
    if (!(await newConfirmation(page, before, 4000))) {
      throw new Error('No confirmation message appeared after submitting');
    }
  });
};
