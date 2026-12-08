import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("devGame", "/dev/game", { robots: { index: false, follow: false } });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
