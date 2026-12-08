import { recordPageView } from "@/lib/db";

/**
 * First-party page view counter.
 *
 * Receives {path, entry} from the PageViewBeacon on each navigation and adds
 * one to that day's count for the path. Nothing that identifies a visitor is
 * kept: no cookie is read or set, and the IP address is used only for an
 * in-memory flood limit and never written anywhere. Always answers 204, so a
 * caller learns nothing from the response.
 */
export const dynamic = "force-dynamic";

const NOTHING = () =>
  new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|java\/|httpclient|axios|node-fetch/i;
const SAFE_PATH = /^\/[A-Za-z0-9\-._~%/]*$/;
const SKIP_PREFIXES = ["/api", "/admin", "/_next", "/auth"];
const MAX_PATH = 200;
const MAX_BODY = 512;

// Per-instance flood limit, like the AI endpoints: free and good enough to
// stop one script inflating the counts.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const buckets = new Map<string, { count: number; resetAt: number }>();

function limited(key: string): boolean {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [name, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(name);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > MAX_PER_WINDOW;
}

/** Today's date in Pakistan (UTC+5, no daylight saving). */
function pktDay(): string {
  return new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Only beacons sent by our own pages count. Browsers send Origin on a POST;
 * Sec-Fetch-Site and Referer are fallbacks for one that does not.
 */
function fromOurPages(request: Request): boolean {
  try {
    const host = new URL(request.url).host;
    const origin = request.headers.get("origin");
    if (origin) return new URL(origin).host === host;
    const site = request.headers.get("sec-fetch-site");
    if (site) return site === "same-origin";
    const referer = request.headers.get("referer");
    return referer ? new URL(referer).host === host : false;
  } catch {
    return false;
  }
}

function normalisePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let path = raw.split(/[?#]/, 1)[0];
  if (path.length > 1) path = path.replace(/\/+$/, "");
  if (!path || path.length > MAX_PATH || !SAFE_PATH.test(path) || path.includes("//")) return null;
  if (SKIP_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return null;
  return path;
}

export async function POST(request: Request) {
  const userAgent = request.headers.get("user-agent") ?? "";
  if (!userAgent || BOT.test(userAgent)) return NOTHING();

  const purpose = `${request.headers.get("sec-purpose") ?? ""} ${request.headers.get("purpose") ?? ""}`;
  if (purpose.includes("prefetch")) return NOTHING();

  if (!fromOurPages(request)) return NOTHING();

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  if (limited(ip)) return NOTHING();

  let body: { path?: unknown; entry?: unknown };
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return NOTHING();
    body = JSON.parse(text) as typeof body;
  } catch {
    return NOTHING();
  }

  const path = normalisePath(body.path);
  if (!path) return NOTHING();

  try {
    await recordPageView(pktDay(), path, body.entry === true ? 1 : 0);
  } catch (error) {
    // Counting must never surface as an error; the table may not exist yet on
    // a fresh database until the pipeline has run once.
    console.error("[pv] not recorded:", error instanceof Error ? error.message : String(error));
  }
  return NOTHING();
}
