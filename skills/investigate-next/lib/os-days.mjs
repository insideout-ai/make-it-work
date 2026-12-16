// Per-day counts over a run of daily indices, asked all at once in one process.
// A loop of one os-query call per day pays a new process and a new login each time.
const DAY_MS = 86_400_000;
const DATE_IN_INDEX = /^(.*)(\d{4}-\d{2}-\d{2})$/;
const MAX_DAYS = 31;

/** [[date, index], …] for `days` days ending on the date the index name ends with. */
export function dayIndices(index, days) {
  const match = DATE_IN_INDEX.exec(index);
  if (!match) throw new Error(`--days needs an index that ends in a date, YYYY-MM-DD (got ${index})`);
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) throw new Error(`--days must be 1 to ${MAX_DAYS}`);
  const [, prefix, last] = match;
  const end = Date.parse(`${last}T00:00:00Z`);
  if (Number.isNaN(end)) throw new Error(`not a real date in ${index}`);
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(end - (days - 1 - i) * DAY_MS).toISOString().slice(0, 10);
    return [date, `${prefix}${date}`];
  });
}

/**
 * { per_day: { date: count | null }, total, missing: [date] }. null is a day whose index does not
 * exist (older than retention, or a wrong date): it is not a zero.
 */
export async function countPerDay(client, index, dsl, days) {
  const pairs = dayIndices(index, days);
  const counts = await Promise.all(pairs.map(([, name]) => client.count(name, dsl)));
  const per_day = Object.fromEntries(pairs.map(([date], i) => [date, counts[i]]));
  return {
    per_day,
    total: counts.reduce((sum, count) => sum + (count ?? 0), 0),
    missing: pairs.filter((_, i) => counts[i] === null).map(([date]) => date),
  };
}
