import { Suspense } from "react";
import { pageMetadata } from "@/lib/page-metadata";

export const generateMetadata = pageMetadata("resetPassword", "/reset-password", { robots: { index: false } });

// The page reads useSearchParams(), which needs a Suspense boundary now
// that there is no route-wide loading.tsx (that one turned every
// notFound()/redirect() into an HTTP 200).
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense>{children}</Suspense>;
}
