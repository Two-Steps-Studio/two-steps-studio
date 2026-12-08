import { Metadata } from "next";
import { islandOgImage } from "@/components/projects/island-theme";

export const metadata: Metadata = {
  title: "Games - Two Steps Studio",
  description: "Browse the catalog of games made by Two Steps Studio - filter by category, check details, and download your favorite titles.",
  openGraph: {
    title: "Games - Two Steps Studio",
    description: "Browse the catalog of games made by Two Steps Studio - filter by category, check details, and download your favorite titles.",
    url: "https://twostepsstudio.gg/games",
    images: [{ url: islandOgImage("games") }],
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
