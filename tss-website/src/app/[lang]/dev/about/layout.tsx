import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("devAbout", "/dev/about");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
