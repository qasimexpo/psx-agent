import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // The open data file is the one /api/ path worth crawling: the track
        // record's Dataset markup points to it. The longer rule wins.
        allow: ["/", "/api/track-record.csv"],
        // The analysis endpoints cost AI quota and return nothing useful to a
        // crawler, so they are kept out of the crawl budget.
        // /admin is password protected and also sends noindex.
        disallow: ["/api/", "/portfolio", "/account", "/login", "/auth/", "/admin"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
