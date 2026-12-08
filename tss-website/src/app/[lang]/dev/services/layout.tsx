import { pageMetadata } from "@/lib/page-metadata";

// Kept as the canonical services page (the near-identical /services route
// now redirects here, see next.config.ts) rather than the other way
// around - a deliberate choice, not the "duplicate, noindex it" state
// this file used to be in.
export const generateMetadata = pageMetadata("services", "/dev/services");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
