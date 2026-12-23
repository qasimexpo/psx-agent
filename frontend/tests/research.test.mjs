import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import ts from "typescript";

// Exercise actual route code without loading provider SDKs, credentials or a DB.
function load(file, imports = {}) {
  const source = readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  compileFunction(outputText, ["exports", "require"])(exports, key => {
    assert.ok(key in imports, key);
    return imports[key];
  });
  return exports;
}

const research = load("lib/research.ts");
const share = { symbol: "TEST", buy_price: 123.45, quantity: 987 };
const stamp = new Date().toISOString();
const quote = { symbol: "TEST", current_price: 120, quote_at: stamp, tech_at: stamp,
  trend: "Strong downtrend", rsi_14: 25, is_kmi: true, change_pct: 0 };

function fixture(stock = quote, narrative = {}) {
  const prompts = [];
  const imports = {
    "next/server": { NextResponse: Response },
    "@/lib/research": research,
    "@/lib/prompts": load("lib/prompts.ts", { "server-only": {} }),
    "@/lib/ratelimit": { clientKey: () => "", checkRateLimit: () => ({ ok: true }), reserveAI: () => true },
    "@/lib/ai": { isAiConfigured: () => true, completeJson: async (_, prompt) => {
      prompts.push(prompt);
      return narrative;
    }},
    "@/lib/db": { isDatabaseConfigured: () => true, getEventsFor: async () => ({}),
      getNews: async () => [], getStock: async () => stock,
      getQuotesFor: async () => {
        if (!stock) throw new Error("Offline");
        return [stock];
      } },
  };
  const call = (name, body) => load("app/api/analyze-" + name + "/route.ts", imports)
    .POST({ json: async () => body });
  return { prompts, call };
}

test("partial, malformed and fractional rows never reach AI", async () => {
  const { prompts, call } = fixture();
  for (const bad of [null, { ...share, symbol: "OTHER" }, { ...share, quantity: 1.5 }]) {
    const res = await call("portfolio", { shares: [share, bad], commentary: true });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).totals, undefined);
  }
  assert.equal(prompts.length, 0);
  assert.equal((await fixture(null).call("portfolio", { shares: [share] })).status, 503);
});

test("default audit is provider-free and matches the single-stock downtrend signal", async () => {
  const { prompts, call } = fixture();
  const audit = await (await call("portfolio", { shares: [share] })).json();
  assert.equal(prompts.length, 0);
  assert.equal(audit.totals.market_value, 987 * 120);
  assert.match(audit.coverage, /1\/1/);
  assert.equal(audit.holdings[0].action, "WATCH");
  const result = await (await call("stock", { symbol: "TEST" })).json();
  assert.equal(result.verdict, "WATCH");
});

test("opt-in excludes quantities and cost, malformed narrative falls back", async () => {
  const { prompts, call } = fixture(quote, { verdict: 123, next_steps: "oops" });
  const audit = await (await call("portfolio", { shares: [share], commentary: true })).json();
  assert.equal(prompts.length, 1);
  assert.doesNotMatch(prompts[0], /987|123\.45/);
  assert.equal(audit.ai_available, false);
  assert.equal(audit.holdings.length, 1);
});

test("unknown quote dates suppress AI and flag the receipt", async () => {
  const { prompts, call } = fixture({ ...quote, quote_at: null });
  const audit = await (await call("portfolio", { shares: [share], commentary: true })).json();
  assert.equal(prompts.length, 0);
  assert.match(audit.coverage, /unknown/);
});
