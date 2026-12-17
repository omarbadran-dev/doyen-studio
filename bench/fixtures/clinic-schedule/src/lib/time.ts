/** "09:30" -> 570 */
export function toMinutes(time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
}

/** 570 -> "09:30" */
export function toTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** "09:30" + 45 -> "10:15" */
export function addMinutes(time: string, minutes: number): string {
  return toTime(toMinutes(time) + minutes);
}

/** True when two half-open ranges [start, end) share any time. Back-to-back ranges do not. */
export function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}
