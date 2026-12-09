"use client";

import { useEffect } from "react";

// Production only: public/sw.js serves /_next/static cache-first, which is
// safe because production chunk names carry a content hash. `next dev`
// reuses chunk names while their content changes, so a worker left from an
// earlier visit served stale code ("module factory is not available").
// In dev, remove any such worker and its caches instead.
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister()));
      caches.keys().then((keys) => keys.filter((k) => k.startsWith("tss-")).forEach((k) => caches.delete(k)));
      return;
    }
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => {
      console.error("Service Worker registration failed:", err);
    });
  }, []);

  return null;
}
