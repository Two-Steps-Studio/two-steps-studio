"use client";

import { useEffect } from "react";

// "phc_xxx" is the placeholder from .env.example: with it every visit asked
// PostHog for a project that does not exist.
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const POSTHOG_KEY = KEY === "phc_xxx" ? undefined : KEY;

// PostHog EU in cookieless mode: nothing is stored on the device, so no
// consent banner is needed for analytics. Requests go through /ingest
// (rewritten to PostHog in next.config.ts) so they stay same-origin.
export default function Analytics() {
  useEffect(() => {
    if (!POSTHOG_KEY) return;
    // Loaded only when analytics is on: posthog-js is ~440 KB of JS that
    // every page shipped even with no key set.
    void import("posthog-js").then(({ default: posthog }) => posthog.init(POSTHOG_KEY, {
      api_host: "/ingest",
      ui_host: "https://eu.posthog.com",
      cookieless_mode: "always",
      capture_pageview: "history_change",
      autocapture: false,
      disable_session_recording: true,
    }));
  }, []);

  return null;
}
