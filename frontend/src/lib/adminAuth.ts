/**
 * Password check for the internal /admin pages, using HTTP Basic auth.
 *
 * The password is ADMIN_STATS_PASSWORD. While it is unset, or shorter than
 * MIN_LENGTH, the admin pages do not exist (404), so a forgotten variable can
 * never leave them open. Any username is accepted; only the password counts.
 *
 * Used by proxy.ts, which gates every /admin request, and again by the pages
 * themselves, so a change to the proxy matcher cannot expose them. Kept free
 * of Node-only imports so it works in either runtime.
 */

const MIN_LENGTH = 12;

export const ADMIN_REALM = 'Basic realm="SmartSarmaya admin", charset="UTF-8"';

function expectedPassword(): string | null {
  const value = (process.env.ADMIN_STATS_PASSWORD ?? "").trim();
  return value.length >= MIN_LENGTH ? value : null;
}

export function isAdminConfigured(): boolean {
  return expectedPassword() !== null;
}

/** Compares in time that depends only on the lengths, not on where they differ. */
function constantTimeEqual(given: string, expected: string): boolean {
  const encoder = new TextEncoder();
  const a = encoder.encode(given);
  const b = encoder.encode(expected);
  let diff = a.length ^ b.length;
  for (let index = 0; index < b.length; index += 1) {
    diff |= (a[index] ?? 0) ^ b[index];
  }
  return diff === 0;
}

/** True when the Authorization header carries the admin password. */
export function isAdminAuthorised(authorization: string | null): boolean {
  const expected = expectedPassword();
  if (!expected || !authorization) return false;
  const [scheme, encoded] = authorization.trim().split(/\s+/, 2);
  if (scheme?.toLowerCase() !== "basic" || !encoded) return false;

  let decoded: string;
  try {
    const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    decoded = new TextDecoder().decode(bytes);
  } catch {
    return false;
  }
  const separator = decoded.indexOf(":");
  if (separator < 0) return false;
  return constantTimeEqual(decoded.slice(separator + 1), expected);
}
