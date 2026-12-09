import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeading } from "@/components/ui/Primitives";
import { repoUrl } from "@/config/project";
import { changelogEntries } from "@/content/changelog";
import { longDate } from "@/lib/format";
import { ogImages } from "@/lib/og";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const TITLE = "Changelog";
const DESCRIPTION =
  "A dated list of SmartSarmaya releases: what changed on the site and in how the Shariah-compliant PSX picks are made, and when.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/changelog" },
  openGraph: {
    title: `${TITLE} | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: `${SITE_URL}/changelog`,
    images: ogImages({ type: "page", page: "changelog" }),
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} | ${SITE_NAME}`,
    description: DESCRIPTION,
    images: ogImages({ type: "page", page: "changelog" }).map((image) => image.url),
  },
};

export default function ChangelogPage() {
  const entries = changelogEntries();
  const repo = repoUrl();

  return (
    <div className="px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <SectionHeading
          as="h1"
          eyebrow="Changelog"
          title="What changed, and when"
          description="Releases of the site and changes to the method, newest first. Changes to how picks are made or scored are also reflected on the research page."
        />

        <ol className="relative space-y-5 border-l border-slate-200 pl-6">
          {entries.map((entry) => (
            <li key={`${entry.date}-${entry.title}`} className="relative">
              <span
                aria-hidden="true"
                className="absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500"
              />
              <article className="card p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <time dateTime={entry.date}>{longDate(`${entry.date}T12:00:00+05:00`)}</time>
                </p>
                <h2 className="mt-1 text-base font-bold text-navy-900">{entry.title}</h2>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700">
                  {entry.changes.map((change) => (
                    <li key={change}>{change}</li>
                  ))}
                </ul>
                {repo && entry.pullRequests?.length ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Pull requests:{" "}
                    {entry.pullRequests.map((number, index) => (
                      <span key={number}>
                        {index > 0 ? ", " : null}
                        <a
                          href={`${repo.replace(/\/$/, "")}/pull/${number}`}
                          className="font-semibold text-emerald-700 hover:underline"
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          #{number}
                        </a>
                      </span>
                    ))}
                  </p>
                ) : null}
              </article>
            </li>
          ))}
        </ol>

        <p className="mt-8 text-sm text-slate-600">
          How the picks are made and scored is described on the{" "}
          <Link href="/research" className="font-semibold text-emerald-600 hover:underline">
            research page
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
