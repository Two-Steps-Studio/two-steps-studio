import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Kosmetyki profilu - Two Steps Studio",
  robots: { index: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
