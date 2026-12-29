import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { MiniSprite } from "@/components/doodles/Doodles";
import { Scene } from "@/components/Scene";

/** The card of the sign-in, sign-up and password pages: next to the city gate
 *  on a wide screen, with a sprite standing on its edge on a narrow one. */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-200px)] w-full max-w-6xl items-center justify-center gap-12 py-4">
      <Scene name="welcome" className="min-w-0 flex-1 max-xl:hidden" />
      <div className="flex w-full max-w-lg flex-col items-center">
        <MiniSprite look="plain" className="relative z-10 -mb-2 size-20 sm:-mb-2.5 sm:size-28 xl:hidden" />
        <Card className="glass w-full gap-5 rounded-[1.75rem] py-8 sm:gap-6 sm:py-10">{children}</Card>
      </div>
    </div>
  );
}
