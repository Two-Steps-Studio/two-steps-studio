// The row above the list. Which filters show depends on what is listed:
// tempo means nothing for pictures, colour nothing for sounds.
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { COLOR_IDS, COLORS, KIND_IDS, KINDS, USAGE_LABEL, type Usage } from "../../shared/catalog.ts";
import { useApp } from "./context.ts";
import { say, t } from "./lang.ts";
import { useRoute, type Route } from "./route.ts";

const TEMPO = [["-90", t("Do 90 BPM", "Under 90 BPM")], ["90-110", "90-110 BPM"], ["110-130", "110-130 BPM"], ["130-150", "130-150 BPM"], ["150-", t("Od 150 BPM", "150 BPM and up")]];
const LENGTH = {
  sound: [["-1", t("Do 1 s", "Under 1 s")], ["1-5", "1-5 s"], ["5-30", "5-30 s"], ["30-", t("Ponad 30 s", "Over 30 s")]],
  music: [["-60", t("Do 1 min", "Under 1 min")], ["60-180", "1-3 min"], ["180-", t("Ponad 3 min", "Over 3 min")]],
};

/** Another kind has other filters, so the old ones go. */
export const forKind = (kind: string): Route => ({ kind, bpm: "", length: "", color: "" });

export function Filters({ children }: { children: ReactNode }) {
  const { session } = useApp();
  const { route, change } = useRoute();
  const select = (key: keyof Route, label: string, any: string, options: string[][], pick = (value: string): Route => ({ [key]: value })) => (
    <select value={route[key] ?? ""} aria-label={label} data-on={!!route[key]} onChange={(e) => change(pick(e.target.value))}>
      <option value="">{any}</option>
      {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select>
  );
  const chip = (key: "author" | "tag") => route[key] && (
    <button type="button" className="chip on" onClick={() => change({ [key]: "" })}>{route[key]}<X size={12} aria-label={t("Usuń filtr", "Remove filter")} /></button>
  );
  const { kind } = route;
  return (
    <>
      <div className="filters">
        {(route.collection || route.view) && select("kind", t("Rodzaj", "Kind"), t("Każdy rodzaj", "Any kind"), KIND_IDS.map((k) => [k, say(KINDS[k].label)]), forKind)}
        {kind === "music" && select("bpm", t("Tempo", "Tempo"), t("Każde tempo", "Any tempo"), TEMPO)}
        {(kind === "music" || kind === "sound") && select("length", t("Długość", "Length"), t("Każda długość", "Any length"), LENGTH[kind])}
        {select("usage", t("Licencja", "Licence"), t("Każda licencja", "Any licence"), (Object.keys(USAGE_LABEL) as Usage[]).map((u) => [u, say(USAGE_LABEL[u])]))}
        {session.teams.length > 0 && select("team", t("Dział", "Team"), t("Każdy dział", "Any team"), session.teams.map((team) => [team.slug, team.name]))}
        <select value={route.sort ?? ""} aria-label={t("Kolejność", "Order")} onChange={(e) => change({ sort: e.target.value })}>
          <option value="">{t("Najnowsze", "Newest")}</option><option value="changed">{t("Ostatnio zmienione", "Recently changed")}</option><option value="old">{t("Najstarsze", "Oldest")}</option>
          <option value="name">{t("Nazwa", "Name")}</option><option value="size">{t("Największe", "Largest")}</option>
        </select>
        {chip("author")}{chip("tag")}
        <span className="push" />
        {children}
      </div>
      {kind === "image" && (
        <div className="colors" role="group" aria-label={t("Kolor", "Colour")}>
          {COLOR_IDS.map((c) => (
            <button key={c} type="button" data-tip={say(COLORS[c].label)} aria-label={say(COLORS[c].label)} aria-pressed={route.color === c} onClick={() => change({ color: route.color === c ? "" : c })}>
              <svg viewBox="0 0 20 20" aria-hidden><circle cx="10" cy="10" r="9.5" fill={COLORS[c].hex} /></svg>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
