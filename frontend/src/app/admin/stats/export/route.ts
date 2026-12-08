import { isAdminAuthorised } from "@/lib/adminAuth";
import {
  getMonthlyViews,
  getPathDayViews,
  getTopPaths,
  statsSince,
  toCsv,
} from "@/lib/adminStats";

/**
 * CSV export of the internal traffic statistics. Same protection as the page:
 * proxy.ts gates /admin, and the password is checked again here.
 *
 *   ?kind=monthly  month, views, visits
 *   ?kind=pages    path, views, visits (top 500 over the 12 months)
 *   ?kind=daily    day, path, views, visits (default)
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAdminAuthorised(request.headers.get("authorization"))) {
    return new Response("Not found", { status: 404 });
  }

  const since = statsSince();
  const kind = new URL(request.url).searchParams.get("kind") ?? "daily";
  let csv: string;
  let name: string;

  if (kind === "monthly") {
    const months = await getMonthlyViews(since);
    csv = toCsv(["month", "views", "visits"], months.map((m) => [m.month, m.views, m.visits]));
    name = "monthly";
  } else if (kind === "pages") {
    const pages = await getTopPaths(since, 500);
    csv = toCsv(["path", "views", "visits"], pages.map((p) => [p.path, p.views, p.visits]));
    name = "pages";
  } else {
    const rows = await getPathDayViews(since);
    csv = toCsv(
      ["day", "path", "views", "visits"],
      rows.map((r) => [r.day, r.path, r.views, r.visits]),
    );
    name = "daily";
  }

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="smartsarmaya-traffic-${name}-since-${since}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
