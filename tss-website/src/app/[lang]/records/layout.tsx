import { Metadata } from "next";
import { islandOgImage } from "@/components/projects/island-theme";

export const metadata: Metadata = {
  title: 'Beats, Podcasts and Music - Two Steps Studio',
  description: 'Beatmaps, podcasts and original music. Discover the latest releases from Two Steps Studio. Connect with fans and creators.',
  openGraph: {
    title: 'Beats and Music - Two Steps Studio',
    description: 'Beats, podcasts and original music. Discover the latest releases from Two Steps Studio.',
    url: 'https://twostepsstudio.gg/records',
    images: [{ url: islandOgImage("records") }],
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
