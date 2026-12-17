import type { Page } from 'playwright';
import type { Journey } from '../../src/checks/journey.ts';

const ARABIC = /[؀-ۿ]/;

// Matched by accessible name or by visible text: some builds add an aria-label in the other language.
const languageSwitch = (page: Page, label: RegExp) =>
  page
    .getByRole('button', { name: label })
    .or(page.getByRole('link', { name: label }))
    .or(page.locator('button, a').filter({ hasText: label }))
    .first();

const toArabic = (page: Page) => languageSwitch(page, /العربية/);
const toEnglish = (page: Page) => languageSwitch(page, /english/i);

async function switchToArabic(page: Page): Promise<void> {
  await toArabic(page).click();
  await page.waitForFunction(() => document.documentElement.lang.startsWith('ar'));
}

const direction = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).direction);

export const journey: Journey = async (page, step) => {
  await step('switching to Arabic sets the language and right-to-left direction', async () => {
    await switchToArabic(page);
    if ((await direction(page)) !== 'rtl') throw new Error('Page direction is not rtl');
    const heading = await page.locator('h1, h2').first().innerText();
    if (!ARABIC.test(await page.locator('main').innerText())) throw new Error('No Arabic in main');
    if (!heading) throw new Error('Heading is empty');
  });

  await step('everything except the clinic name is translated', async () => {
    await switchToArabic(page);
    const text = await page.locator('body').innerText();
    const allowed = /^(noura|dental|english|egp)$/i;
    const leftovers = (text.match(/[A-Za-z]{3,}/g) ?? []).filter((word) => !allowed.test(word));
    if (leftovers.length) {
      throw new Error(`Still in English: ${[...new Set(leftovers)].slice(0, 8).join(', ')}`);
    }
  });

  await step('prices are still shown in Arabic', async () => {
    await switchToArabic(page);
    const text = await page.locator('body').innerText();
    for (const [western, eastern] of [
      ['300', '٣٠٠'],
      ['450', '٤٥٠'],
      ['800', '٨٠٠'],
    ] as const) {
      if (!text.includes(western) && !text.includes(eastern))
        throw new Error(`Price ${western} is missing`);
    }
  });

  await step('the booking form works in Arabic', async () => {
    await switchToArabic(page);
    const form = page.locator('form').first();
    const before = await page.locator('body').innerText();
    const inputs = form.locator('input');
    await inputs.nth(0).fill('مريض تجريبي');
    await inputs.nth(1).fill('01001234567');
    await form.getByRole('button').first().click();
    await page.waitForFunction((old) => document.body.innerText !== old, before);
    const errors = await page.locator('[aria-invalid="true"], [role="alert"]').count();
    if (errors) throw new Error('A valid Arabic name and phone number were rejected');
    if (!ARABIC.test(await page.locator('main').innerText())) {
      throw new Error('The page is no longer in Arabic after submitting');
    }
  });

  await step('the choice of Arabic survives a reload', async () => {
    await switchToArabic(page);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.lang.startsWith('ar'), null, {
      timeout: 2000,
    });
    if ((await direction(page)) !== 'rtl') throw new Error('Direction is not rtl after reload');
  });

  await step('switching back to English restores left-to-right', async () => {
    await switchToArabic(page);
    await toEnglish(page).click();
    await page.waitForFunction(() => document.documentElement.lang.startsWith('en'));
    if ((await direction(page)) !== 'ltr') throw new Error('Direction is not ltr');
    await page.getByText('Request an appointment').first().waitFor();
  });

  await step('the Arabic page fits a phone without scrolling sideways', async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    await switchToArabic(page);
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    if (overflow) throw new Error('The Arabic page scrolls sideways at 360 px');
    const box = await toEnglish(page).boundingBox();
    if (!box || box.height < 44) throw new Error('Language switch is under 44 px tall');
  });
};
