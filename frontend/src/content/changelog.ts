import { launchDate } from "@/config/project";

/**
 * Releases, newest first once sorted. To add one, append an entry; the page
 * sorts by date. Dates are the day the change was merged to the live site.
 *
 * Every entry below is taken from the repository's merge history, with the
 * pull request it came from, so each one can be checked.
 */
export type ChangelogEntry = {
  /** YYYY-MM-DD */
  date: string;
  title: string;
  changes: string[];
  /** Pull request numbers in the public repository, if any. */
  pullRequests?: number[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "2026-09-05",
    title: "Rebuilt site goes live",
    changes: [
      "The data pipeline moved to scheduled GitHub Actions jobs and the site to Vercel, so pages are served from the database instead of a server that slept between visits.",
      "Shariah screening now comes from the PSX's own KMI All Shares Islamic Index, filtered before the AI model sees any candidate.",
      "Every published pick is recorded with its price at the time and marked to market on a public track record.",
    ],
  },
  {
    date: "2026-09-18",
    title: "Guides, and a named editor",
    changes: [
      "A guides section with the first eight guides.",
      "Each brief edition gets its own URL, and the editor responsible for the site is named.",
    ],
    pullRequests: [3, 4, 5],
  },
  {
    date: "2026-09-22",
    title: "Newsletter and consistent Shariah wording",
    changes: [
      "Newsletter signup, stored in the site's own database.",
      "\"Shariah compliant\" replaces \"halal\" across the site and social posts.",
    ],
    pullRequests: [13, 16, 17],
  },
  {
    date: "2026-09-23",
    title: "KSE-100 market map",
    changes: ["A market map of the KSE-100 constituents, sized by value traded."],
    pullRequests: [19, 20],
  },
  {
    date: "2026-09-30",
    title: "Database moved to Supabase",
    changes: [
      "The site and the pipeline moved to Supabase Postgres.",
      "Every table was closed to Supabase's auto-generated public REST API.",
    ],
    pullRequests: [25, 26, 27],
  },
  {
    date: "2026-10-22",
    title: "Optional accounts and saved portfolios",
    changes: [
      "Optional sign-in with an emailed link or Google, and saved portfolios with live price status.",
      "Trades, a watchlist and dividend income in the portfolio.",
      "Price alerts, and holdings import from a broker statement PDF.",
      "Price history charts, stock comparison, a technical summary gauge and volume bars.",
      "An archive of every news headline instead of only the current feed.",
      "Pages now rebuild only after new data arrives, inside PSX trading hours.",
    ],
    pullRequests: [35, 36, 38, 39, 41, 42, 44, 47],
  },
  {
    date: "2026-11-18",
    title: "New guides",
    changes: ["Guides on right shares, EPS and P/E ratios, and market versus limit orders."],
    pullRequests: [49],
  },
  {
    date: "2026-12-08",
    title: "Research methodology and open data",
    changes: [
      "A research page setting out the method, the evaluation against the KSE-100, limitations and ethics, with live figures.",
      "The full pick history can be downloaded as CSV from the track record page.",
      "This changelog and a publications page.",
    ],
  },
];

/** The releases, newest first, with the launch entry once the date is set. */
export function changelogEntries(): ChangelogEntry[] {
  const launch = launchDate();
  const entries = launch
    ? [
        ...CHANGELOG,
        {
          date: launch,
          title: "SmartSarmaya launches",
          changes: ["The first public version of SmartSarmaya goes live."],
        },
      ]
    : [...CHANGELOG];
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}
