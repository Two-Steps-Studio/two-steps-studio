import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("download", "/download");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
