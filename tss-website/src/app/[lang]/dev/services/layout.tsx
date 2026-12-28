import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/page-metadata";

// Studio services are hidden for now (kenic, 2026-12-09): out of the menu
// and the sitemap, and a 404 for whoever knows the address, so nothing can be
// ordered. The page and its code stay for later: to bring it back, return
// the children again.
export const generateMetadata = pageMetadata("services", "/dev/services", {
  robots: { index: false, follow: false },
});

export default function Layout() {
  notFound();
}
