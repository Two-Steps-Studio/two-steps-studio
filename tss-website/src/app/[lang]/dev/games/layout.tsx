import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("devGames", "/dev/games", { robots: { index: false, follow: false } });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
