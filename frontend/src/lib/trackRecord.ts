import "server-only";

import {
  getIndexHistory,
  getTrackRecordRows,
  type TrackRecordRow,
} from "@/lib/db";

/**
 * Everything derived from the track record lives here, so the track record
 * page, the research page and the CSV download all count the same way.
 *
 * Definitions (the research page explains them in prose):
 *
 * - A tracked pick is one row of pick_track: one symbol, horizon and sector on
 *   one pick date. The same company picked again on a later day is a new pick.
 * - Return since pick is (last marked price - price at pick) / price at pick,
 *   price only: no dividends, brokerage, CDC charges or tax.
 * - A pick closes when a mark reaches its target (status hit_target) or when it
 *   has been tracked for 365 days (status closed). After that its last price
 *   and update time are frozen, so they are the close price and close date.
 * - The benchmark is the KSE-100 over the same window: from the last close
 *   before the pick date to the close that matches the pick's last mark.
 */

/** PSX closes at 15:30 Pakistan time; marks taken earlier used the previous close. */
const PSX_CLOSE_MINUTES = 15 * 60 + 30;
const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;

export const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  hit_target: "Target reached",
  closed: "Closed at 365 days",
};

export const HORIZON_LABEL: Record<string, string> = {
  daily: "Short term",
  monthly: "Medium term",
  yearly: "Long term",
};

/** Pakistan calendar day and whether the instant falls after the PSX close. */
function pktMark(iso: string): { day: string; afterClose: boolean } | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const pkt = new Date(at.getTime() + PKT_OFFSET_MS);
  const minutes = pkt.getUTCHours() * 60 + pkt.getUTCMinutes();
  return { day: pkt.toISOString().slice(0, 10), afterClose: minutes >= PSX_CLOSE_MINUTES };
}

/** Close date for a settled pick, as a Pakistan calendar day; null while open. */
export function closeDate(row: TrackRecordRow): string | null {
  if (row.status === "open" || !row.updated_at) return null;
  return pktMark(row.updated_at)?.day ?? null;
}

type IndexPoint = { day: string; value: number };

/** Index of the last point whose day is <= day (or < day when strict). */
function lastAtOrBefore(series: IndexPoint[], day: string, strict: boolean): number | null {
  let lo = 0;
  let hi = series.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const ok = strict ? series[mid].day < day : series[mid].day <= day;
    if (ok) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found >= 0 ? series[found].value : null;
}

/** KSE-100 return over the pick's window, in percent, or null without data. */
function benchmarkReturn(row: TrackRecordRow, series: IndexPoint[]): number | null {
  if (!row.updated_at) return null;
  const mark = pktMark(row.updated_at);
  if (!mark) return null;
  const start = lastAtOrBefore(series, row.entry_date, true);
  const end = lastAtOrBefore(series, mark.day, !mark.afterClose);
  if (!start || !end || start <= 0) return null;
  return (end / start - 1) * 100;
}

export type BenchmarkGroup = {
  label: string;
  picks: number;
  avgPickReturn: number;
  avgIndexReturn: number;
  avgExcess: number;
  /** Share of picks whose return beat the KSE-100 over the same window, in percent. */
  beatIndexPct: number;
};

export type TrackRecordStats = {
  total: number;
  open: number;
  hitTarget: number;
  closed365: number;
  firstPickDate: string | null;
  lastPickDate: string | null;
  /** Picks that have an index value at both ends of their window. */
  benchmark: BenchmarkGroup | null;
  benchmarkByHorizon: BenchmarkGroup[];
};

const round = (value: number, places = 2): number => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

function summarise(label: string, pairs: { pick: number; index: number }[]): BenchmarkGroup | null {
  if (!pairs.length) return null;
  const n = pairs.length;
  const sumPick = pairs.reduce((acc, item) => acc + item.pick, 0);
  const sumIndex = pairs.reduce((acc, item) => acc + item.index, 0);
  const beat = pairs.filter((item) => item.pick > item.index).length;
  return {
    label,
    picks: n,
    avgPickReturn: round(sumPick / n),
    avgIndexReturn: round(sumIndex / n),
    avgExcess: round((sumPick - sumIndex) / n),
    beatIndexPct: round((beat / n) * 100, 1),
  };
}

export async function getTrackRecordStats(): Promise<TrackRecordStats> {
  const [rows, series] = await Promise.all([
    getTrackRecordRows(),
    // Far more than the record needs; the window starts at the first pick.
    getIndexHistory("KSE100", 5000),
  ]);

  const dates = rows.map((row) => row.entry_date).filter(Boolean).sort();
  const pairs: { pick: number; index: number; horizon: string }[] = [];
  for (const row of rows) {
    const index = benchmarkReturn(row, series);
    if (index === null) continue;
    pairs.push({ pick: row.return_pct, index, horizon: row.timeframe });
  }

  const horizons = ["daily", "monthly", "yearly"];
  return {
    total: rows.length,
    open: rows.filter((row) => row.status === "open").length,
    hitTarget: rows.filter((row) => row.status === "hit_target").length,
    closed365: rows.filter((row) => row.status === "closed").length,
    firstPickDate: dates[0] ?? null,
    lastPickDate: dates[dates.length - 1] ?? null,
    benchmark: summarise("All horizons", pairs),
    benchmarkByHorizon: horizons
      .map((horizon) =>
        summarise(
          HORIZON_LABEL[horizon] ?? horizon,
          pairs.filter((pair) => pair.horizon === horizon),
        ),
      )
      .filter((group): group is BenchmarkGroup => group !== null),
  };
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

export const CSV_COLUMNS = [
  "symbol",
  "sector",
  "horizon",
  "pick_date",
  "price_at_pick",
  "buy_zone",
  "target",
  "risk_note",
  "status",
  "close_date",
  "close_price",
  "latest_price",
  "return_since_pick_pct",
] as const;

/**
 * One CSV field. Quoted when it holds a comma, quote or line break. Text that
 * a spreadsheet would run as a formula (=, +, -, @ at the start) is prefixed
 * with an apostrophe, because the risk note is model-written text.
 */
function field(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = value.replace(/\r?\n/g, " ").trim();
  if (/^[=+\-@\t]/.test(text)) text = `'${text}`;
  return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** "1,234.00 - 1,272.00" as published, without thousands separators. */
function plainBuyZone(value: string | null): string | null {
  return value ? value.replace(/,/g, "") : null;
}

export function trackRecordCsv(rows: TrackRecordRow[]): string {
  const lines = [CSV_COLUMNS.join(",")];
  for (const row of rows) {
    const settled = row.status !== "open";
    lines.push(
      [
        field(row.symbol),
        field(row.sector),
        field(row.timeframe),
        field(row.entry_date),
        field(row.entry_price),
        field(plainBuyZone(row.buy_zone)),
        field(row.exit_target),
        field(row.risk_note),
        field(row.status),
        field(closeDate(row)),
        field(settled ? row.last_price : null),
        field(row.last_price),
        field(row.return_pct),
      ].join(","),
    );
  }
  // CRLF is what RFC 4180 and Excel expect.
  return `${lines.join("\r\n")}\r\n`;
}
