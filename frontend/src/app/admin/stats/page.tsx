import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isAdminAuthorised } from "@/lib/adminAuth";
import { getMonthlyViews, getTopPaths, statsSince } from "@/lib/adminStats";

/**
 * Internal traffic evidence for the project owner. Not linked from the site,
 * not indexed, and behind ADMIN_STATS_PASSWORD (checked in proxy.ts and again
 * here). Visitor counts are never shown on public pages.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Traffic statistics",
  robots: { index: false, follow: false, nocache: true },
};

const MONTH_FMT = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

const fmt = (value: number) => value.toLocaleString("en-PK");

export default async function AdminStatsPage() {
  const requestHeaders = await headers();
  if (!isAdminAuthorised(requestHeaders.get("authorization"))) notFound();

  const since = statsSince();
  const [months, top] = await Promise.all([getMonthlyViews(since), getTopPaths(since, 25)]);
  const totalViews = months.reduce((sum, month) => sum + month.views, 0);
  const totalVisits = months.reduce((sum, month) => sum + month.visits, 0);
  const peak = Math.max(1, ...months.map((month) => month.views));

  return (
    <div className="px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <p className="eyebrow mb-1.5">Internal</p>
        <h1 className="section-title">Traffic statistics</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
          First-party page views for the last 12 months, from {since}. No cookies and no visitor
          identifiers are used. A visit is a page view that arrived from outside the site. Counting
          starts on the day this counter was deployed; earlier traffic is only in Google Analytics.
          Bots that announce themselves, and browsers sending Do Not Track or Global Privacy
          Control, are not counted.
        </p>

        <div className="mt-5 flex flex-wrap gap-2 text-sm">
          <a className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-navy-900 hover:border-emerald-500" href="/admin/stats/export?kind=monthly">
            Monthly totals (CSV)
          </a>
          <a className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-navy-900 hover:border-emerald-500" href="/admin/stats/export?kind=pages">
            Top pages (CSV)
          </a>
          <a className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-navy-900 hover:border-emerald-500" href="/admin/stats/export?kind=daily">
            Every day and page (CSV)
          </a>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Page views, 12 months</p>
            <p className="tabular mt-1 text-2xl font-bold text-navy-900">{fmt(totalViews)}</p>
          </div>
          <div className="card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Visits, 12 months</p>
            <p className="tabular mt-1 text-2xl font-bold text-navy-900">{fmt(totalVisits)}</p>
          </div>
        </div>

        <section className="card mt-5 overflow-hidden" aria-labelledby="monthly-title">
          <h2 id="monthly-title" className="px-4 pt-4 text-base font-bold text-navy-900">
            By month
          </h2>
          <div className="table-scroll">
            <table className="mt-2 w-full min-w-[480px] text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-4 py-2">Month</th>
                  <th scope="col" className="px-4 py-2 text-right">Views</th>
                  <th scope="col" className="px-4 py-2 text-right">Visits</th>
                  <th scope="col" className="px-4 py-2"><span className="sr-only">Share of busiest month</span></th>
                </tr>
              </thead>
              <tbody>
                {months.map((month) => (
                  <tr key={month.month} className="border-t border-slate-100">
                    <th scope="row" className="px-4 py-2 text-left font-medium text-navy-900">
                      {MONTH_FMT.format(new Date(`${month.month}-01T00:00:00Z`))}
                    </th>
                    <td className="tabular px-4 py-2 text-right">{fmt(month.views)}</td>
                    <td className="tabular px-4 py-2 text-right">{fmt(month.visits)}</td>
                    <td className="w-1/3 px-4 py-2">
                      <div className="h-2 rounded bg-slate-100" aria-hidden="true">
                        <div
                          className="h-2 rounded bg-emerald-500"
                          style={{ width: `${(month.views / peak) * 100}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card mt-5 overflow-hidden" aria-labelledby="pages-title">
          <h2 id="pages-title" className="px-4 pt-4 text-base font-bold text-navy-900">
            Top pages, 12 months
          </h2>
          {top.length ? (
            <div className="table-scroll">
              <table className="mt-2 w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-4 py-2">Path</th>
                    <th scope="col" className="px-4 py-2 text-right">Views</th>
                    <th scope="col" className="px-4 py-2 text-right">Visits started here</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map((row) => (
                    <tr key={row.path} className="border-t border-slate-100">
                      <td className="break-all px-4 py-2 font-mono text-xs text-navy-900">{row.path}</td>
                      <td className="tabular px-4 py-2 text-right">{fmt(row.views)}</td>
                      <td className="tabular px-4 py-2 text-right">{fmt(row.visits)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-4 pb-4 pt-2 text-sm text-slate-600">No page views recorded yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}
