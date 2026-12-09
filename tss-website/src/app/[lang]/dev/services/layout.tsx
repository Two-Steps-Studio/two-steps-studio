import { pageMetadata } from "@/lib/page-metadata";

// Studio services are hidden for now (kenic, 2026-12-09): out of the menu
// and the sitemap, and not indexed. The page and its code stay for later;
// /services still redirects here (next.config.ts).
export const generateMetadata = pageMetadata("services", "/dev/services", {
  robots: { index: false, follow: false },
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
