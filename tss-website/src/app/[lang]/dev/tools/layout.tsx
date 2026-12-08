import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("tools", "/dev/tools");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
