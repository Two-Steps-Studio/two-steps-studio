import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { MiniSprite } from "@/components/doodles/Doodles";

/** The card of the sign-in, sign-up and password pages, with a sprite
 *  standing on its edge. */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[calc(100vh-200px)] w-full flex-col items-center justify-center py-4">
      <MiniSprite look="plain" className="relative z-10 -mb-2 size-20 sm:-mb-2.5 sm:size-28" />
      <Card className="glass w-full max-w-lg gap-5 rounded-[1.75rem] py-8 sm:gap-6 sm:py-10">{children}</Card>
    </div>
  );
}
