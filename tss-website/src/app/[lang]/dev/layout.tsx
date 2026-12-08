import { Metadata } from "next";
import { islandOgImage } from "@/components/projects/island-theme";

export const metadata: Metadata = {
  title: "DEV - Two Steps Studio",
  description: "The Two Steps Studio development team - projects",
  openGraph: {
    title: "DEV - Two Steps Studio",
    description: "The Two Steps Studio development team - projects",
    url: "https://twostepsstudio.gg/dev",
    images: [{ url: islandOgImage("dev") }],
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
