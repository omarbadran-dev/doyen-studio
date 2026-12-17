/** The salon is open every day between these two times. */
export const OPENING = '10:00';
export const CLOSING = '22:00';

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
