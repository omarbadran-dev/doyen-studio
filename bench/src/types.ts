export type CheckName = 'journey' | 'a11y' | 'mobile' | 'lighthouse';

export interface TaskDef {
  id: string;
  title: string;
  /** Folder name under bench/fixtures that the agent starts from. */
  fixture: string;
  checks: CheckName[];
  /** Hard spending cap for one agent run on this task. */
  maxBudgetUsd: number;
  /** Where the page under test lives, e.g. "#/book". The a11y, phone and Lighthouse checks open it. */
  path?: string;
  /** Another task whose reference solution is applied to the fixture first, so this task starts from finished work. */
  startFrom?: string;
  /** Absolute path of the task folder (filled in by the loader). */
  dir: string;
  prompt: string;
}

export type ArmKind = 'noop' | 'reference' | 'claude';

export interface Arm {
  id: string;
  kind: ArmKind;
  description: string;
  /** Extra `claude` CLI flags that define this arm's setup. */
  claudeArgs?: string[];
  /** Pins the model for this arm; without it the arm runs on the command line's `--model`. */
  model?: string;
  /** Extra environment for the agent process. Shown in the arm list, so nothing hides here. */
  env?: Record<string, string>;
}

export interface AgentInit {
  model: string | null;
  tools: number;
  skills: number;
  plugins: string[];
  mcpServers: string[];
}

export interface AgentResult {
  ran: boolean;
  ok: boolean;
  error?: string;
  /** The account ran out of usage mid-run, so the workspace does not hold the agent's finished work. */
  limitReached: boolean;
  costUsd: number | null;
  turns: number | null;
  durationMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheWriteTokens: number | null;
  permissionDenials: number | null;
  /** The agent's closing message, for tasks graded on what it tells the user. */
  finalText: string | null;
  /** What the agent was actually launched with — proof of arm isolation. */
  init: AgentInit | null;
}

export interface BuildResult {
  installOk: boolean;
  buildOk: boolean;
  log: string;
}

export interface StepResult {
  name: string;
  pass: boolean;
  error?: string;
}

export interface JourneyResult {
  steps: StepResult[];
}

export interface A11yResult {
  critical: number;
  serious: number;
  moderate: number;
  minor: number;
  rules: string[];
}

export interface MobileResult {
  viewportWidth: number;
  horizontalOverflow: boolean;
  interactive: number;
  /** Interactive elements smaller than 44×44 CSS px. */
  smallTargets: number;
}

export interface LighthouseResult {
  performance: number;
  accessibility: number;
  bestPractices: number;
  seo: number;
}

export interface DiffStats {
  filesChanged: number;
  linesAdded: number;
  linesRemoved: number;
}

export interface RunResult {
  runId: string;
  task: string;
  arm: string;
  repeat: number;
  model: string | null;
  agent: AgentResult;
  build: BuildResult;
  journey?: JourneyResult;
  a11y?: A11yResult;
  mobile?: MobileResult;
  lighthouse?: LighthouseResult;
  /** A check that was requested but crashed — reported, never counted as a pass. */
  checkErrors: Record<string, string>;
  diff: DiffStats;
  quality: number;
  /** Set when the run could not be measured; it is reported but never scored. */
  invalid?: string;
  artifactsDir: string;
}
