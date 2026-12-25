import { CircleAlert, CircleCheck, Clock } from "lucide-react";
import type { SiteVersion } from "@/lib/pipelines";

const SETUP = "sudo bash scripts/nas-setup.sh";
const when = (iso: string) => new Date(iso).toLocaleString("pl-PL", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** Whether the server runs the newest version of the site. */
export function SiteStatus({ site }: { site: SiteVersion }) {
  const Icon = { current: CircleCheck, waiting: Clock, manual: CircleAlert, stuck: CircleAlert }[site.state];
  return (
    <p className="glass flex items-start gap-3 rounded-[var(--radius-card)] p-4">
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <span className="min-w-0">
        {site.state === "current" && "Strona ma najnowszą wersję z GitHuba."}
        {site.state === "waiting" && `Strona zaraz się zaktualizuje, zmiana jest z ${when(site.since)}.`}
        {site.state === "stuck" && <>Strona nie wzięła zmian z {when(site.since)}. Powód jest na NAS-ie w pliku <code className="break-all">.nas-update.log</code>.</>}
        {site.state === "manual" && <>Strona nie aktualizuje się sama. Uruchom raz na NAS-ie, w folderze repo: <code className="break-all">{SETUP}</code></>}
      </span>
    </p>
  );
}
