import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("devPodcasts", "/dev/podcasts", { robots: { index: false, follow: false } });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
