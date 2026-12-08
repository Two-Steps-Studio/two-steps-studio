import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("regulations", "/terms/regulations");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
