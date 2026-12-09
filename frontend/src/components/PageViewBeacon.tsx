"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Sends one first-party page view per navigation to /api/pv.
 *
 * No cookie, no storage, no identifier: only the path, and whether this view
 * arrived from outside the site (the start of a visit). Visitors who ask not
 * to be tracked, through Do Not Track or Global Privacy Control, are skipped.
 */
type PrivacyNavigator = Navigator & { globalPrivacyControl?: boolean };

export default function PageViewBeacon() {
  const pathname = usePathname();
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    // Development renders effects twice; a path is counted once per navigation.
    if (lastSent.current === pathname) return;

    const nav = navigator as PrivacyNavigator;
    if (nav.doNotTrack === "1" || nav.globalPrivacyControl === true || nav.webdriver) return;

    let entry = false;
    if (lastSent.current === null) {
      try {
        entry = !document.referrer || new URL(document.referrer).origin !== window.location.origin;
      } catch {
        entry = true;
      }
    }
    lastSent.current = pathname;

    const body = JSON.stringify({ path: pathname, entry });
    try {
      if (typeof nav.sendBeacon === "function") {
        nav.sendBeacon("/api/pv", new Blob([body], { type: "text/plain" }));
      } else {
        void fetch("/api/pv", { method: "POST", body, keepalive: true }).catch(() => undefined);
      }
    } catch {
      // A page view is never worth an error.
    }
  }, [pathname]);

  return null;
}
