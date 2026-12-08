import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("login", "/login");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
