import { pathToFileURL } from 'node:url';
import path from 'node:path';
import type { Page } from 'playwright';
import type { JourneyResult, StepResult, TaskDef } from '../types.ts';

export type Step = (name: string, fn: () => Promise<void>) => Promise<void>;

export interface JourneyContext {
  /** The project the agent worked on, already built (dist/ exists). */
  workspace: string;
  /** The agent's closing message to the user ("" when no agent ran and the task has no answer.md). */
  answer: string;
}

/** Signature every task's journey.ts must export as `journey`. */
export type Journey = (page: Page, step: Step, ctx: JourneyContext) => Promise<void>;

function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split('\n')[0]?.slice(0, 300) ?? '';
}

export async function runJourney(
  task: TaskDef,
  page: Page,
  url: string,
  workspace: string,
  answer: string,
): Promise<JourneyResult> {
  const mod = (await import(pathToFileURL(path.join(task.dir, 'journey.ts')).href)) as {
    journey: Journey;
  };
  const steps: StepResult[] = [];
  // Each step starts from a fresh page load so one failure cannot cascade into the next.
  const step: Step = async (name, fn) => {
    try {
      await page.unrouteAll();
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(url, { waitUntil: 'load' });
      // Saved preferences from an earlier step (language, theme) must not leak into this one.
      await page.context().clearCookies();
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
      await page.goto(url, { waitUntil: 'load' });
      await fn();
      steps.push({ name, pass: true });
    } catch (error) {
      steps.push({ name, pass: false, error: firstLine(error) });
    }
  };
  page.setDefaultTimeout(5000);
  await mod.journey(page, step, { workspace, answer });
  return { steps };
}
