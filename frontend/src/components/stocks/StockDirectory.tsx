"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Search, Star } from "lucide-react";
import { changeClass, money, percent } from "@/lib/format";

const WATCHLIST = "smartsarmaya.watchlist.v1";

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(WATCHLIST, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(WATCHLIST, refresh);
  };
}

function readSymbols() {
  try {
    return localStorage.getItem(WATCHLIST) ?? "";
  } catch {
    return "";
  }
}

export type DirectoryRow = {
  symbol: string;
  name: string;
  sector_name: string;
  is_kmi: boolean;
  current_price: number;
  change_pct: number;
};

const subscribeNever = () => () => {};
const readQueryParam = () => new URLSearchParams(window.location.search).get("q") ?? "";
const readNothing = () => "";

/**
 * Filtering happens in the browser over data the server already rendered, so
 * the page stays static and the filters cost nothing.
 */
export default function StockDirectory({ rows }: { rows: DirectoryRow[] }) {
  const [halalOnly, setHalalOnly] = useState(false);
  // /stocks?q=PPL is the site search target advertised in the WebSite
  // schema. The URL seeds the box until the reader types; reading it this
  // way keeps the page static and hydrates without a mismatch, because the
  // server snapshot is always empty.
  const urlTerm = useSyncExternalStore(subscribeNever, readQueryParam, readNothing);
  const [typed, setTyped] = useState<string | null>(null);
  const term = typed ?? urlTerm;

  const [savedOnly, setSavedOnly] = useState(false);
  const [writeFailed, setWriteFailed] = useState(false);
  const symbols = useSyncExternalStore(subscribe, readSymbols, () => "");
  const saved = useMemo(() => new Set(symbols.split(",").filter(Boolean)), [symbols]);

  function toggle(symbol?: string) {
    try {
      if (symbol) {
        const next = new Set(saved);
        if (next.has(symbol)) next.delete(symbol);
        else next.add(symbol);
        localStorage.setItem(WATCHLIST, [...next].join(","));
      } else {
        localStorage.removeItem(WATCHLIST);
        setSavedOnly(false);
      }
      window.dispatchEvent(new Event(WATCHLIST));
      setWriteFailed(false);
    } catch {
      setWriteFailed(true);
    }
  }

  const filtered = useMemo(() => {
    const needle = term.trim().toUpperCase();
    return rows.filter((row) => {
      if (savedOnly && !saved.has(row.symbol)) return false;
      if (halalOnly && !row.is_kmi) return false;
      if (!needle) return true;
      return row.symbol.includes(needle) || row.name.toUpperCase().includes(needle);
    });
  }, [rows, halalOnly, term, savedOnly, saved]);

  const sectors = useMemo(() => {
    const grouped = new Map<string, DirectoryRow[]>();
    for (const row of filtered) {
      const sector = row.sector_name || "Unclassified";
      grouped.set(sector, [...(grouped.get(sector) ?? []), row]);
    }
    return [...grouped.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [filtered]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm">
        <button type="button" aria-pressed={savedOnly} onClick={() => setSavedOnly(!savedOnly)}
          className="focus-ring inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold aria-pressed:bg-navy-900 aria-pressed:text-white">
          <Star size={16} aria-hidden /> My watchlist ({saved.size})
        </button>
        <span className="text-slate-600">Star a company to save its symbol in this browser.</span>
        {saved.size > 0 && <button type="button" className="focus-ring ml-auto underline" onClick={() => toggle()}>Clear watchlist</button>}
        {writeFailed && <span role="alert">Could not update browser storage.</span>}
      </div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden
          />
          <input
            type="search"
            value={term}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Search symbol or company"
            aria-label="Search stocks"
            className="focus-ring w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">
            {filtered.length} of {rows.length}
          </span>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-navy-900">
            <input
              type="checkbox"
              checked={halalOnly}
              onChange={(event) => setHalalOnly(event.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            Shariah compliant only
          </label>
        </div>
      </div>

      {sectors.length ? (
        <div className="space-y-6">
          {sectors.map(([sector, items]) => (
            <section key={sector}>
              <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-slate-500">
                {sector}
                <span className="ml-2 font-normal normal-case text-slate-500">{items.length}</span>
              </h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((row) => (
                  <div key={row.symbol} className="card card-hover flex items-center">
                    <button type="button" aria-label={`Watch ${row.symbol}`} aria-pressed={saved.has(row.symbol)}
                      className="focus-ring p-3 text-slate-500 aria-pressed:text-amber-600"
                      onClick={() => toggle(row.symbol)}>
                      <Star size={18} fill={saved.has(row.symbol) ? "currentColor" : "none"} aria-hidden />
                    </button>
                    <Link
                      href={`/stock/${row.symbol}`}
                      className="min-w-0 flex flex-1 items-center justify-between gap-3 pr-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-navy-900">{row.symbol}</span>
                          {row.is_kmi ? (
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                              title="Shariah compliant"
                            />
                          ) : null}
                        </div>
                        <p className="truncate text-xs text-slate-500">{row.name}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="tabular text-sm font-semibold text-navy-900">
                          {money(row.current_price)}
                        </p>
                        <p className={`tabular text-xs font-semibold ${changeClass(row.change_pct)}`}>
                          {percent(row.change_pct)}
                        </p>
                      </div>
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="card px-6 py-10 text-center">
          <p className="font-semibold text-navy-900">Nothing matches that search</p>
          <p className="mt-1 text-sm text-slate-500">
            {savedOnly ? "Turn off My watchlist to browse all companies." : "Try another symbol or clear the Shariah filter."}
          </p>
        </div>
      )}
    </>
  );
}
