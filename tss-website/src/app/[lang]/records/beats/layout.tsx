import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("beats", "/records/beats");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
