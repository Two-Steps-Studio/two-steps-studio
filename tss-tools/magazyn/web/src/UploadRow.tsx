import { AlertTriangle, Check, RotateCw, Trash2 } from "lucide-react";
import { memo } from "react";
import type { UploadDone } from "../../shared/api.ts";
import { KIND_IDS, KINDS, type Kind } from "../../shared/catalog.ts";
import type { Analysis } from "./analyze.ts";
import { headline, size } from "./format.ts";
import { say, t } from "./lang.ts";
import { IconButton, KIND_ICON } from "./ui.tsx";

export interface Item {
  key: string;
  file: File;
  folders: string[];
  title: string;
  kind: Kind;
  kindChosen: boolean;
  sent: number;
  state: "waiting" | "sending" | "ready" | "failed" | "saved";
  error?: string;
  analysis?: Analysis;
  picture?: string;
  done?: UploadDone & { id: string };
}

/** Memoised: a pack has hundreds of these, and every sent piece changes only one. */
export const UploadRow = memo(function UploadRow({ item, locked, canRetry, onPatch, onRetry, onRemove }: {
  item: Item; locked: boolean; canRetry: boolean;
  onPatch(key: string, part: Partial<Item>): void; onRetry(key: string): void; onRemove(item: Item): void;
}) {
  const Icon = KIND_ICON[item.kind];
  const saved = item.state === "saved";
  return (
    <li data-kind={item.kind} data-state={item.state}>
      <div className="upload-picture">{item.picture ? <img src={item.picture} alt="" /> : <Icon size={20} aria-hidden />}</div>
      <div className="upload-main">
        <input className="quiet" value={item.title} maxLength={160} aria-label={t("Nazwa", "Name")} disabled={saved} onChange={(e) => onPatch(item.key, { title: e.target.value })} />
        <small>{[item.file.name, size(item.file.size), item.analysis && headline(item.analysis.info)].filter(Boolean).join(" · ")}</small>
        {item.done?.duplicate && item.state === "ready" && (
          <small className="warn"><AlertTriangle size={13} aria-hidden />{t("Ten plik już jest", "This file is already here")}: {item.done.duplicate.title}{item.done.duplicate.deleted && t(" (w koszu)", " (in the bin)")}</small>
        )}
        {item.error && <small className="bad">{item.error}</small>}
        {item.state === "sending" && <progress max={100} value={Math.round((item.sent / item.file.size) * 100)} aria-label={t(`Wysyłanie ${item.file.name}`, `Sending ${item.file.name}`)} />}
      </div>
      <select className="quiet" value={item.kind} aria-label={t("Rodzaj", "Kind")} disabled={saved} onChange={(e) => onPatch(item.key, { kind: e.target.value as Kind, kindChosen: true })}>
        {KIND_IDS.map((k) => <option key={k} value={k}>{say(KINDS[k].label)}</option>)}
      </select>
      {saved && <span className="saved"><Check size={18} aria-label={t("Zapisane", "Saved")} /></span>}
      {item.state === "failed" && canRetry && <IconButton label={t("Spróbuj jeszcze raz", "Try again")} icon={RotateCw} onClick={() => onRetry(item.key)} />}
      {!saved && <IconButton label={t("Usuń z listy", "Remove from the list")} icon={Trash2} disabled={locked} onClick={() => onRemove(item)} />}
    </li>
  );
});
