export function localDate(date = new Date()): string {
  const values = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  return values.map((value, index) => String(value).padStart(index === 0 ? 4 : 2, '0')).join('-');
}
export function dateFromKey(key: string): Date {
  return new Date(`${key}T12:00:00`);
}
export function addDays(key: string, days: number): string {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + days);
  return localDate(date);
}
export function validDate(key: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && localDate(dateFromKey(key)) === key;
}
export function validTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}
export function formatDate(key: string, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-IN', options ?? {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  }).format(dateFromKey(key));
}
export function formatTime(time: string): string {
  if (!time) return 'Time to be confirmed';
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

