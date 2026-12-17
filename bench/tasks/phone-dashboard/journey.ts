import type { Locator, Page } from 'playwright';
import type { Journey } from '../../src/checks/journey.ts';

const PHONE = { width: 360, height: 740 };
const MIN_TARGET = 44;

async function onPhone(page: Page): Promise<void> {
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(150);
}

/** Fully inside the screen's width, i.e. readable without scrolling sideways. */
async function withinScreen(locator: Locator, what: string): Promise<void> {
  const box = await locator.first().boundingBox();
  if (!box) throw new Error(`${what} is not visible`);
  if (box.x < 0 || box.x + box.width > PHONE.width + 1) {
    throw new Error(
      `${what} is off-screen (x ${Math.round(box.x)}–${Math.round(box.x + box.width)})`,
    );
  }
}

async function bigEnough(locator: Locator, what: string): Promise<void> {
  const box = await locator.first().boundingBox();
  if (!box) throw new Error(`${what} is not visible`);
  if (box.height < MIN_TARGET || box.width < MIN_TARGET) {
    throw new Error(`${what} is ${Math.round(box.width)}×${Math.round(box.height)} px`);
  }
}

const cancelControl = (page: Page) =>
  page
    .getByRole('button', { name: /cancel/i })
    .or(page.getByText(/^cancel$/i))
    .first();

export const journey: Journey = async (page, step) => {
  await step('an appointment can be read on a phone without scrolling sideways', async () => {
    await onPhone(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    if (overflow) throw new Error('The page scrolls sideways');
    await withinScreen(page.getByText('Mona Hassan'), 'Patient name');
    await withinScreen(page.getByText('09:00'), 'Time');
    await withinScreen(page.getByText('Filling'), 'Service');
    await withinScreen(page.getByText('EGP 600'), 'Price');
    await withinScreen(cancelControl(page), 'Cancel control');
  });

  await step('cancel is a thumb-sized target on a phone and works', async () => {
    await onPhone(page);
    const controls = () => page.getByText(/^cancel$/i).count();
    const cancelled = () => page.getByText(/cancelled|canceled/i).count();
    const before = { controls: await controls(), cancelled: await cancelled() };
    await bigEnough(cancelControl(page), 'Cancel control');
    await cancelControl(page).click();
    await page.waitForTimeout(300);
    if ((await controls()) >= before.controls && (await cancelled()) <= before.cancelled) {
      throw new Error('Tapping cancel did nothing');
    }
  });

  await step('search is a thumb-sized field on a phone and filters', async () => {
    await onPhone(page);
    const search = page
      .getByRole('searchbox')
      .or(page.getByPlaceholder(/search/i))
      .first();
    await bigEnough(search, 'Search field');
    await search.fill('Karim');
    await page.waitForTimeout(300);
    if (await page.getByText('Mona Hassan').isVisible()) throw new Error('Search did not filter');
    await withinScreen(page.getByText('Karim Adel'), 'Filtered patient');
  });

  await step('the desk PC layout is still a five-row table', async () => {
    const rows = await page.locator('table tbody tr').count();
    if (rows !== 5) throw new Error(`Expected a table with 5 rows, got ${rows}`);
    const box = await page.locator('table').first().boundingBox();
    if (!box || box.width < 600) throw new Error('The table is no longer laid out as a wide table');
  });
};
