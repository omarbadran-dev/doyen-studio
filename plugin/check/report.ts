export interface Finding {
  area: 'SECRET' | 'PHONE' | 'A11Y' | 'PAGE' | 'BUILD' | 'ARABIC' | 'DESIGN' | 'CSS';
  /** Higher is worse; decides the order. */
  weight: number;
  text: string;
  fix: string;
  /** Worth knowing, but a judgment for the user: reported, never a reason to block. */
  advisory?: boolean;
}

export interface CheckResult {
  findings: Finding[];
  /** What could not be checked, and why. Never silently dropped. */
  notMeasured: string[];
  build: 'ok' | 'failed' | 'skipped' | 'none' | 'reused';
  pages: number;
  seconds: number;
  screenshots: string[];
}

const MAX_LINES = 40;
const MAX_CHARS = 4200; // about 1,200 tokens

export function exitCode(result: CheckResult): 0 | 1 | 2 {
  if (result.findings.some((finding) => !finding.advisory)) return 1;
  return result.build === 'skipped' && result.pages === 0 && result.notMeasured.length ? 2 : 0;
}

export function render(result: CheckResult): string {
  const count = result.findings.filter((finding) => !finding.advisory).length;
  const head = [
    count ? `${count} problem${count > 1 ? 's' : ''}` : 'no problems found',
    `build ${result.build}`,
    `${result.pages} page${result.pages === 1 ? '' : 's'}`,
    `${result.seconds} s`,
  ].join(' · ');
  const lines = [`doyen-check: ${head}`];
  const ordered = [...result.findings].sort(
    (a, b) => Number(a.advisory ?? false) - Number(b.advisory ?? false) || b.weight - a.weight,
  );
  for (const finding of ordered) {
    const area = finding.advisory ? 'NOTE' : finding.area;
    lines.push(`${area.padEnd(7)} ${finding.text}`, `        fix: ${finding.fix}`);
  }
  if (result.screenshots.length) lines.push(`screenshots: ${result.screenshots.join('  ')}`);
  const skipped = ['performance', 'SEO', 'user journeys', ...result.notMeasured];
  lines.push(`not measured: ${skipped.join('; ')}`);
  let text = lines.slice(0, MAX_LINES).join('\n');
  if (lines.length > MAX_LINES) text += `\n… ${lines.length - MAX_LINES} more lines cut`;
  return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}\n… cut` : text;
}
