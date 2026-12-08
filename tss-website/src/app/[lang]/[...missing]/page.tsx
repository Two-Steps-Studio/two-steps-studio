import { notFound } from "next/navigation";

// Unknown addresses under /pl and /en get the site's own 404 (inside the
// layout, in the right language) instead of Next's bare default page.
export default function Missing() {
  notFound();
}
