import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Disclaimer, SectionHeading } from "@/components/ui/Primitives";
import { filled, repoUrl, visibleTeam } from "@/config/project";
import { FAQ_ITEMS, faqSchema } from "@/lib/faq";
import { ogImages } from "@/lib/og";
import { CONTACT_EMAIL, EDITOR, SITE_NAME, SITE_URL } from "@/lib/site";

/**
 * The trust anchor page. Everything here has to be literally true, because the
 * Shariah claim is the reason anyone stays on the site. People and facts that
 * are not known yet come from src/config/project.ts and stay hidden until they
 * are filled in there.
 */
const TITLE = "About us and how the Shariah screening works";
const DESCRIPTION =
  "SmartSarmaya is free, Shariah-aware, educational research for the Pakistan Stock Exchange. Who builds it, how it is built, and how the screening uses the PSX KMI All Shares Islamic Index.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  openGraph: {
    title: `${TITLE} | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: `${SITE_URL}/about`,
    images: ogImages({ type: "page", page: "about" }),
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} | ${SITE_NAME}`,
    description: DESCRIPTION,
    images: ogImages({ type: "page", page: "about" }).map((image) => image.url),
  },
};

const LINK = "font-semibold text-emerald-600 underline-offset-2 hover:underline";

function Card({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="card mt-5 scroll-mt-20 p-5 sm:p-6">
      <h2 className="text-base font-bold text-navy-900">{title}</h2>
      <div className="mt-3 space-y-4 text-sm leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  const team = visibleTeam();
  const repo = repoUrl();
  const founderBio = EDITOR.bio;
  const linkedin = filled(EDITOR.sameAs[0]);

  return (
    <div className="px-4 py-12 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema(`${SITE_URL}/about`)) }}
      />
      <div className="mx-auto max-w-3xl">
        <SectionHeading
          as="h1"
          eyebrow="About"
          title={`What ${SITE_NAME} is`}
          description="Free, Shariah-aware, educational research for people who invest on the Pakistan Stock Exchange."
        />

        <div className="card p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">Mission</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            To give every retail investor on the PSX the kind of research that usually sits behind
            a broker subscription, for free: what a company&apos;s numbers say, whether it passes
            the exchange&apos;s Shariah screen, and an honest public record of how our own ideas
            have done. It is built to teach and to inform, not to tell anyone what to buy.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-slate-700">
            {SITE_NAME} reads public Pakistan Stock Exchange data, computes the technical numbers
            that most retail investors never have time to calculate, and uses an AI model to
            explain them in plain language. You can audit a portfolio, look up any listed company,
            and read the Shariah-compliant picks published each trading day. Every tool works
            without an account and without a fee.
          </p>
        </div>

        <Card title="The story so far">
          <p>
            {SITE_NAME} started in June 2026 as a personal portfolio spreadsheet, analysed by hand
            with an AI model. In July it became a script that emailed a daily report, and soon
            after a public website.
          </p>
          <p>
            That first site taught the lesson the project is now built around. When its hosting
            plan changed, the scheduled jobs stopped without any warning, and the site went on
            showing old prices for weeks before anyone noticed. It was rebuilt from scratch and
            went live again on 5 September 2026: the data jobs now run on a schedule with a
            monitor that fails loudly when anything goes stale, Shariah screening comes from the
            exchange&apos;s own index, and every pick is written to a public{" "}
            <Link href="/track-record" className={LINK}>
              track record
            </Link>
            .
          </p>
          <p>
            What has changed since is listed in the{" "}
            <Link href="/changelog" className={LINK}>
              changelog
            </Link>
            , and the method is set out in full on the{" "}
            <Link href="/research" className={LINK}>
              research page
            </Link>
            .
          </p>
        </Card>

        <section id="editor" className="card mt-5 scroll-mt-20 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">Who is responsible for it</h2>
          <div className="mt-4 flex flex-col gap-1">
            <p className="text-base font-bold text-navy-900">{EDITOR.name}</p>
            <p className="text-sm text-slate-600">{EDITOR.jobTitle}</p>
            {linkedin ? (
              <a href={linkedin} className={`${LINK} text-sm`} rel="me noopener noreferrer" target="_blank">
                LinkedIn profile
              </a>
            ) : null}
          </div>
          {founderBio ? (
            <p className="mt-3 text-sm leading-relaxed text-slate-700">{founderBio}</p>
          ) : null}
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            The briefs, picks and company notes are written by a language model from exchange
            data, as described below, and published automatically. {EDITOR.name} sets the rules
            the model works under, decides what the site does and does not claim, and is the
            person to write to when something on it is wrong:{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </section>

        {team.length ? (
          <section id="team" className="mt-5 scroll-mt-20">
            <h2 className="text-base font-bold text-navy-900">Team</h2>
            <ul className="mt-3 grid gap-4 sm:grid-cols-2">
              {team.map((person) => {
                const bio = filled(person.bio);
                return (
                  <li key={`${person.name}-${person.role}`} className="card p-5">
                    <p className="text-base font-bold text-navy-900">{person.name}</p>
                    <p className="text-sm text-slate-600">{person.role}</p>
                    <p className="text-sm text-slate-600">{person.affiliation}</p>
                    {bio ? (
                      <p className="mt-2 text-sm leading-relaxed text-slate-700">{bio}</p>
                    ) : null}
                    <a
                      href={person.profileUrl}
                      className={`${LINK} mt-2 inline-block text-sm`}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Profile
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <Card id="how-it-is-built" title="How it is built">
          <ul className="space-y-3">
            <li>
              <strong className="text-navy-900">The site.</strong> Next.js, served from the
              database by server components, so a page view never waits on an AI model or a
              scraper.
            </li>
            <li>
              <strong className="text-navy-900">Market data.</strong> The PSX Data Portal at
              dps.psx.com.pk: prices, volumes, index levels, dividends with book closure dates, and
              the AGM and EOGM calendar. Collected by scheduled Python jobs and stored in Postgres.
            </li>
            <li>
              <strong className="text-navy-900">Headlines.</strong> Google News RSS, used as
              context for the AI brief and picks.
            </li>
            <li>
              <strong className="text-navy-900">Shariah screening.</strong> Membership of the KMI
              All Shares Islamic Index published by the Pakistan Stock Exchange, applied before the
              AI sees any candidate.
            </li>
            <li>
              <strong className="text-navy-900">AI-written explanations.</strong> Open-weight
              language models served by Groq, with Google Gemini as the fallback. The model ranks
              and explains; every price, buy zone and target is calculated in code from stored
              data.
            </li>
          </ul>
          <p>
            The full method, how picks are scored and what the numbers cannot tell you are on the{" "}
            <Link href="/research" className={LINK}>
              research page
            </Link>
            .
            {repo ? (
              <>
                {" "}
                The source code is public on{" "}
                <a href={repo} className={LINK} rel="noopener noreferrer" target="_blank">
                  GitHub
                </a>
                .
              </>
            ) : null}
          </p>
        </Card>

        <Card title="How the Shariah screening actually works">
          <p>
            Shariah status on this site comes from exactly one source: the{" "}
            <strong className="font-semibold text-navy-900">KMI All Shares Islamic Index</strong>{" "}
            published by the Pakistan Stock Exchange. A company carries the Shariah verified badge
            here if, and only if, the exchange lists it as a constituent of that index. When the
            exchange adds or removes a company, the badge on this site follows.
          </p>
          <p>
            The AI never decides what is Shariah compliant. It is not asked to. Before the model
            sees anything, the candidate list is filtered down to KMI constituents only, so the
            model is choosing among stocks the exchange has already screened. If the model names a
            company outside that list, the pick is discarded before it is saved. The compliance
            decision sits with the exchange and the scholars who advise its index methodology, not
            with a language model and not with us.
          </p>
          <p>
            Two honest caveats. Index membership is reviewed periodically, so a company can pass a
            screen and later fail one. And index membership is a screen, not a personal ruling. If
            a specific holding matters to you religiously, ask a qualified scholar. We are not one.
          </p>
        </Card>

        <Card title="Who it is for">
          <p>
            Pakistani retail investors who want to understand a company before buying it, who
            care whether a stock is Shariah compliant, and who would rather read a page of
            reasoning than act on a one-line tip.
          </p>
          <p>
            It is not built for day traders. The indicators are computed from daily closing
            prices, so nothing here is fast enough for intraday work.
          </p>
        </Card>

        <Card title="What we deliberately do not do">
          <ul className="space-y-2.5">
            <li>
              We do not give personal investment advice. Nothing here is tailored to your income,
              your goals or your risk tolerance, because we know none of those things.
            </li>
            <li>
              We do not issue religious rulings. The badge reports index membership. It is not a
              fatwa.
            </li>
            <li>
              We are not a broker and we cannot place trades. We are not registered with the SECP
              as an investment adviser.
            </li>
            <li>
              We do not run a paid tier or a paid signal group, and we do not take payment to
              feature a stock. The free brief and picks are also posted to our social channels.
            </li>
            <li>
              We do not keep what you type into the portfolio audit: holdings entered there are
              used for that one request and then discarded. An account is optional and only needed
              to save a portfolio; what it stores is set out in the{" "}
              <Link href="/privacy-policy" className={LINK}>
                privacy policy
              </Link>
              .
            </li>
          </ul>
        </Card>

        <Card title="Limitations, stated honestly">
          <ul className="space-y-2.5">
            <li>
              <strong className="text-navy-900">Data can be delayed or wrong.</strong> Prices come
              from the exchange portal and may lag the live market. Corporate actions such as
              splits and bonus issues can distort a history before it is adjusted.
            </li>
            <li>
              <strong className="text-navy-900">The analysis is mostly technical.</strong> We do
              not read financial statements line by line, model earnings, or judge management.
              Support and resistance are swing levels from closing prices, not intraday pivots.
            </li>
            <li>
              <strong className="text-navy-900">AI writing can be confidently wrong.</strong> The
              numbers are pinned to the database, but the narrative around them is generated text
              and can misread a situation or overstate a case.
            </li>
            <li>
              <strong className="text-navy-900">The track record is tracked picks, not investor
              returns.</strong> It ignores brokerage, CDC charges, taxes and dividends, and a few
              months of overlapping picks prove very little. The research page lists the{" "}
              <Link href="/research#limitations" className={LINK}>
                biases in full
              </Link>
              .
            </li>
            <li>
              <strong className="text-navy-900">PSX is a thin market.</strong> Some listed
              companies trade rarely. A signal on a stock with almost no volume is close to
              meaningless, and you may not be able to exit at the price you see.
            </li>
          </ul>
        </Card>

        <Card title="Free, and how it is funded">
          <p>
            Everything on {SITE_NAME} is free to use. The site is paid for by Google AdSense
            advertising, which is why you see ad slots on some pages. We do not accept payment from
            listed companies, brokers or fund managers to cover a stock, and no advertiser has any
            say in what the picks are. If that ever changes it will be stated on this page first.
          </p>
        </Card>

        <Card id="contact" title="Contact">
          <p>
            Questions, corrections, research enquiries, or a data error you want fixed: write to{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>
              {CONTACT_EMAIL}
            </a>{" "}
            or use the{" "}
            <Link href="/contact" className={LINK}>
              contact page
            </Link>
            . The{" "}
            <Link href="/privacy-policy" className={LINK}>
              privacy policy
            </Link>{" "}
            and{" "}
            <Link href="/terms-of-service" className={LINK}>
              terms of service
            </Link>{" "}
            set out the rest.
          </p>
        </Card>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">Common questions</h2>
          <dl className="mt-3 space-y-4">
            {FAQ_ITEMS.map((item) => (
              <div key={item.question}>
                <dt className="text-sm font-semibold text-navy-900">{item.question}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-slate-700">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </div>

        <Disclaimer className="mt-8" />
      </div>
    </div>
  );
}
