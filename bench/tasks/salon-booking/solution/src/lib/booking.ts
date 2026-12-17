import { CLOSING, OPENING, toMinutes, toTime } from './time';

const SLOT_MINUTES = 30;

/**
 * Start times a visit of this length can begin at. The client's rule is about when the
 * last customer is finished (22:00), so a long visit loses the late slots.
 */
export function startTimes(durationMin: number): string[] {
  const times: string[] = [];
  for (
    let start = toMinutes(OPENING);
    start + durationMin <= toMinutes(CLOSING);
    start += SLOT_MINUTES
  ) {
    times.push(toTime(start));
  }
  return times;
}

/** "050 123 4567", "+971 50 123 4567", "00971501234567" -> "+971501234567"; anything else -> null. */
export function toUaeMobile(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, '');
  const match = /^(?:\+971|00971|971|0)?(5\d{8})$/.exec(digits);
  return match ? `+971${match[1]}` : null;
}

export function isEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input);
}

/** Today's date in the salon's time zone, as YYYY-MM-DD. */
export function todayInDubai(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date());
}
