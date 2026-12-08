import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeading } from "@/components/ui/Primitives";
import { PUBLICATIONS, type PublicationStatus } from "@/content/publications";
import { ogImages } from "@/lib/og";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const TITLE = "Publications";
const DESCRIPTION =
  "Papers, preprints and articles about SmartSarmaya, its exchange-grounded Shariah screening and its public track record of AI stock picks.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/publications" },
  openGraph: {
    title: `${TITLE} | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: `${SITE_URL}/publications`,
    images: ogImages({ type: "page", page: "publications" }),
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} | ${SITE_NAME}`,
    description: DESCRIPTION,
    images: ogImages({ type: "page", page: "publications" }).map((image) => image.url),
  },
};

const STATUS: Record<PublicationStatus, { label: string; className: string }> = {
  draft: { label: "Draft", className: "badge badge-neutral" },
  submitted: { label: "Submitted", className: "badge badge-neutral" },
  accepted: { label: "Accepted", className: "badge badge-halal" },
  published: { label: "Published", className: "badge badge-halal" },
};

export default function PublicationsPage() {
  const items = [...PUBLICATIONS].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <SectionHeading
          as="h1"
          eyebrow="Publications"
          title="Papers, preprints and articles"
          description="Written work about SmartSarmaya and the method behind it."
        />

        {items.length ? (
          <ul className="space-y-4">
            {items.map((item) => {
              const status = STATUS[item.status];
              return (
                <li key={`${item.date}-${item.title}`} className="card p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={status.className}>{status.label}</span>
                    <time dateTime={item.date} className="text-xs text-slate-500">
                      {item.date}
                    </time>
                  </div>
                  <h2 className="mt-2 text-base font-bold text-navy-900">
                    {item.link ? (
                      <a
                        href={item.link}
                        className="hover:text-emerald-700 hover:underline"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {item.title}
                      </a>
                    ) : (
                      item.title
                    )}
                  </h2>
                  {item.authors?.length ? (
                    <p className="mt-1 text-sm text-slate-600">{item.authors.join(", ")}</p>
                  ) : null}
                  <p className="mt-1 text-sm italic text-slate-600">{item.venue}</p>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="card p-5 sm:p-6">
            <h2 className="text-base font-bold text-navy-900">Paper in preparation</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              A paper describing the method and the track record is in preparation. It will be
              listed here, with its status, once there is something to read. Until then, the{" "}
              <Link href="/research" className="font-semibold text-emerald-600 hover:underline">
                research page
              </Link>{" "}
              sets out the method and live results, and the full pick history can be downloaded
              from the{" "}
              <Link href="/track-record" className="font-semibold text-emerald-600 hover:underline">
                track record
              </Link>
              .
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
