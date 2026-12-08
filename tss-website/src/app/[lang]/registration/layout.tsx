import { pageMetadata } from "@/lib/page-metadata";
import { Suspense } from "react";

export const generateMetadata = pageMetadata("registration", "/registration");

export default function Layout({ children }: { children: React.ReactNode }) {
  // The page reads useSearchParams(), which needs a Suspense boundary now that
  // there is no route-wide loading.tsx.
  return <Suspense>{children}</Suspense>;
}
