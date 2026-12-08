import { Suspense } from "react";
import LoginPage from "./login";

// LoginPage reads useSearchParams(), which needs a Suspense boundary
// now that there is no route-wide loading.tsx.
export default function Page() {
  return (
    <Suspense>
      <LoginPage />
    </Suspense>
  );
}
