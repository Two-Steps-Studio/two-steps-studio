import { pageMetadata } from "@/lib/page-metadata";
import { connection } from "next/server";

export const generateMetadata = pageMetadata("registration", "/registration");

export default async function Layout({ children }: { children: React.ReactNode }) {
  // Rendered per request, because the page reads useSearchParams() - see login/page.tsx.
  await connection();
  return children;
}
