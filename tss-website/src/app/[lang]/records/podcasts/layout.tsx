import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("podcasts", "/records/podcasts");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
