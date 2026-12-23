import "server-only";

import { Pool } from "pg";

/**
 * Access to the database the Python pipeline writes.
 *
 * Server components call these directly, so a page view is one indexed SELECT
 * with no API server in between. Every function degrades to an empty result
 * when DATABASE_URL is absent, which keeps `next build` working in CI and on a
 * fresh clone.
 *
 * Reads are the norm here; `mutate` is the one exception, because a newsletter
 * signup is a visitor action and the pipeline is not in the request path for
 * it. Unlike `query`, it propagates failures, since a signup that silently
 * does nothing is worse than an error the caller can report.
 *
 * Production runs on Supabase through its transaction-mode pooler (port 6543),
 * which suits serverless: each function instance holds a small pool and the
 * pooler multiplexes them onto a few real connections. node-postgres sends
 * unnamed statements, which that mode supports. Any plain Postgres works the
 * same way, including a local one.
 */

/**
 * Supabase's pooler serves two modes on one host: 5432 is session mode, where
 * each client holds a real connection for as long as it stays open, and 6543
 * is transaction mode, where clients share connections between statements.
 * A serverless function that goes idle keeps its sockets open, so in session
 * mode every warm instance pins slots it is not using. On 1 Oct 2026 the site
 * was configured with 5432 and idle instances filled all 15 session slots,
 * which locked the pipeline out of the database. Serverless code has no use
 * for a session, so the port is corrected here rather than trusted to the
 * environment variable.
 */
function forTransactionPooler(url: string): string {
  return url.replace(/(\.pooler\.supabase\.com):5432\//, "$1:6543/");
}

const connectionString = forTransactionPooler((process.env.DATABASE_URL ?? "").trim());

type Row = Record<string, unknown>;

// Pooled across hot reloads in development, otherwise every edit leaks a pool.
const globalForPg = globalThis as unknown as { smartsarmayaPool?: Pool };

function getPool(): Pool | null {
  if (!connectionString) return null;
  if (!globalForPg.smartsarmayaPool) {
    globalForPg.smartsarmayaPool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 20_000,
      // Local Postgres normally has no TLS; hosted providers usually require it.
      ssl: /localhost|127\.0\.0\.1/.test(connectionString)
        ? undefined
        : { rejectUnauthorized: false },
    });
  }
  return globalForPg.smartsarmayaPool;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(connectionString);
}

/** Turn a tagged template into a numbered parameter query for node-postgres. */
function toParameterised(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (acc, part, index) => acc + part + (index < values.length ? `$${index + 1}` : ""),
    "",
  );
}

async function runQuery<T>(
  strings: TemplateStringsArray,
  values: unknown[],
): Promise<T[]> {
  const pool = getPool();
  if (!pool) return [];
  const result = await pool.query(toParameterised(strings, values), values);
  return result.rows as T[];
}

/**
 * A failed read degrades to an empty result so one bad section cannot take the
 * page down. A pooled connection occasionally fails on the first try, and an
 * empty section is indistinguishable from missing data, so a transient
 * failure is retried once before giving up.
 */
function query<T = Row>(strings: TemplateStringsArray, ...values: unknown[]) {
  return read<T>(false, strings, ...values);
}

// Price lookups must distinguish a failed query from a genuine missing symbol.
function priceQuery<T>(strings: TemplateStringsArray, ...values: unknown[]) {
  return read<T>(true, strings, ...values);
}

async function read<T>(
  required: boolean,
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<T[]> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await runQuery<T>(strings, values);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const transient =
        message.includes("fetch failed") ||
        message.includes("ECONNRESET") ||
        message.includes("ETIMEDOUT") ||
        message.includes("EAI_AGAIN");

      if (attempt === 0 && transient) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        continue;
      }
      if (required) throw new Error("Price lookup unavailable");
      console.error("[db] query failed");
      return [];
    }
  }
  return [];
}

/**
 * A statement that changes data. Throws when the database is absent or the
 * statement fails, so the caller decides what the visitor is told.
 */
export async function mutate<T = Row>(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<T[]> {
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }
  return runQuery<T>(strings, values);
}

// ---------------------------------------------------------------------------
// types
// ---------------------------------------------------------------------------
export type Quote = {
  symbol: string;
  name: string;
  sector_code: string;
  sector_name: string;
  is_kmi: boolean;
  is_kse100: boolean;
  current_price: number;
  change: number;
  change_pct: number;
  volume: number;
  high: number | null;
  low: number | null;
};

export type StockDetail = Quote & {
  is_kmi30: boolean;
  ldcp: number | null;
  open: number | null;
  rsi_14: number | null;
  sma_20: number | null;
  sma_50: number | null;
  sma_200: number | null;
  support: number | null;
  resistance: number | null;
  high_52w: number | null;
  low_52w: number | null;
  change_1w_pct: number | null;
  change_1m_pct: number | null;
  change_3m_pct: number | null;
  change_1y_pct: number | null;
  volatility_pct: number | null;
  avg_volume_30d: number | null;
  trend: string;
  signal: string;
  quote_at: string | null;
  tech_at: string | null;
};

export type StockNote = {
  symbol: string;
  headline: string;
  overview: string;
  bull_case: string;
  bear_case: string;
  verdict: string;
  updated_at: string;
};

export type IndexSnapshot = {
  name: string;
  day: string;
  value: number;
  change: number;
  change_pct: number;
  sparkline: number[];
};

export type Mover = {
  kind: string;
  rank: number;
  symbol: string;
  name: string;
  price: number;
  change_pct: number;
  volume: number;
  is_kmi: boolean;
};

export type Pick = {
  symbol: string;
  name?: string;
  sector: string;
  summary: string;
  why: string;
  risk?: string;
  current_price: string;
  buy_zone: string;
  exit_target: string;
  rsi?: number | null;
  trend?: string | null;
  signal?: string | null;
  halal_verified?: boolean;
};

export type PicksResult = {
  picks: Pick[];
  pickDate: string | null;
};

export type PayoutRow = {
  symbol: string;
  company: string;
  payout: string;
  book_closure_from: string | null;
  book_closure_to: string | null;
  is_kmi: boolean;
};

export type EventRow = {
  symbol: string;
  company: string;
  event_type: string;
  event_date: string | null;
  event_time: string;
  city: string;
  is_kmi: boolean;
};

export type NewsRow = {
  region: string;
  title: string;
  snippet: string;
  source: string;
  link: string;
};

export type BriefRow = {
  brief_date: string;
  session: string;
  headline: string;
  summary: string;
  body_html: string;
  key_points: string[];
  symbols: string[];
  index_value: number | null;
  index_change_pct: number | null;
  /** When the pipeline wrote this edition, as an ISO instant. */
  updated_at: string | null;
};

export type MapTile = {
  symbol: string;
  name: string;
  sector_code: string;
  sector_name: string;
  price: number;
  change_pct: number;
  volume: number;
  /** Last price x volume. An approximation of value traded; see getMarketMap. */
  value_traded: number;
  is_kmi: boolean;
};

export type MarketMap = {
  tiles: MapTile[];
  advances: number;
  declines: number;
  unchanged: number;
  totalVolume: number;
  totalValue: number;
  updatedAt: string | null;
};

export type Scorecard = {
  total: number;
  winners: number;
  hit_rate: number;
  avg_return: number;
  targets_hit: number;
};

export type TrackedPick = {
  symbol: string;
  timeframe: string;
  sector: string;
  entry_date: string;
  entry_price: number;
  last_price: number;
  return_pct: number;
  days_held: number;
  hit_target: boolean;
  status: string;
};

export type SectorStat = {
  sector_code: string;
  sector_name: string;
  advance: number;
  decline: number;
  turnover: number;
  market_cap_bn: number;
};

// ---------------------------------------------------------------------------
// queries
// ---------------------------------------------------------------------------
const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const maybeNum = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * Normalise a DATE column to a plain `YYYY-MM-DD` string.
 *
 * Both drivers hand back a JavaScript Date for date columns, and stringifying
 * one yields "Sat Sep 05 2026 00:00:00 GMT+0500 (Pakistan Standard Time)".
 * That form silently broke every /brief/<date> URL and the sitemap, so every
 * date leaving this module goes through here.
 */
export function toIsoDay(value: unknown): string {
  if (!value) return "";
  if (value instanceof Date) {
    // Use the local date parts: the column is a calendar day, not an instant,
    // and converting through UTC can shift it backwards.
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return text;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const maybeIsoDay = (value: unknown): string | null => (value ? toIsoDay(value) : null);

/**
 * A timestamptz column as an ISO 8601 instant, or null. Structured data and
 * the sitemap need the "2026-09-17T11:15:00.000Z" form; the stringified Date
 * the drivers return is not parseable by either consumer.
 */
function toIsoInstant(value: unknown): string | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export async function getTickerQuotes(limit = 40): Promise<Quote[]> {
  const rows = await query<Row>`
    SELECT symbol, name, sector_code, sector_name, is_kmi, is_kse100,
           current_price, change, change_pct, volume, high, low
    FROM stocks
    WHERE is_kse100 = true AND current_price > 0
    ORDER BY volume DESC
    LIMIT ${limit}
  `;
  return rows.map(toQuote);
}

function toQuote(row: Row): Quote {
  return {
    symbol: String(row.symbol),
    name: String(row.name ?? ""),
    sector_code: String(row.sector_code ?? ""),
    sector_name: String(row.sector_name ?? ""),
    is_kmi: Boolean(row.is_kmi),
    is_kse100: Boolean(row.is_kse100),
    current_price: num(row.current_price),
    change: num(row.change),
    change_pct: num(row.change_pct),
    volume: num(row.volume),
    high: maybeNum(row.high),
    low: maybeNum(row.low),
  };
}

export async function getIndexSnapshot(name = "KSE100"): Promise<IndexSnapshot | null> {
  const rows = await query<Row>`
    SELECT name, day, value, change, change_pct, sparkline
    FROM market_index
    WHERE name = ${name}
    ORDER BY day DESC
    LIMIT 1
  `;
  if (!rows.length) return null;
  const row = rows[0];
  const spark = Array.isArray(row.sparkline) ? (row.sparkline as unknown[]).map(num) : [];
  return {
    name: String(row.name),
    day: toIsoDay(row.day),
    value: num(row.value),
    change: num(row.change),
    change_pct: num(row.change_pct),
    sparkline: spark,
  };
}

export async function getIndexHistory(name = "KSE100", days = 90): Promise<{ day: string; value: number }[]> {
  const rows = await query<Row>`
    SELECT day, value FROM market_index
    WHERE name = ${name} AND value > 0
    ORDER BY day DESC
    LIMIT ${days}
  `;
  return rows.map((row) => ({ day: toIsoDay(row.day), value: num(row.value) })).reverse();
}

export async function getMovers(kind: string, limit = 5): Promise<Mover[]> {
  const rows = await query<Row>`
    SELECT kind, rank, symbol, name, price, change_pct, volume, is_kmi
    FROM movers WHERE kind = ${kind}
    ORDER BY rank ASC LIMIT ${limit}
  `;
  return rows.map((row) => ({
    kind: String(row.kind),
    rank: num(row.rank),
    symbol: String(row.symbol),
    name: String(row.name ?? ""),
    price: num(row.price),
    change_pct: num(row.change_pct),
    volume: num(row.volume),
    is_kmi: Boolean(row.is_kmi),
  }));
}

/**
 * Latest picks for one sector and horizon. "All" merges the newest row from
 * every sector, deduplicated by symbol.
 */
export async function getTopPicks(
  timeframe: string,
  sector: string,
  limit = 12,
): Promise<PicksResult> {
  if (sector && sector !== "All") {
    const rows = await query<Row>`
      SELECT ai_response_json, pick_date FROM top_picks
      WHERE timeframe = ${timeframe} AND sector = ${sector}
      ORDER BY pick_date DESC LIMIT 1
    `;
    if (!rows.length) return { picks: [], pickDate: null };
    const payload = rows[0].ai_response_json as { picks?: Pick[] } | null;
    return {
      picks: (payload?.picks ?? []).slice(0, limit),
      pickDate: toIsoDay(rows[0].pick_date),
    };
  }

  const rows = await query<Row>`
    SELECT DISTINCT ON (sector) sector, ai_response_json, pick_date
    FROM top_picks
    WHERE timeframe = ${timeframe}
    ORDER BY sector, pick_date DESC
  `;

  const seen = new Set<string>();
  const picks: Pick[] = [];
  let latest: string | null = null;

  for (const row of rows) {
    const date = toIsoDay(row.pick_date);
    if (!latest || date > latest) latest = date;
    const payload = row.ai_response_json as { picks?: Pick[] } | null;
    for (const pick of payload?.picks ?? []) {
      if (seen.has(pick.symbol)) continue;
      seen.add(pick.symbol);
      picks.push(pick);
    }
  }

  return { picks: picks.slice(0, limit), pickDate: latest };
}

export async function getUpcomingPayouts(limit = 20): Promise<PayoutRow[]> {
  const rows = await query<Row>`
    SELECT symbol, company, payout, book_closure_from, book_closure_to, is_kmi
    FROM payouts
    WHERE book_closure_from IS NOT NULL AND book_closure_from >= CURRENT_DATE - 2
    ORDER BY book_closure_from ASC
    LIMIT ${limit}
  `;
  return rows.map((row) => ({
    symbol: String(row.symbol),
    company: String(row.company ?? ""),
    payout: String(row.payout ?? ""),
    book_closure_from: maybeIsoDay(row.book_closure_from),
    book_closure_to: maybeIsoDay(row.book_closure_to),
    is_kmi: Boolean(row.is_kmi),
  }));
}

export async function getUpcomingEvents(limit = 20): Promise<EventRow[]> {
  const rows = await query<Row>`
    SELECT symbol, company, event_type, event_date, event_time, city, is_kmi
    FROM corporate_events
    WHERE event_date IS NOT NULL AND event_date >= CURRENT_DATE
    ORDER BY event_date ASC
    LIMIT ${limit}
  `;
  return rows.map((row) => ({
    symbol: String(row.symbol),
    company: String(row.company ?? ""),
    event_type: String(row.event_type ?? ""),
    event_date: maybeIsoDay(row.event_date),
    event_time: String(row.event_time ?? ""),
    city: String(row.city ?? ""),
    is_kmi: Boolean(row.is_kmi),
  }));
}

export async function getNews(region?: string, limit = 8): Promise<NewsRow[]> {
  const rows = region
    ? await query<Row>`
        SELECT region, title, snippet, source, link FROM news_items
        WHERE region = ${region} ORDER BY id ASC LIMIT ${limit}
      `
    : await query<Row>`
        SELECT region, title, snippet, source, link FROM news_items
        ORDER BY id ASC LIMIT ${limit}
      `;
  return rows.map((row) => ({
    region: String(row.region),
    title: String(row.title ?? ""),
    snippet: String(row.snippet ?? ""),
    source: String(row.source ?? ""),
    link: String(row.link ?? ""),
  }));
}

export async function getLatestBrief(): Promise<BriefRow | null> {
  const rows = await query<Row>`
    SELECT brief_date, session, headline, summary, body_html, key_points,
           symbols, index_value, index_change_pct, updated_at
    FROM daily_briefs
    ORDER BY brief_date DESC, CASE WHEN session = 'closing' THEN 0 ELSE 1 END
    LIMIT 1
  `;
  return rows.length ? toBrief(rows[0]) : null;
}

export async function getBriefByDate(date: string, session?: string): Promise<BriefRow | null> {
  const rows = session
    ? await query<Row>`
        SELECT brief_date, session, headline, summary, body_html, key_points,
               symbols, index_value, index_change_pct, updated_at
        FROM daily_briefs WHERE brief_date = ${date} AND session = ${session} LIMIT 1
      `
    : await query<Row>`
        SELECT brief_date, session, headline, summary, body_html, key_points,
               symbols, index_value, index_change_pct, updated_at
        FROM daily_briefs WHERE brief_date = ${date}
        ORDER BY CASE WHEN session = 'closing' THEN 0 ELSE 1 END LIMIT 1
      `;
  return rows.length ? toBrief(rows[0]) : null;
}

export async function listBriefs(limit = 30): Promise<BriefRow[]> {
  const rows = await query<Row>`
    SELECT brief_date, session, headline, summary, body_html, key_points,
           symbols, index_value, index_change_pct, updated_at
    FROM daily_briefs
    ORDER BY brief_date DESC, CASE WHEN session = 'closing' THEN 0 ELSE 1 END
    LIMIT ${limit}
  `;
  return rows.map(toBrief);
}

function toBrief(row: Row): BriefRow {
  return {
    brief_date: toIsoDay(row.brief_date),
    session: String(row.session),
    headline: String(row.headline ?? ""),
    summary: String(row.summary ?? ""),
    body_html: String(row.body_html ?? ""),
    key_points: Array.isArray(row.key_points) ? (row.key_points as string[]) : [],
    symbols: Array.isArray(row.symbols) ? (row.symbols as string[]) : [],
    index_value: maybeNum(row.index_value),
    index_change_pct: maybeNum(row.index_change_pct),
    updated_at: toIsoInstant(row.updated_at),
  };
}

export async function getStock(symbol: string): Promise<StockDetail | null> {
  const rows = await priceQuery<Row>`
    SELECT * FROM stocks WHERE symbol = ${symbol.toUpperCase()} LIMIT 1
  `;
  if (!rows.length) return null;
  const row = rows[0];
  return {
    ...toQuote(row),
    is_kmi30: Boolean(row.is_kmi30),
    ldcp: maybeNum(row.ldcp),
    open: maybeNum(row.open),
    rsi_14: maybeNum(row.rsi_14),
    sma_20: maybeNum(row.sma_20),
    sma_50: maybeNum(row.sma_50),
    sma_200: maybeNum(row.sma_200),
    support: maybeNum(row.support),
    resistance: maybeNum(row.resistance),
    high_52w: maybeNum(row.high_52w),
    low_52w: maybeNum(row.low_52w),
    change_1w_pct: maybeNum(row.change_1w_pct),
    change_1m_pct: maybeNum(row.change_1m_pct),
    change_3m_pct: maybeNum(row.change_3m_pct),
    change_1y_pct: maybeNum(row.change_1y_pct),
    volatility_pct: maybeNum(row.volatility_pct),
    avg_volume_30d: maybeNum(row.avg_volume_30d),
    trend: String(row.trend ?? ""),
    signal: String(row.signal ?? ""),
    quote_at: row.quote_at ? String(row.quote_at) : null,
    tech_at: row.tech_at ? String(row.tech_at) : null,
  };
}

export async function getStockNote(symbol: string): Promise<StockNote | null> {
  const rows = await query<Row>`
    SELECT symbol, headline, overview, bull_case, bear_case, verdict, updated_at
    FROM stock_notes WHERE symbol = ${symbol.toUpperCase()} LIMIT 1
  `;
  if (!rows.length) return null;
  const row = rows[0];
  return {
    symbol: String(row.symbol),
    headline: String(row.headline ?? ""),
    overview: String(row.overview ?? ""),
    bull_case: String(row.bull_case ?? ""),
    bear_case: String(row.bear_case ?? ""),
    verdict: String(row.verdict ?? ""),
    updated_at: toIsoInstant(row.updated_at) ?? String(row.updated_at),
  };
}

/** Symbols that should get their own indexable page. */
export async function listIndexableSymbols(limit = 400): Promise<
  {
    symbol: string;
    name: string;
    sector_name: string;
    is_kmi: boolean;
    current_price: number;
    change_pct: number;
    quote_at: string | null;
  }[]
> {
  const rows = await query<Row>`
    SELECT symbol, name, sector_name, is_kmi, current_price, change_pct, quote_at
    FROM stocks
    WHERE current_price > 0 AND is_debt = false AND is_etf = false
      AND (is_kse100 = true OR is_kmi = true)
    ORDER BY is_kse100 DESC, volume DESC
    LIMIT ${limit}
  `;
  return rows.map((row) => ({
    symbol: String(row.symbol),
    name: String(row.name ?? ""),
    sector_name: String(row.sector_name ?? ""),
    is_kmi: Boolean(row.is_kmi),
    current_price: num(row.current_price),
    change_pct: num(row.change_pct),
    quote_at: toIsoInstant(row.quote_at),
  }));
}

/**
 * Every ordinary share with a page worth submitting. The directory shows
 * only KSE-100 and KMI names, but movers, briefs and sector peers link to
 * the rest, and "is X halal?" has an answer either way, so the sitemap
 * carries all of them. Rights, preference and ex-entitlement tickers carry
 * no company name in the feed and are excluded by the name check.
 */
export async function listSitemapSymbols(limit = 800): Promise<
  { symbol: string; is_kmi: boolean; quote_at: string | null }[]
> {
  const rows = await query<Row>`
    SELECT symbol, is_kmi, quote_at
    FROM stocks
    WHERE current_price > 0 AND is_debt = false AND is_etf = false
      AND name <> '' AND name <> symbol
      AND name NOT ILIKE '%(right)%' AND name NOT ILIKE '%(pref)%'
    ORDER BY is_kse100 DESC, is_kmi DESC, volume DESC
    LIMIT ${limit}
  `;
  return rows.map((row) => ({
    symbol: String(row.symbol),
    is_kmi: Boolean(row.is_kmi),
    quote_at: toIsoInstant(row.quote_at),
  }));
}

/**
 * Every Shariah-compliant company in a set of PSX sectors, for the sector
 * pages. A sector page that lists all of its constituents is the hub the
 * stock pages were missing: most had one or two inbound links.
 */
export async function listHalalStocksInSectors(sectorCodes: string[], limit = 60): Promise<Quote[]> {
  if (!sectorCodes.length) return [];
  const rows = await query<Row>`
    SELECT symbol, name, sector_code, sector_name, is_kmi, is_kse100,
           current_price, change, change_pct, volume, high, low
    FROM stocks
    WHERE sector_code = ANY(${sectorCodes}) AND is_kmi = true
      AND current_price > 0 AND is_debt = false AND is_etf = false
      AND name <> '' AND name <> symbol
    ORDER BY volume DESC
    LIMIT ${limit}
  `;
  return rows.map(toQuote);
}

/**
 * Other companies in the same PSX sector. Programmatic pages fail to index
 * mainly because nothing links to them, so every stock page links out to its
 * neighbours.
 */
export async function listSectorPeers(
  symbol: string,
  sectorCode: string,
  limit = 6,
): Promise<Quote[]> {
  if (!sectorCode) return [];
  const rows = await query<Row>`
    SELECT symbol, name, sector_code, sector_name, is_kmi, is_kse100,
           current_price, change, change_pct, volume, high, low
    FROM stocks
    WHERE sector_code = ${sectorCode}
      AND symbol <> ${symbol.toUpperCase()}
      AND current_price > 0 AND is_debt = false AND is_etf = false
    ORDER BY volume DESC
    LIMIT ${limit}
  `;
  return rows.map(toQuote);
}

export async function getScorecard(): Promise<Scorecard> {
  const rows = await query<Row>`
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE return_pct > 0)::int AS winners,
           COALESCE(AVG(return_pct), 0) AS avg_return,
           COUNT(*) FILTER (WHERE hit_target)::int AS targets_hit
    FROM pick_track
  `;
  if (!rows.length) return { total: 0, winners: 0, hit_rate: 0, avg_return: 0, targets_hit: 0 };
  const row = rows[0];
  const total = num(row.total);
  const winners = num(row.winners);
  return {
    total,
    winners,
    hit_rate: total ? Math.round((winners / total) * 1000) / 10 : 0,
    avg_return: Math.round(num(row.avg_return) * 100) / 100,
    targets_hit: num(row.targets_hit),
  };
}

export async function getHorizonStats() {
  const rows = await query<Row>`
    SELECT timeframe, COUNT(*) AS entries,
           COUNT(*) FILTER (WHERE status = 'open') AS active,
           COUNT(*) FILTER (WHERE hit_target) AS reached,
           AVG(return_pct) AS mean_return
    FROM pick_track
    GROUP BY timeframe
    ORDER BY timeframe
  `;
  return rows.map(row => ({
    horizon: String(row.timeframe), entries: num(row.entries), active: num(row.active),
    reached: num(row.reached), mean: num(row.mean_return),
  }));
}

export async function getTrackedPicks(limit = 40): Promise<TrackedPick[]> {
  const rows = await query<Row>`
    SELECT symbol, timeframe, sector, entry_date, entry_price, last_price,
           return_pct, days_held, hit_target, status
    FROM pick_track
    ORDER BY entry_date DESC, symbol, timeframe, sector
    LIMIT ${limit}
  `;
  return rows.map((row) => ({
    symbol: String(row.symbol),
    timeframe: String(row.timeframe),
    sector: String(row.sector),
    entry_date: toIsoDay(row.entry_date),
    entry_price: num(row.entry_price),
    last_price: num(row.last_price),
    return_pct: num(row.return_pct),
    days_held: num(row.days_held),
    hit_target: Boolean(row.hit_target),
    status: String(row.status),
  }));
}

export async function getSectorStats(limit = 12): Promise<SectorStat[]> {
  const rows = await query<Row>`
    SELECT sector_code, sector_name, advance, decline, turnover, market_cap_bn
    FROM sector_stats
    WHERE turnover > 0
    ORDER BY turnover DESC
    LIMIT ${limit}
  `;
  return rows.map((row) => ({
    sector_code: String(row.sector_code),
    sector_name: String(row.sector_name ?? ""),
    advance: num(row.advance),
    decline: num(row.decline),
    turnover: num(row.turnover),
    market_cap_bn: num(row.market_cap_bn),
  }));
}

export async function getMarketStats(): Promise<{
  total: number;
  halal: number;
  updatedAt: string | null;
}> {
  const rows = await query<Row>`
    SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE is_kmi)::int AS halal,
           MAX(quote_at) AS updated_at
    FROM stocks WHERE current_price > 0
  `;
  if (!rows.length) return { total: 0, halal: 0, updatedAt: null };
  return {
    total: num(rows[0].total),
    halal: num(rows[0].halal),
    updatedAt: rows[0].updated_at ? String(rows[0].updated_at) : null,
  };
}

/** When the market job last wrote a quote, as an ISO timestamp for the sync status. */
export async function getLastPriceSync(): Promise<string | null> {
  const rows = await query<Row>`
    SELECT MAX(quote_at) AS latest FROM stocks WHERE current_price > 0
  `;
  const latest = rows[0]?.latest;
  if (!latest) return null;
  const at = latest instanceof Date ? latest : new Date(String(latest));
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

/**
 * Every KSE-100 constituent that traded, for the market map.
 *
 * `value_traded` is the last price times the day's volume. The exchange's own
 * turnover figure is the sum of each individual trade's value, which is not in
 * the data we collect, so this is an approximation and is labelled as one
 * wherever it is shown. It is the right size metric regardless: it puts the
 * tiles where the money went, rather than letting a one-rupee share with a
 * huge share count dominate the picture.
 */
export async function getMarketMap(): Promise<MarketMap> {
  const rows = await query<Row>`
    SELECT symbol, name, sector_code, sector_name, is_kmi,
           current_price, change_pct, volume,
           current_price * volume AS value_traded,
           MAX(quote_at) OVER () AS updated_at
    FROM stocks
    WHERE is_kse100 = true AND current_price > 0 AND volume > 0
      -- Ex-entitlement lines (BOPXD, LUCKXD, ...) are the same company trading
      -- separately for a few days, so including them would count it twice and
      -- fill the map with near-duplicate tiles. Same rule as parentSymbol() in
      -- lib/symbols.ts: only a row whose name is just its symbol is one of these.
      AND NOT (name = symbol AND symbol ~ '(XD|XB|XR|NC|WU)$')
    ORDER BY current_price * volume DESC
  `;

  const tiles: MapTile[] = rows.map((row) => ({
    symbol: String(row.symbol),
    name: String(row.name ?? ""),
    sector_code: String(row.sector_code ?? ""),
    sector_name: String(row.sector_name ?? "Unclassified"),
    price: num(row.current_price),
    change_pct: num(row.change_pct),
    volume: num(row.volume),
    value_traded: num(row.value_traded),
    is_kmi: Boolean(row.is_kmi),
  }));

  return {
    tiles,
    advances: tiles.filter((tile) => tile.change_pct > 0).length,
    declines: tiles.filter((tile) => tile.change_pct < 0).length,
    unchanged: tiles.filter((tile) => tile.change_pct === 0).length,
    totalVolume: tiles.reduce((sum, tile) => sum + tile.volume, 0),
    totalValue: tiles.reduce((sum, tile) => sum + tile.value_traded, 0),
    updatedAt: rows.length ? toIsoInstant(rows[0].updated_at) : null,
  };
}

/** Prices and technicals for the interactive analysis endpoints. */
export async function getQuotesFor(symbols: string[]): Promise<StockDetail[]> {
  if (!symbols.length) return [];
  const upper = symbols.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean);
  if (!upper.length) return [];
  const rows = await priceQuery<Row>`
    SELECT * FROM stocks WHERE symbol = ANY(${upper})
  `;
  return rows.map((row) => ({
    ...toQuote(row),
    is_kmi30: Boolean(row.is_kmi30),
    ldcp: maybeNum(row.ldcp),
    open: maybeNum(row.open),
    rsi_14: maybeNum(row.rsi_14),
    sma_20: maybeNum(row.sma_20),
    sma_50: maybeNum(row.sma_50),
    sma_200: maybeNum(row.sma_200),
    support: maybeNum(row.support),
    resistance: maybeNum(row.resistance),
    high_52w: maybeNum(row.high_52w),
    low_52w: maybeNum(row.low_52w),
    change_1w_pct: maybeNum(row.change_1w_pct),
    change_1m_pct: maybeNum(row.change_1m_pct),
    change_3m_pct: maybeNum(row.change_3m_pct),
    change_1y_pct: maybeNum(row.change_1y_pct),
    volatility_pct: maybeNum(row.volatility_pct),
    avg_volume_30d: maybeNum(row.avg_volume_30d),
    trend: String(row.trend ?? ""),
    signal: String(row.signal ?? ""),
    quote_at: row.quote_at ? String(row.quote_at) : null,
    tech_at: row.tech_at ? String(row.tech_at) : null,
  }));
}

export async function searchSymbols(term: string, limit = 8): Promise<
  { symbol: string; name: string; sector_name: string; is_kmi: boolean }[]
> {
  const trimmed = term.trim().toUpperCase();
  if (!trimmed) return [];
  const pattern = `${trimmed}%`;
  const contains = `%${trimmed}%`;
  const rows = await query<Row>`
    SELECT symbol, name, sector_name, is_kmi FROM stocks
    WHERE current_price > 0 AND is_debt = false
      AND (symbol LIKE ${pattern} OR UPPER(name) LIKE ${contains})
    ORDER BY (symbol LIKE ${pattern}) DESC, volume DESC
    LIMIT ${limit}
  `;
  return rows.map((row) => ({
    symbol: String(row.symbol),
    name: String(row.name ?? ""),
    sector_name: String(row.sector_name ?? ""),
    is_kmi: Boolean(row.is_kmi),
  }));
}

export type UpcomingItem = {
  symbol: string;
  kind: "payout" | "meeting";
  /** The payout ("20%(F)") or the meeting type ("AGM"). */
  detail: string;
  /** Book closure start for a payout, the meeting date otherwise. */
  day: string;
};

/** Upcoming book closures and meetings for the given symbols, soonest first. */
export async function getUpcomingFor(symbols: string[]): Promise<UpcomingItem[]> {
  if (!symbols.length) return [];
  const upper = symbols.map((s) => s.toUpperCase());
  const payouts = await query<Row>`
    SELECT symbol, payout, book_closure_from FROM payouts
    WHERE symbol = ANY(${upper}) AND book_closure_from >= CURRENT_DATE
  `;
  const events = await query<Row>`
    SELECT symbol, event_type, event_date FROM corporate_events
    WHERE symbol = ANY(${upper}) AND event_date >= CURRENT_DATE
  `;
  const items: UpcomingItem[] = [
    ...payouts.map((row) => ({
      symbol: String(row.symbol),
      kind: "payout" as const,
      detail: String(row.payout ?? ""),
      day: toIsoDay(row.book_closure_from),
    })),
    ...events.map((row) => ({
      symbol: String(row.symbol),
      kind: "meeting" as const,
      detail: String(row.event_type ?? ""),
      day: toIsoDay(row.event_date),
    })),
  ];
  return items.sort((a, b) => a.day.localeCompare(b.day));
}

/** The same, as one line of prompt context per event, keyed by symbol. */
export async function getEventsFor(symbols: string[]): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const item of await getUpcomingFor(symbols)) {
    out[item.symbol] = out[item.symbol] ?? [];
    out[item.symbol].push(
      item.kind === "payout"
        ? `payout ${item.detail}, book closure ${item.day}`
        : `${item.detail} on ${item.day}`,
    );
  }
  return out;
}

/** Daily closes per symbol, oldest first, as kept by the technicals job. */
export async function getPriceHistories(
  symbols: string[],
): Promise<Record<string, { t: string; v: number; vol?: number }[]>> {
  const upper = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))];
  if (!upper.length) return {};
  const rows = await query<Row>`
    SELECT symbol, series FROM price_history WHERE symbol = ANY(${upper})
  `;
  const out: Record<string, { t: string; v: number; vol?: number }[]> = {};
  for (const row of rows) {
    const raw = typeof row.series === "string" ? JSON.parse(row.series) : row.series;
    out[String(row.symbol)] = (Array.isArray(raw) ? raw : []).flatMap((item: unknown) =>
      Array.isArray(item) && typeof item[0] === "string" && Number.isFinite(Number(item[1]))
        ? [
            Number.isFinite(Number(item[2]))
              ? { t: item[0], v: Number(item[1]), vol: Number(item[2]) }
              : { t: item[0], v: Number(item[1]) },
          ]
        : [],
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// track record: full history, for the CSV download and the research page
// ---------------------------------------------------------------------------

export type TrackRecordRow = {
  symbol: string;
  timeframe: string;
  sector: string;
  entry_date: string;
  entry_price: number;
  exit_target: number | null;
  /** As published with the pick; null when the published list no longer holds it. */
  buy_zone: string | null;
  risk_note: string | null;
  /** open, hit_target or closed, as written by the pipeline. */
  status: string;
  last_price: number;
  return_pct: number;
  days_held: number;
  /** When the pipeline last marked this pick; frozen once it is settled. */
  updated_at: string | null;
};

/**
 * Every tracked pick, newest first, joined to the pick as it was published.
 *
 * Buy zone and risk note are not stored on pick_track; they live in the
 * published list in top_picks for that day, sector and horizon. The lateral
 * join finds the symbol inside that list. If the day's list was regenerated
 * and no longer contains the symbol, both come back null rather than guessed.
 */
export async function getTrackRecordRows(): Promise<TrackRecordRow[]> {
  const rows = await query<Row>`
    SELECT t.symbol, t.timeframe, t.sector, t.entry_date, t.entry_price, t.exit_target,
           t.last_price, t.return_pct, t.days_held, t.status, t.updated_at,
           p.el ->> 'buy_zone' AS buy_zone,
           p.el ->> 'risk' AS risk_note
    FROM pick_track t
    LEFT JOIN top_picks tp
      ON tp.timeframe = t.timeframe
     AND tp.sector = t.sector
     AND tp.pick_date = t.entry_date
    LEFT JOIN LATERAL (
      SELECT el
      FROM jsonb_array_elements(tp.ai_response_json::jsonb -> 'picks') el
      WHERE el ->> 'symbol' = t.symbol
      LIMIT 1
    ) p ON TRUE
    ORDER BY t.entry_date DESC, t.sector ASC, t.timeframe ASC, t.symbol ASC
  `;
  const text = (value: unknown): string | null => {
    if (value === null || value === undefined) return null;
    const trimmed = String(value).trim();
    return trimmed ? trimmed : null;
  };
  return rows.map((row) => ({
    symbol: String(row.symbol),
    timeframe: String(row.timeframe),
    sector: String(row.sector),
    entry_date: toIsoDay(row.entry_date),
    entry_price: num(row.entry_price),
    exit_target: maybeNum(row.exit_target),
    buy_zone: text(row.buy_zone),
    risk_note: text(row.risk_note),
    status: String(row.status),
    last_price: num(row.last_price),
    return_pct: num(row.return_pct),
    days_held: num(row.days_held),
    updated_at: toIsoInstant(row.updated_at),
  }));
}

/** When the pipeline last marked any pick: the "as of" time of the track record. */
export async function getTrackRecordAsOf(): Promise<string | null> {
  const rows = await query<Row>`
    SELECT MAX(updated_at) AS latest FROM pick_track
  `;
  return toIsoInstant(rows[0]?.latest);
}

// ---------------------------------------------------------------------------
// first-party page view counts (no cookies, no IPs, no user agents stored)
// ---------------------------------------------------------------------------

/** Adds one view to a day and path; `visit` is 1 when the view began a visit. */
export async function recordPageView(day: string, path: string, visit: 0 | 1): Promise<void> {
  await mutate`
    INSERT INTO page_views_daily (day, path, views, visits)
    VALUES (${day}, ${path}, 1, ${visit})
    ON CONFLICT (day, path) DO UPDATE
      SET views = page_views_daily.views + 1,
          visits = page_views_daily.visits + EXCLUDED.visits
  `;
}

export type DailyViews = { day: string; views: number; visits: number };
export type PathViews = { path: string; views: number; visits: number };
export type PathDayViews = { day: string; path: string; views: number; visits: number };

/** Site-wide totals per day since a date (inclusive), oldest first. */
export async function getDailyViews(since: string): Promise<DailyViews[]> {
  const rows = await query<Row>`
    SELECT day, SUM(views)::int AS views, SUM(visits)::int AS visits
    FROM page_views_daily
    WHERE day >= ${since}
    GROUP BY day
    ORDER BY day ASC
  `;
  return rows.map((row) => ({
    day: toIsoDay(row.day),
    views: num(row.views),
    visits: num(row.visits),
  }));
}

/** The most viewed paths since a date (inclusive). */
export async function getTopPaths(since: string, limit = 25): Promise<PathViews[]> {
  const rows = await query<Row>`
    SELECT path, SUM(views)::int AS views, SUM(visits)::int AS visits
    FROM page_views_daily
    WHERE day >= ${since}
    GROUP BY path
    ORDER BY views DESC, path ASC
    LIMIT ${limit}
  `;
  return rows.map((row) => ({
    path: String(row.path),
    views: num(row.views),
    visits: num(row.visits),
  }));
}

/** Every day and path since a date (inclusive), for the CSV export. */
export async function getPathDayViews(since: string): Promise<PathDayViews[]> {
  const rows = await query<Row>`
    SELECT day, path, views, visits
    FROM page_views_daily
    WHERE day >= ${since}
    ORDER BY day ASC, path ASC
  `;
  return rows.map((row) => ({
    day: toIsoDay(row.day),
    path: String(row.path),
    views: num(row.views),
    visits: num(row.visits),
  }));
}
