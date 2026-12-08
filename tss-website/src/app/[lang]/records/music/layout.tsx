import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("music", "/records/music");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
