import { connection } from "next/server";
import LoginPage from "./login";

// Rendered per request, because LoginPage reads useSearchParams(): prerendered,
// the page came without the card, which then pushed the footer down.
export default async function Page() {
  await connection();
  return <LoginPage />;
}
