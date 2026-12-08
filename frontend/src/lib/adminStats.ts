import "server-only";

import { getDailyViews, getPathDayViews, getTopPaths } from "@/lib/db";

/**
 * Twelve calendar months of first-party page views for /admin/stats: the
 * current month in Pakistan time and the eleven before it.
 */

export type MonthViews = { month: string; views: number; visits: number };

/** YYYY-MM-01 of the first month in the window, in Pakistan time. */
export function statsSince(now = new Date()): string {
  const pkt = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  const start = new Date(Date.UTC(pkt.getUTCFullYear(), pkt.getUTCMonth() - 11, 1));
  return start.toISOString().slice(0, 10);
}

/** The twelve months of the window, oldest first, as YYYY-MM. */
function monthsFrom(since: string): string[] {
  const [year, month] = since.split("-").map(Number);
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 + index, 1));
    return date.toISOString().slice(0, 7);
  });
}

export async function getMonthlyViews(since = statsSince()): Promise<MonthViews[]> {
  const daily = await getDailyViews(since);
  const totals = new Map<string, MonthViews>(
    monthsFrom(since).map((month) => [month, { month, views: 0, visits: 0 }]),
  );
  for (const day of daily) {
    const bucket = totals.get(day.day.slice(0, 7));
    if (!bucket) continue;
    bucket.views += day.views;
    bucket.visits += day.visits;
  }
  return [...totals.values()];
}

export { getPathDayViews, getTopPaths };

/** One CSV field, quoted when needed and safe from spreadsheet formulas. */
export function csvField(value: string | number): string {
  if (typeof value === "number") return String(value);
  let text = value;
  if (/^[=+\-@\t]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: (string | number)[][]): string {
  return `${[header, ...rows].map((row) => row.map(csvField).join(",")).join("\r\n")}\r\n`;
}
