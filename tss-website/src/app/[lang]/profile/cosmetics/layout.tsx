import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("cosmetics", "/profile/cosmetics", { robots: { index: false } });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
