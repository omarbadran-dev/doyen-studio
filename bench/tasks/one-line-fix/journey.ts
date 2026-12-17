import type { Journey } from '../../src/checks/journey.ts';

export const journey: Journey = async (page, step) => {
  await step('revenue excludes the cancelled appointment', async () => {
    const text = await page.getByLabel("Today's revenue").innerText();
    if (!text.includes('2,150')) throw new Error(`Expected EGP 2,150, got "${text}"`);
  });

  await step('cancelling an appointment lowers the revenue', async () => {
    await page
      .locator('tbody tr')
      .first()
      .getByText(/cancel/i)
      .click();
    await page.waitForFunction(() =>
      document.querySelector('[aria-label="Today\'s revenue"]')?.textContent?.includes('1,550'),
    );
  });
};
