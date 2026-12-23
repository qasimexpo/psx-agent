// Keep the same market decision for single stocks and portfolio rows.
export function marketCall(rsi: number | null, trend: string) {
  if (rsi === null || !trend || trend === "Insufficient data") return "WATCH";
  if (rsi < 30) return "WATCH";
  if (rsi > 70) return "TRIM";
  if (trend.includes("downtrend") || trend === "Downtrend") return "WATCH";
  return "HOLD";
}

export function recent(stamp: string | null, hours: number) {
  const age = Date.now() - Date.parse(stamp ?? "");
  return age >= 0 && age <= hours * 3600000;
}

export function validNarrative(value: unknown, fields: string[], lists: string[]) {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  const valid = (s: unknown) => typeof s === "string" && !!s.trim() && s.length <= 900;
  return fields.every(k => valid(row[k])) && lists.every(k => {
    const items = row[k];
    return Array.isArray(items) && items.length <= 4 && items.every(valid);
  });
}
