import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("recruitment", "/recruitment");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
