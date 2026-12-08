import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("devMusic", "/dev/music", { robots: { index: false, follow: false } });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
