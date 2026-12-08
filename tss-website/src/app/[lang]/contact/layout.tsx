import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("contact", "/contact");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
