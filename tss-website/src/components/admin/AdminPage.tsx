import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

// Shared by every panel in /admin, so they all start in the same place and
// none of them is a blank page while it loads or after a failed read.

export function AdminHeader({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="flex items-center gap-3 text-3xl md:text-4xl">
        <Icon className="size-8 shrink-0" aria-hidden /> <span className="min-w-0 break-words">{title}</span>
      </h1>
      <p className="text-muted-foreground">{children}</p>
    </header>
  );
}

/** What a panel shows instead of its content until the data is there. */
export function AdminState({ state, forbidden = "Ta strona jest dla administratorów.", retry }: {
  state: "loading" | "forbidden" | "error";
  forbidden?: string;
  retry: () => void;
}) {
  if (state === "loading") return <p role="status" className="py-12 text-center text-sm text-muted-foreground">Wczytuję...</p>;
  if (state === "forbidden") {
    return (
      <div className="mx-auto mt-20 max-w-md text-center">
        <h1 className="text-2xl">Brak dostępu</h1>
        <p className="mt-2 text-muted-foreground">{forbidden}</p>
      </div>
    );
  }
  return (
    <div role="alert" className="glass flex flex-col items-start gap-3 rounded-[var(--radius-card)] p-6">
      <p>Nie udało się wczytać danych.</p>
      <Button size="sm" variant="outline" onClick={retry}>Spróbuj ponownie</Button>
    </div>
  );
}
