import type { Metadata } from "next";
import Link from "next/link";
import { Disclaimer, SectionHeading } from "@/components/ui/Primitives";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "How SmartSarmaya handles data: optional accounts and saved portfolios, what we store and why, and what Google Analytics and AdSense cookies collect when you use our free PSX tools.",
  alternates: { canonical: "/privacy-policy" },
};

const LAST_UPDATED = "8 December 2026";

export default function PrivacyPolicyPage() {
  return (
    <div className="px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <SectionHeading
          as="h1"
          eyebrow={`Last updated ${LAST_UPDATED}`}
          title="Privacy policy"
          description="What we collect, what we do not collect, and which third parties see anything at all. Written to be read rather than skimmed past."
        />

        <div className="card p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">The short version</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            Every tool on SmartSarmaya works without an account. If you choose to create one, we
            store your email address, a display name and the holdings you save, only so we can
            show you your portfolio; you can delete all of it yourself, permanently, from the
            account page. There are no passwords: you sign in with an emailed link or Google. We
            also store an email address if you ask for the newsletter. Holdings you type into the
            free audit tool are used to answer that one request and are never written to our
            database. Beyond that it is ordinary web hosting: our server keeps short lived request
            logs, and Google Analytics and Google AdSense run on the site and set their own
            cookies.
          </p>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">1. Who we are</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            {SITE_NAME} is an independent educational research site covering the Pakistan Stock
            Exchange, operated from Pakistan. This policy covers the website at smartsarmaya.com
            and its subdomains. You can reach us at{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="font-semibold text-emerald-600 underline-offset-2 hover:underline"
            >
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">2. What we do not collect</h2>
          <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-700">
            <li>
              <strong className="text-navy-900">No passwords, and no account required.</strong>{" "}
              An account is optional and only needed to save a portfolio. Signing in uses a link
              emailed to you or your Google account, so we never hold a password for you. What an
              account stores is listed in section 3.
            </li>
            <li>
              <strong className="text-navy-900">Audit tool entries are not stored.</strong> When
              you enter symbols, quantities and buy prices into the portfolio audit tool, that
              information is held in memory only for as long as it takes to produce your report. It
              is not written to our database, not attached to an identity or account, and not
              reused for any other purpose. Close the tab and it is gone. Holdings you save to your
              own portfolio while signed in are different, and are covered in section 3.
            </li>
            <li>
              <strong className="text-navy-900">No financial account details.</strong> We never ask
              for your CDC account number, broker credentials, bank details, CNIC or NTN, and you
              should never send them to us.
            </li>
            <li>
              <strong className="text-navy-900">No payment data.</strong> The site is free, so
              there is no checkout and no card processing.
            </li>
          </ul>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">3. What is collected</h2>
          <ul className="mt-3 space-y-3 text-sm leading-relaxed text-slate-700">
            <li>
              <strong className="text-navy-900">Server logs and IP address.</strong> Like any
              website, our hosting records each request with an IP address, timestamp, the page or
              API route requested, browser user agent and referring page. We use this to keep the
              site running, to debug errors, and to apply rate limits so that one visitor or bot
              cannot exhaust the free AI quota that funds the tools for everyone else. These logs
              are retained for a short operational period and are not used to build a profile of
              you.
            </li>
            <li>
              <strong className="text-navy-900">Analytics events.</strong> Google Analytics records
              which pages are viewed, roughly where in the world the visit came from, the device
              and browser type, and how visitors move between pages. We look at this in aggregate
              to decide what to build next.
            </li>
            <li>
              <strong className="text-navy-900">Our own page view counter.</strong> Each time a
              page opens, your browser tells our server the page&apos;s path (for example
              /track-record) and whether you arrived from another site. We add one to that
              day&apos;s count for the page, and that count is all we store: no cookie, no IP
              address, no device details and nothing that could identify you or link one view to
              another. The totals are for our own records and are not shown publicly. If your
              browser sends Do Not Track or Global Privacy Control, nothing is counted.
            </li>
            <li>
              <strong className="text-navy-900">Advertising signals.</strong> Google AdSense
              collects the information it needs to serve and measure ads. See section 5.
            </li>
            <li>
              <strong className="text-navy-900">Your email address, if you subscribe.</strong> The
              newsletter signup stores the address you type, the page you signed up from and the
              time you did it. The page and time are the record that you asked for the emails. We
              use the address for nothing but sending the newsletter: it is never sold, shared or
              passed to an advertiser. Every email carries a one-click unsubscribe link, and you
              can also write to us to be removed. When you unsubscribe we keep the address on a
              suppression record rather than deleting it, so that a later send cannot accidentally
              email you again; say so in your message if you would rather it were erased outright.
            </li>
            <li>
              <strong className="text-navy-900">
                Your account and saved portfolio, if you create one.
              </strong>{" "}
              Supabase, which runs our sign-in, holds your email address, how you signed in
              (email link or Google) and when. Our database holds your first and last name and,
              if you add one, a phone number, which we do not use to call or message you; for each
              stock you hold, the symbol, number of shares, average cost and when you last changed
              it; each buy or sell you record (date, shares and price); the stocks on your
              watchlist; and any price alerts you set, with the email address to tell. A sign-in
              cookie keeps you signed in. We use this only to show you your own
              portfolio. It is never sold, shared, shown to other visitors, sent to an AI provider
              or advertiser, or passed to Google Analytics. Deleting your account from the account
              page erases the sign-in, the profile and every holding immediately and permanently.
            </li>
            <li>
              <strong className="text-navy-900">Statements you import.</strong> A statement PDF
              is read in your browser and never uploaded to us. Its text, with account numbers,
              CNIC, phone numbers and email addresses removed first, is sent to our AI provider
              to find the holdings, and is not stored. Only the rows you confirm are saved to your
              portfolio.
            </li>
            <li>
              <strong className="text-navy-900">Anything you email us.</strong> If you write to us,
              we keep that message and your email address for as long as needed to deal with it.
            </li>
          </ul>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">4. Google Analytics</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            We use Google Analytics to understand traffic. It sets cookies in your browser and
            sends usage data to Google. We do not send Google Analytics any portfolio content, any
            stock symbols you looked up privately in the audit tool, or anything that identifies
            you personally. You can block it with a browser extension such as the Google Analytics
            opt out add on, or with any standard content blocker, and the site will still work.
          </p>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">
            5. Google AdSense, cookies and personalised advertising
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            SmartSarmaya is free because it carries advertising served by Google AdSense. This is
            the only thing paying for the hosting, the database and the domain.
          </p>
          <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-700">
            <li>
              Third party vendors, including Google, use cookies to serve ads based on your prior
              visits to this website or other websites.
            </li>
            <li>
              Google&apos;s use of advertising cookies enables it and its partners to serve ads to
              you based on your visit to this site and other sites on the internet.
            </li>
            <li>
              You can opt out of personalised advertising by visiting Google Ads Settings at
              adssettings.google.com. Turning personalisation off does not remove ads, it only
              makes them less targeted.
            </li>
            <li>
              You can opt out of third party vendor cookies more broadly through
              aboutads.info/choices, and you can block or delete cookies in your browser settings
              at any time.
            </li>
            <li>
              Where required, Google presents a consent notice to visitors in regions such as the
              European Economic Area and the United Kingdom before setting non essential cookies.
            </li>
          </ul>
          <p className="mt-4 text-sm leading-relaxed text-slate-700">
            We do not receive your identity from Google. We see aggregate earnings and performance
            reports only.
          </p>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">6. Third parties who process data</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            Running the site means some data passes through infrastructure we do not own. These are
            all of them.
          </p>
          <div className="table-scroll mt-4">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2.5">Provider</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">What it sees</th>
                </tr>
              </thead>
              <tbody className="text-slate-700">
                <tr className="border-t border-slate-100">
                  <td className="px-3 py-2.5 font-semibold text-navy-900">Vercel</td>
                  <td className="px-3 py-2.5">Website hosting and delivery</td>
                  <td className="px-3 py-2.5">
                    Request logs, IP address, user agent, requested route
                  </td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="px-3 py-2.5 font-semibold text-navy-900">Supabase</td>
                  <td className="px-3 py-2.5">
                    Database and sign-in, for market data, published picks, newsletter subscriptions
                    and accounts
                  </td>
                  <td className="px-3 py-2.5">
                    Stock prices, indicators and picks; the email address of newsletter subscribers
                    and account holders; and the holdings saved in each account
                  </td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="px-3 py-2.5 font-semibold text-navy-900">Resend</td>
                  <td className="px-3 py-2.5">Email delivery, for sign-in links and price alerts</td>
                  <td className="px-3 py-2.5">
                    Your email address and the email we send you: a sign-in link, or which
                    stock crossed your alert price
                  </td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="px-3 py-2.5 font-semibold text-navy-900">Groq</td>
                  <td className="px-3 py-2.5">Primary AI model provider</td>
                  <td className="px-3 py-2.5">
                    Stock prompts, optional portfolio commentary with symbols, weights and rounded returns,
                    and the text of imported statements with identifying numbers removed
                  </td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="px-3 py-2.5 font-semibold text-navy-900">Google</td>
                  <td className="px-3 py-2.5">
                    Gemini fallback model, Analytics, AdSense, fonts, and Google sign-in if you
                    choose it
                  </td>
                  <td className="px-3 py-2.5">
                    Prompt text on fallback, analytics and advertising signals, and, if you sign in
                    with Google, that you signed in to SmartSarmaya
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-slate-700">
            Portfolio calculations run without AI by default. If you enable commentary, we send
            symbols, weights, rounded percentage returns and market context without quantities
            or purchase prices. Stock analysis also sends market context to
            the AI provider so it can generate the answer. Each provider handles that request
            under its own privacy terms, so if the composition of your portfolio is sensitive to
            you, consider using the tool with a subset of your holdings.
          </p>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">7. We do not sell your data</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            We do not sell, rent or trade personal information, and we do not share it with data
            brokers, brokerages, listed companies or fund managers. There is no mailing list to be
            added to. We would disclose information only where a valid legal order under Pakistani
            law required it, or where it was strictly necessary to investigate abuse of the service.
          </p>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">8. Children</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            SmartSarmaya is intended for adults who are able to open a brokerage account, and it is
            not directed at children under 13. We do not knowingly collect personal information
            from children. If you believe a child has sent us personal information by email, write
            to us and we will delete it.
          </p>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">9. International transfers</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            The site is operated for a Pakistani audience, but the providers listed above run
            servers outside Pakistan, including in the United States and Europe. Using the site
            means your request data is processed in those countries, where data protection law may
            differ from Pakistani law. We limit what is stored: an account is optional, and holds
            only your email address, a display name and the holdings you choose to save.
          </p>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">10. Your choices</h2>
          <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-700">
            <li>
              Delete your account, profile and saved holdings at any time from the account page.
              It takes effect immediately.
            </li>
            <li>Starred stock symbols stay in local storage on this browser. Use Clear watchlist
              in the stock directory to remove them.</li>
            <li>Block or delete cookies in your browser at any time.</li>
            <li>Turn off personalised ads at Google Ads Settings.</li>
            <li>Use a content blocker to stop analytics and ad scripts loading.</li>
            <li>
              Leave AI commentary off to calculate your portfolio without sharing it with an AI provider.
            </li>
            <li>
              Ask us to delete any email correspondence we hold from you by writing to{" "}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="font-semibold text-emerald-600 underline-offset-2 hover:underline"
              >
                {CONTACT_EMAIL}
              </a>
              .
            </li>
          </ul>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">11. Changes to this policy</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            If we change how data is handled, this page is updated and the date at the top changes
            with it. Continuing to use the site after that means you accept the revised policy.
          </p>
        </div>

        <div className="card mt-5 p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900">12. Contact</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">
            Questions about privacy go to{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="font-semibold text-emerald-600 underline-offset-2 hover:underline"
            >
              {CONTACT_EMAIL}
            </a>
            . You may also want the{" "}
            <Link
              href="/terms-of-service"
              className="font-semibold text-emerald-600 underline-offset-2 hover:underline"
            >
              terms of service
            </Link>{" "}
            or the{" "}
            <Link
              href="/about"
              className="font-semibold text-emerald-600 underline-offset-2 hover:underline"
            >
              about page
            </Link>
            , which explains where the market data comes from.
          </p>
        </div>

        <Disclaimer className="mt-8" />
      </div>
    </div>
  );
}
