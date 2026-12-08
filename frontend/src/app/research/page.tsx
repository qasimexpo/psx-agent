import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Disclaimer, SectionHeading, StatTile } from "@/components/ui/Primitives";
import { getScorecard, getTrackRecordAsOf } from "@/lib/db";
import { dateTimePkt, percent, shortDate } from "@/lib/format";
import { ogImages } from "@/lib/og";
import { PICK_SECTORS } from "@/lib/sectors";
import { EDITOR, SITE_NAME, SITE_URL } from "@/lib/site";
import { CSV_COLUMNS, getTrackRecordStats, type BenchmarkGroup } from "@/lib/trackRecord";

/**
 * The methodology, written so that someone else could reproduce the numbers.
 *
 * Every figure here comes from the same functions as /track-record and the CSV
 * download, so the three can never disagree. Prose describes what the code in
 * pipeline/jobs/picks.py and pipeline/db.py actually does; when that code
 * changes, this page has to change with it.
 */
export const revalidate = 86400;

const TITLE = "Research and methodology";
const DESCRIPTION =
  "How SmartSarmaya's Shariah-compliant PSX picks are made and measured: data sources, method, evaluation against the KSE-100, limitations and ethics, with live figures and open data.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/research" },
  openGraph: {
    title: `${TITLE} | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: `${SITE_URL}/research`,
    type: "article",
    images: ogImages({ type: "page", page: "research" }),
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} | ${SITE_NAME}`,
    description: DESCRIPTION,
    images: ogImages({ type: "page", page: "research" }).map((image) => image.url),
  },
};

const SECTIONS = [
  { id: "questions", label: "Research questions" },
  { id: "data", label: "Data sources" },
  { id: "method", label: "Method" },
  { id: "evaluation", label: "Evaluation" },
  { id: "limitations", label: "Limitations and bias" },
  { id: "ethics", label: "Ethics" },
  { id: "open-data", label: "Open data" },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="card mt-5 scroll-mt-20 p-5 sm:p-6">
      <h2 id={`${id}-title`} className="text-lg font-bold text-navy-900">
        {title}
      </h2>
      <div className="mt-3 space-y-4 text-sm leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}

function Term({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-semibold text-navy-900">{name}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

const tone = (value: number) => (value >= 0 ? "positive" : "negative");

function BenchmarkTable({ rows }: { rows: BenchmarkGroup[] }) {
  return (
    <div className="table-scroll">
      <table className="w-full min-w-[560px] text-sm">
        <caption className="sr-only">
          Average return of tracked picks against the KSE-100 over the same windows
        </caption>
        <thead>
          <tr className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <th scope="col" className="px-3 py-2">Group</th>
            <th scope="col" className="px-3 py-2 text-right">Picks</th>
            <th scope="col" className="px-3 py-2 text-right">Avg pick return</th>
            <th scope="col" className="px-3 py-2 text-right">Avg KSE-100, same window</th>
            <th scope="col" className="px-3 py-2 text-right">Difference</th>
            <th scope="col" className="px-3 py-2 text-right">Beat the index</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-slate-100">
              <th scope="row" className="px-3 py-2 text-left font-semibold text-navy-900">
                {row.label}
              </th>
              <td className="tabular px-3 py-2 text-right">{row.picks.toLocaleString("en-PK")}</td>
              <td className="tabular px-3 py-2 text-right">{percent(row.avgPickReturn)}</td>
              <td className="tabular px-3 py-2 text-right">{percent(row.avgIndexReturn)}</td>
              <td className="tabular px-3 py-2 text-right font-semibold">{percent(row.avgExcess)}</td>
              <td className="tabular px-3 py-2 text-right">{row.beatIndexPct}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function ResearchPage() {
  const [scorecard, stats, asOf] = await Promise.all([
    getScorecard(),
    getTrackRecordStats(),
    getTrackRecordAsOf(),
  ]);
  const hasRecord = scorecard.total > 0;

  const article = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: TITLE,
    description: DESCRIPTION,
    url: `${SITE_URL}/research`,
    mainEntityOfPage: `${SITE_URL}/research`,
    author: { "@type": "Person", "@id": EDITOR.id, name: EDITOR.name, url: EDITOR.url },
    publisher: { "@id": `${SITE_URL}/#organization` },
    ...(asOf ? { dateModified: asOf } : {}),
    about: { "@type": "Dataset", url: `${SITE_URL}/track-record` },
    isAccessibleForFree: true,
  };

  return (
    <div className="px-4 py-12 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(article) }}
      />
      <div className="mx-auto max-w-3xl">
        <SectionHeading
          as="h1"
          eyebrow="Research"
          title="How the picks are made and measured"
          description="SmartSarmaya is an open, educational research project. This page sets out the questions it asks, the data and method behind every pick, exactly how the track record is scored, and what the numbers cannot tell you."
        />

        <p className="-mt-2 text-sm text-slate-600">
          <span className="font-semibold text-navy-900">Figures as of</span>{" "}
          {asOf ? <time dateTime={asOf}>{dateTimePkt(asOf)}</time> : "the first mark"}, from the
          same data as the{" "}
          <Link href="/track-record" className="font-semibold text-emerald-600 hover:underline">
            track record
          </Link>
          .
        </p>

        <nav aria-label="On this page" className="card mt-5 p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">On this page</p>
          <ol className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
            {SECTIONS.map((section, index) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="text-emerald-700 hover:underline">
                  {index + 1}. {section.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <Section id="questions" title="1. Research questions">
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              If a language model may only choose among stocks that the exchange&apos;s own Islamic
              index has already screened, and every number is attached by code, can it produce
              Shariah-compliant stock ideas with no misclassified companies and no invented tickers?
            </li>
            <li>
              How do those picks perform against the KSE-100 over exactly the same holding
              windows, measured openly and without removing the losers?
            </li>
            <li>
              Do picks written for short, medium and long horizons behave differently once they
              are tracked?
            </li>
            <li>
              How often does a pick reach a target set mechanically from its price at the time,
              and how long does that take?
            </li>
          </ol>
          <p>
            The site is the instrument: every pick it publishes is an observation, recorded before
            the outcome is known.
          </p>
        </Section>

        <Section id="data" title="2. Data sources">
          <dl className="space-y-3">
            <Term name="Prices, volumes and index levels">
              The PSX Data Portal (dps.psx.com.pk): the market watch for every listed symbol,
              end-of-day price history used for the indicators, and the KSE-100 level for each
              trading day. The portal can lag the live market.
            </Term>
            <Term name="Shariah status">
              Membership of the KMI All Shares Islamic Index, as reported for each symbol by the
              same portal. Nothing else decides whether a company is treated as Shariah compliant.
            </Term>
            <Term name="Corporate actions">
              Dividend announcements with book closure dates, and AGM, EOGM and board meeting
              dates, from the same portal.
            </Term>
            <Term name="Headlines">
              Google News RSS feeds, given to the model as context for its reasoning.
            </Term>
            <Term name="Technical indicators">
              Computed by the project&apos;s own code from exchange closing prices: RSI over 14
              days, 20, 50 and 200 day simple moving averages, the 52-week high and low, recent
              changes, volatility, and support and resistance taken as swing levels from closes.
            </Term>
            <Term name="Explanations">
              Written by a language model: open-weight models served by Groq, with Google Gemini
              as the fallback. The model that produced each day&apos;s list is stored with it.
            </Term>
          </dl>
        </Section>

        <Section id="method" title="3. Method">
          <p>
            Picks are generated on weekday mornings by a scheduled job, one model call per sector,
            for {PICK_SECTORS.length} sectors:{" "}
            {PICK_SECTORS.map((sector) => sector.name).join(", ")}.
          </p>
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              <strong className="text-navy-900">Universe.</strong> For each sector, the
              constituents of the KMI All Shares Islamic Index in that sector, excluding ETFs, debt
              instruments and shares priced below PKR 1. The twelve with the highest 30-day average
              volume become the candidates.
            </li>
            <li>
              <strong className="text-navy-900">Technical setup.</strong> Each candidate is
              described to the model by its RSI(14), whether the price is above or below its 50
              and 200 day moving averages, where it sits in its 52-week range (near the high, near
              the low, or the percentage in between), its one-month and one-year change, and a
              trend label and rule-based signal computed in code from the same indicators.
            </li>
            <li>
              <strong className="text-navy-900">Context.</strong> Sector breadth (advancing and
              declining shares, turnover), corporate actions due in the next 45 days, and up to ten
              recent headlines.
            </li>
            <li>
              <strong className="text-navy-900">Selection.</strong> The model returns two or three
              picks for each of three horizons: short term (swing setups of roughly one to four
              weeks), medium term (catalyst-driven, roughly one to six months) and long term (a
              year or more). It may only use symbols from the candidate list and may not state any
              price, target or stop as a number. Any symbol outside the list is discarded. If fewer
              than two valid picks remain for a horizon, the list is topped up with the most liquid
              remaining candidates, and those picks say that their thesis was not individually
              reviewed that run.
            </li>
            <li>
              <strong className="text-navy-900">Levels, set in code.</strong> The price at pick is
              the latest price stored for the symbol when the job runs. The buy zone runs from 3%
              below that price up to it. The target is that price plus 6% for short term, 14% for
              medium term and 28% for long term. No level is ever taken from the model.
            </li>
            <li>
              <strong className="text-navy-900">Risk note.</strong> One sentence from the model
              naming the main thing that would invalidate the thesis. It is a qualitative warning,
              not a stop-loss and not a number.
            </li>
            <li>
              <strong className="text-navy-900">Recording.</strong> Every pick is written to the
              track record when it is published, with its price at pick and target, before
              anything is known about how it will do.
            </li>
          </ol>
        </Section>

        <Section id="evaluation" title="4. Evaluation">
          <dl className="space-y-3">
            <Term name="Tracked pick">
              One symbol, horizon and sector on one pick date. If the same company is picked again
              on a later day, or for another horizon, that is a separate tracked pick.
            </Term>
            <Term name="Marking to market">
              Open picks are re-priced twice each weekday, when the morning picks are generated and
              again after the close, using the latest stored price.
            </Term>
            <Term name="Return since pick">
              (latest marked price &minus; price at pick) &divide; price at pick. Price only: no
              dividends, brokerage, CDC charges or tax.
            </Term>
            <Term name="In profit">
              A return since pick above zero at the latest mark. &quot;Currently in profit&quot; on
              the track record is the share of all tracked picks, open and closed, that meet this.
            </Term>
            <Term name="Holding window and closing">
              A pick stays open until a mark is at or above its target (status: target reached)
              or until it has been tracked for 365 days (status: closed at 365 days), whichever
              comes first. The same rule applies to every horizon. Targets are checked against
              marked prices, not intraday highs. Once closed, a pick&apos;s price and return are
              frozen: the close date is the date of that mark and the close price is that marked
              price.
            </Term>
            <Term name="Averages">
              Equal-weighted across tracked picks, open and closed together.
            </Term>
            <Term name="KSE-100 comparison">
              For each pick, the KSE-100 return over the same window: from the last index close
              before the pick date, to the index close that matches the pick&apos;s latest mark
              (that day&apos;s close for a mark taken after the 15:30 PKT close, otherwise the
              previous day&apos;s). The pick job is scheduled before the first intraday price
              update of the day, so its price at pick is normally the previous session&apos;s
              close, which is what the index start matches.
            </Term>
          </dl>

          {hasRecord ? (
            <>
              <h3 className="pt-2 text-base font-bold text-navy-900">Current figures</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <StatTile
                  label="Tracked picks"
                  value={scorecard.total.toLocaleString("en-PK")}
                  hint={
                    stats.firstPickDate
                      ? `Since ${shortDate(stats.firstPickDate)}`
                      : undefined
                  }
                />
                <StatTile
                  label="Open, target reached, closed at 365 days"
                  value={`${stats.open.toLocaleString("en-PK")} / ${stats.hitTarget.toLocaleString("en-PK")} / ${stats.closed365.toLocaleString("en-PK")}`}
                />
                <StatTile
                  label="Currently in profit"
                  value={`${scorecard.hit_rate}%`}
                  hint={`${scorecard.winners.toLocaleString("en-PK")} of ${scorecard.total.toLocaleString("en-PK")}`}
                  tone={scorecard.hit_rate >= 50 ? "positive" : "negative"}
                />
                <StatTile
                  label="Average return since pick"
                  value={percent(scorecard.avg_return)}
                  tone={tone(scorecard.avg_return)}
                />
              </div>

              {stats.benchmark ? (
                <>
                  <h3 className="pt-2 text-base font-bold text-navy-900">
                    Against the KSE-100 over the same windows
                  </h3>
                  <BenchmarkTable rows={[stats.benchmark, ...stats.benchmarkByHorizon]} />
                  <p className="text-xs text-slate-500">
                    {stats.benchmark.picks.toLocaleString("en-PK")} of{" "}
                    {stats.total.toLocaleString("en-PK")} tracked picks have an index close at both
                    ends of their window and are included. &quot;Beat the index&quot; is the share
                    of those picks whose return was higher than the KSE-100&apos;s over the same
                    window.
                  </p>
                </>
              ) : null}

              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
                These are tracked picks, not investor returns. Nobody&apos;s money is behind these
                figures and they are not profit made by anyone who used the site.
              </p>
            </>
          ) : (
            <p>Figures appear here once the first picks have been tracked.</p>
          )}
        </Section>

        <Section id="limitations" title="5. Limitations and bias">
          <ul className="list-disc space-y-2.5 pl-5">
            <li>
              <strong className="text-navy-900">Survivorship.</strong> Nothing is removed from the
              record, so losing picks stay in. But candidates are drawn from companies in the index
              and trading at the time, and a pick on a share that is later suspended keeps its last
              marked price rather than recording a loss.
            </li>
            <li>
              <strong className="text-navy-900">Small and overlapping sample.</strong>{" "}
              {stats.firstPickDate
                ? `The record starts on ${shortDate(stats.firstPickDate)}. `
                : null}
              The same company is often picked on many days and for more
              than one horizon, and picks made on the same day move together, so the number of
              independent observations is far smaller than the number of tracked picks.
            </li>
            <li>
              <strong className="text-navy-900">No transaction costs or dividends.</strong>{" "}
              Returns ignore brokerage, CDC charges and capital gains tax, which lowers real
              returns, and ignore dividends, which understates long-term picks and penalises a pick
              across its book closure.
            </li>
            <li>
              <strong className="text-navy-900">Market regime.</strong> Every pick so far was made
              in one stretch of one market. Results from a rising or falling period say little
              about another.
            </li>
            <li>
              <strong className="text-navy-900">Measurement.</strong> Targets are checked at
              marked prices, not intraday highs, so a target touched and lost within a day is not
              counted. If the scheduler runs late, the price at pick can be an early intraday
              price rather than the previous close.
            </li>
            <li>
              <strong className="text-navy-900">Benchmark choice.</strong> The KSE-100 includes
              companies that are not Shariah compliant. A Shariah index such as the KMI-30 would be
              a closer benchmark; its history is not yet recorded by the project.
            </li>
            <li>
              <strong className="text-navy-900">Changing models.</strong> The language models
              available on free tiers change over time, so picks from different months may come
              from different models.
            </li>
          </ul>
        </Section>

        <Section id="ethics" title="6. Ethics">
          <ul className="list-disc space-y-2.5 pl-5">
            <li>
              <strong className="text-navy-900">Educational only.</strong> SmartSarmaya is a
              research and learning tool. Nothing on it is a recommendation to buy or sell, and it
              is not tailored to anyone&apos;s circumstances.
            </li>
            <li>
              <strong className="text-navy-900">Not financial advice.</strong> The project is not
              a licensed or registered investment adviser and is not a broker.
            </li>
            <li>
              <strong className="text-navy-900">Not a religious ruling.</strong> Shariah status
              reports membership of an index published by the Pakistan Stock Exchange. Anyone who
              needs a ruling on a holding should ask a qualified scholar.
            </li>
            <li>
              <strong className="text-navy-900">Open about AI.</strong> The explanations are
              written by a language model, and the site says so; the numbers come from exchange
              data through code.
            </li>
            <li>
              <strong className="text-navy-900">No paid placement.</strong> No company, broker or
              advertiser pays to have a stock covered or picked.
            </li>
          </ul>
        </Section>

        <Section id="open-data" title="7. Open data">
          <p>
            The full pick history is available as a CSV file, one row per tracked pick, built from
            the same data as this page and the track record.
          </p>
          <a
            href="/api/track-record.csv"
            download
            className="inline-flex rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-600"
          >
            Download the pick history (CSV)
          </a>
          <p>
            Columns: <code className="text-xs">{CSV_COLUMNS.join(", ")}</code>. Status is{" "}
            <code className="text-xs">open</code>, <code className="text-xs">hit_target</code> or{" "}
            <code className="text-xs">closed</code>; close date and close price are empty while a
            pick is open. Buy zone and risk note are as published, and are empty in the rare case
            that the day&apos;s published list was later regenerated without that pick.
          </p>
          <p>
            See also the{" "}
            <Link href="/changelog" className="font-semibold text-emerald-600 hover:underline">
              changelog
            </Link>{" "}
            for when the method changed, and{" "}
            <Link href="/publications" className="font-semibold text-emerald-600 hover:underline">
              publications
            </Link>
            .
          </p>
        </Section>

        <Disclaimer className="mt-8" />
      </div>
    </div>
  );
}
