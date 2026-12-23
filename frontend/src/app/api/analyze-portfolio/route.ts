import { marketCall, recent, validNarrative } from "@/lib/research";
import { NextResponse } from "next/server";
import { getEventsFor, getNews, getQuotesFor, isDatabaseConfigured } from "@/lib/db";
import { AiUnavailableError, completeJson, isAiConfigured } from "@/lib/ai";
import { PORTFOLIO_SYSTEM, portfolioUser } from "@/lib/prompts";
import { checkRateLimit, clientKey, reserveAI } from "@/lib/ratelimit";

/**
 * Portfolio audit.
 *
 * Prices, profit and loss, weights and concentration are all computed here from
 * the database. The model receives finished numbers and writes only the
 * reasoning, so it cannot invent a price. If the model is unavailable the
 * numeric report is still returned, with a rules-based action per holding.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_HOLDINGS = 8;

const HORIZON_LABEL: Record<string, string> = {
  short: "short term, 1 to 4 weeks",
  medium: "medium term, 1 to 6 months",
  long: "long term, a year or more",
};

type Body = {
  shares?: { symbol?: unknown; buy_price?: unknown; quantity?: unknown }[];
  horizon?: unknown;
  commentary?: boolean;
};

type ModelResponse = { verdict?: string; risk_summary?: string; next_steps?: string[] };

export async function POST(request: Request) {
  const limit = checkRateLimit(clientKey(request.headers));
  if (!limit.ok) {
    return NextResponse.json(
      { error: limit.reason ?? "Rate limit reached." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Market data is not configured on this deployment." },
      { status: 503 },
    );
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const raw = Array.isArray(body?.shares) ? body.shares : [];
  if (!raw.length) {
    return NextResponse.json({ error: "Add at least one holding." }, { status: 400 });
  }
  if (raw.length > MAX_HOLDINGS) {
    return NextResponse.json(
      { error: `You can analyse up to ${MAX_HOLDINGS} holdings at a time.` },
      { status: 400 },
    );
  }

  const shares: { symbol: string; buyPrice: number; quantity: number }[] = [];
  for (const item of raw) {
    const symbol = typeof item?.symbol === "string" ? item.symbol.trim().toUpperCase() : "";
    const buyPrice = item?.buy_price;
    const quantity = item?.quantity;
    if (!/^[A-Z0-9]{1,20}$/.test(symbol) || typeof buyPrice !== "number" ||
        !Number.isFinite(buyPrice) || buyPrice <= 0 || buyPrice > 100_000_000) {
      return NextResponse.json({ error: `Check the symbol and PKR buy price in row ${shares.length + 1}.` }, { status: 400 });
    }
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity <= 0 || quantity > 100_000_000) {
      return NextResponse.json({ error: `Enter a whole quantity for ${symbol}.` }, { status: 400 });
    }
    shares.push({ symbol, buyPrice, quantity });
  }

  const quotes = await getQuotesFor(shares.map((share) => share.symbol)).catch(() => null);
  if (!quotes) return NextResponse.json({ error: "Prices are temporarily unavailable. Please retry." }, { status: 503 });
  const bySymbol = new Map(quotes.map((quote) => [quote.symbol, quote]));

  const missing = shares.filter((share) => !((bySymbol.get(share.symbol)?.current_price ?? 0) > 0)).map((share) => share.symbol);
  if (missing.length) {
    return NextResponse.json(
      { error: `No audit calculated. Check these unpriced symbols: ${missing.join(", ")}.` },
      { status: 400 },
    );
  }

  const horizon = typeof body.horizon === "string" && Object.hasOwn(HORIZON_LABEL, body.horizon) ? body.horizon : "medium";
  const horizonLabel = HORIZON_LABEL[horizon] ?? HORIZON_LABEL.medium;

  const priced = shares
    .map((share) => {
      const quote = bySymbol.get(share.symbol)!;
      const invested = share.buyPrice * share.quantity;
      const marketValue = quote.current_price * share.quantity;
      const pl = marketValue - invested;
      return {
        share,
        quote,
        invested,
        marketValue,
        pl,
        plPct: invested > 0 ? (pl / invested) * 100 : null,
      };
    });

  const totalInvested = priced.reduce((sum, row) => sum + row.invested, 0);
  const totalValue = priced.reduce((sum, row) => sum + row.marketValue, 0);
  const halalValue = priced
    .filter((row) => row.quote.is_kmi)
    .reduce((sum, row) => sum + row.marketValue, 0);

  const sectorTotals = new Map<string, number>();
  for (const row of priced) {
    const sector = row.quote.sector_name || "Unclassified";
    sectorTotals.set(sector, (sectorTotals.get(sector) ?? 0) + row.marketValue);
  }
  const topSector = [...sectorTotals.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["—", 0];

  // Fetch timestamps describe our snapshot, not the exchange trade time.
  const fresh = priced.every(({ quote }) => recent(quote.quote_at, 24));
  const oldest = priced.map(({ quote }) => Date.parse(quote.quote_at ?? ""));
  const snapshot = oldest.every(Number.isFinite)
    ? new Date(Math.min(...oldest)).toLocaleString("en-GB", { timeZone: "Asia/Karachi" }) + " PKT"
    : "unknown";
  const useAI = body.commentary === true && fresh && isAiConfigured() && reserveAI();
  const [events, news] = await Promise.all([
    getEventsFor(priced.map((row) => row.share.symbol)),
    useAI ? getNews(undefined, 8) : [],
  ]);

  const holdingsBlock = priced
    .map((row) => {
      const q = row.quote;
      return [
        `- ${q.symbol} (${q.name || q.symbol}, ${q.sector_name || "Unclassified"})`,
        `P/L ${row.plPct?.toFixed(0) ?? "n/a"}%`,
        `weight ${totalValue > 0 ? ((row.marketValue / totalValue) * 100).toFixed(1) : "0"}%`,
        `KMI membership ${q.is_kmi ? "flagged" : "unconfirmed"}`,
      ].join(", ");
    })
    .join("\n");

  const totalsBlock = [
    `Holdings: ${priced.length}`,
  ].join("\n");

  const sectorBlock = [...sectorTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(
      ([sector, value]) =>
        `- ${sector}: ${totalValue > 0 ? ((value / totalValue) * 100).toFixed(1) : "0"}% of value`,
    )
    .join("\n");

  const eventsBlock = Object.entries(events).length
    ? Object.entries(events)
        .map(([symbol, items]) => `- ${symbol}: ${items.join("; ")}`)
        .join("\n")
    : "None scheduled for these holdings.";

  const newsBlock = news.length
    ? news.map((item) => `- ${item.title} (${item.source})`).join("\n")
    : "No headlines available.";

  let model: ModelResponse = {};
  let aiAvailable = false;

  if (useAI) {
    try {
      model = await completeJson<ModelResponse>(
        PORTFOLIO_SYSTEM,
        portfolioUser({
          reportDate: new Date().toLocaleDateString("en-PK", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "Asia/Karachi",
          }),
          timeframeLabel: horizonLabel,
          holdingsBlock,
          totalsBlock,
          sectorBlock,
          eventsBlock,
          newsBlock,
        }),
        2000,
      );
      aiAvailable = validNarrative(model, ["verdict", "risk_summary"], ["next_steps"]);
      if (!aiAvailable) model = {};
    } catch (error) {
      if (!(error instanceof AiUnavailableError)) {
        console.error("[analyze-portfolio] unexpected AI failure:", error);
      }
    }
  }

  const holdings = priced.map((row) => {
    const q = row.quote;
    const ready = recent(q.quote_at, 24) && recent(q.tech_at, 96) && q.trend !== "Insufficient data";
    const loss = row.plPct !== null && row.plPct <= -15;
    const action = !ready ? "WATCH" : loss ? "TRIM" : marketCall(q.rsi_14, q.trend);

    return {
      symbol: q.symbol,
      name: q.name,
      quantity: row.share.quantity,
      buy_price: row.share.buyPrice,
      live_price: q.current_price,
      invested: Math.round(row.invested),
      market_value: Math.round(row.marketValue),
      pl_pkr: Math.round(row.pl),
      pl_pct: row.plPct === null ? null : Math.round(row.plPct * 100) / 100,
      weight_pct: totalValue > 0 ? Math.round((row.marketValue / totalValue) * 1000) / 10 : 0,
      is_kmi: q.is_kmi,
      sector_name: q.sector_name || "Unclassified",
      rsi: q.rsi_14,
      support: q.support,
      resistance: q.resistance,
      trend: q.trend,
      action,
      reason: !ready ? "Quote or technical history needs refreshing."
        : loss ? "Position loss reached the 15% review threshold."
        : `Trend: ${q.trend || "unknown"}. RSI: ${q.rsi_14 ?? "unavailable"}.`,
      events: events[q.symbol] ?? [],
    };
  });

  const halalPct = totalValue > 0 ? Math.round((halalValue / totalValue) * 100) : 0;

  return NextResponse.json({
    coverage: `${priced.length}/${shares.length} holdings priced. Oldest quote fetch: ${snapshot}. ${fresh ? "" : "Quote age exceeds 24 hours or is unknown. "}Price P/L excludes dividends, fees and taxes.`,
    ai_requested: body.commentary === true,
    report_date: new Date().toLocaleDateString("en-PK", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Karachi",
    }),
    verdict:
      model.verdict?.trim() ||
      `${priced.length} holdings worth ${Math.round(totalValue).toLocaleString()} PKR, ${
        totalValue >= totalInvested ? "showing a gain" : "showing a loss"
      } against cost.`,
    risk_summary:
      model.risk_summary?.trim() ||
      `Largest concentration is ${topSector[0]} at ${
        totalValue > 0 ? Math.round((topSector[1] / totalValue) * 100) : 0
      }% of value. Concentration above 40% in one sector raises single-sector risk.`,
    shariah_note:
      `${halalPct}% of value was flagged as KMI All Shares in the stored snapshot. Other holdings are unverified.`,
    next_steps: (model.next_steps ?? []).filter(Boolean).slice(0, 4),
    holdings,
    totals: {
      invested: Math.round(totalInvested),
      market_value: Math.round(totalValue),
      pl_pkr: Math.round(totalValue - totalInvested),
      pl_pct:
        totalInvested > 0
          ? Math.round(((totalValue - totalInvested) / totalInvested) * 10000) / 100
          : 0,
      halal_pct: halalPct,
      top_sector: topSector[0],
      top_sector_pct: totalValue > 0 ? Math.round((topSector[1] / totalValue) * 100) : 0,
    },
    ai_available: aiAvailable,
  });
}
