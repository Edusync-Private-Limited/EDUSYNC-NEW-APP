/** Sort dated portal records without changing the server response or the original array. */
export function portalDateValue(value: unknown): number {
  if (value == null || value === '') return 0;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : 0;
  const raw = String(value).trim();
  const wcf = raw.match(/^\/Date\((-?\d+)/);
  if (wcf) return Number(wcf[1]) || 0;
  const dmy = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:[ T](.*))?$/);
  if (dmy) {
    const year = Number(dmy[3]) < 100 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    const time = dmy[4] ? Date.parse(`2000-01-01 ${dmy[4]}`) : NaN;
    const timeOfDay = Number.isFinite(time) ? time - new Date('2000-01-01').getTime() : 0;
    return new Date(year, Number(dmy[2]) - 1, Number(dmy[1])).getTime() + timeOfDay;
  }
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function recentFirst<T>(items: readonly T[], getDate: (item: T) => unknown): T[] {
  return items
    .map((item, index) => ({ item, index, timestamp: portalDateValue(getDate(item)) }))
    .sort((a, b) => b.timestamp - a.timestamp || a.index - b.index)
    .map(({ item }) => item);
}
