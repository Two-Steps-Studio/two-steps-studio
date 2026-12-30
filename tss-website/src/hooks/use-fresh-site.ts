import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const EVERY = 10 * 60_000;

const siteBuild = () =>
  fetch("/api/health", { cache: "no-store" })
    .then(async (res) => ((await res.json()) as { build?: string }).build ?? null)
    .catch(() => null);

/** Sound, an open question or a tool at work: a reload would end it. */
const isBusy = () =>
  /\/dev\/tools/.test(location.pathname) ||
  [...document.querySelectorAll<HTMLMediaElement>("audio, video")].some((media) => !media.paused) ||
  document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;

/**
 * The desktop app stays open for weeks, on the site as it was when it opened.
 * After a deploy the page loads again while nobody is looking, or at once when
 * the person comes back to it, unless something was typed on it.
 * With the window in front, the next link brings the new site (Next does that).
 */
export function useFreshSite() {
  const pathname = usePathname();
  const typed = useRef(false);

  useEffect(() => {
    typed.current = false;
  }, [pathname]);

  useEffect(() => {
    let current: string | null = null;
    let checkedAt = 0;
    const check = async () => {
      checkedAt = Date.now();
      const build = await siteBuild();
      if (!build) return;
      current ??= build;
      if (build !== current && !typed.current && !isBusy()) location.reload();
    };
    const onInput = () => {
      typed.current = true;
    };
    const onShow = () => {
      if (!document.hidden && Date.now() - checkedAt > EVERY) void check();
    };
    void check();
    const timer = setInterval(() => document.hidden && void check(), EVERY);
    document.addEventListener("input", onInput, true);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);
}
