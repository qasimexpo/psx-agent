import { getTrackRecordRows } from "@/lib/db";
import { trackRecordCsv } from "@/lib/trackRecord";

/**
 * The full pick history as CSV: every tracked pick, newest first.
 *
 * Built from the same rows as the research page, so the two never disagree.
 * Cached like the track record page: rebuilt when the pipeline calls
 * /api/revalidate after writing new data, with a day-long safety net.
 */
export const dynamic = "force-static";
export const revalidate = 86400;

export async function GET() {
  const rows = await getTrackRecordRows();
  return new Response(trackRecordCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="smartsarmaya-track-record.csv"',
      "Cache-Control": "public, max-age=900, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
