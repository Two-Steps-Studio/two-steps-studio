"use client";

import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { useLanguage } from "@/hooks/use-translation";
import { intlLocale } from "@/lib/i18n";

// Offline reading (decision 12, public/sw.js): the page may be a saved
// copy, so say so - with when it was saved (the server stamps
// <body data-rendered-at>), so a balance or a level reads as "as of then".

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function OfflineBanner() {
  const { t, language } = useLanguage();
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
  if (!offline) return null;
  const at = document.body.dataset.renderedAt;
  const when = at
    ? new Date(at).toLocaleString(intlLocale(language), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;
  return (
    <div role="status" className="mb-6 flex items-center gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] px-4 py-3 text-sm">
      <WifiOff aria-hidden="true" className="h-4 w-4 shrink-0" />
      <p>
        <strong>{t.offline.title}</strong> {when ? t.offline.savedAt.replace("{time}", when) : t.offline.saved} {t.offline.readOnly}
      </p>
    </div>
  );
}
