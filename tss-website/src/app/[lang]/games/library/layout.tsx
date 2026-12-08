import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("library", "/games/library");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
