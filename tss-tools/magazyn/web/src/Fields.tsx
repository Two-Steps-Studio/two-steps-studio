// The questions about an asset: the same in the upload window, in the
// details and when many are changed at once.
import { useEffect, useId, useState } from "react";
import { LICENSE_IDS, LICENSES, type License } from "../../shared/catalog.ts";
import { api } from "./api.ts";
import { useApp } from "./context.ts";
import { Field, TagInput } from "./ui.tsx";
import { say, t } from "./lang.ts";

export interface Origin {
  license: License | "";
  author: string;
  sourceUrl: string;
  licenseNote: string;
  team: string;
  ai: boolean;
}
export const NO_ORIGIN: Origin = { license: "", author: "", sourceUrl: "", licenseNote: "", team: "", ai: false };

type Suggestions = { tags: string[]; authors: string[] };
export function useSuggestions(): Suggestions {
  const { version } = useApp();
  const [value, setValue] = useState<Suggestions>({ tags: [], authors: [] });
  // Only hints: without them the form works the same.
  useEffect(() => { api<Suggestions>("/api/suggestions").then(setValue, () => {}); }, [version]);
  return value;
}

export function OriginFields({ value, onChange, authors }: { value: Origin; onChange(value: Origin): void; authors: string[] }) {
  const { session } = useApp();
  const list = useId();
  const set = <K extends keyof Origin>(key: K, next: Origin[K]) => onChange({ ...value, [key]: next });
  const license = value.license ? LICENSES[value.license] : null;
  const ours = value.license === "own" || value.license === "";
  return (
    <>
      <Field label={t("Licencja", "Licence")} hint={license && say(license.note)}>
        <select required value={value.license} onChange={(e) => set("license", e.target.value as License)}>
          <option value="" disabled>{t("Wybierz", "Choose")}</option>
          {LICENSE_IDS.map((id) => <option key={id} value={id}>{say(LICENSES[id].label)}</option>)}
        </select>
      </Field>
      <Field label={t("Autor", "Author")}>
        <input value={value.author} maxLength={200} list={list} onChange={(e) => set("author", e.target.value)} />
        <datalist id={list}>{authors.map((a) => <option key={a} value={a} />)}</datalist>
      </Field>
      {!ours && (
        <>
          <Field label={t("Link do źródła", "Source link")}>
            <input type="url" value={value.sourceUrl} maxLength={1000} placeholder="https://" onChange={(e) => set("sourceUrl", e.target.value)} />
          </Field>
          <Field label={t("Dowód licencji", "Proof of licence")}>
            <textarea rows={2} value={value.licenseNote} maxLength={4000} placeholder={t("Numer zamówienia albo treść zgody", "Order number or the text of the permission")} onChange={(e) => set("licenseNote", e.target.value)} />
          </Field>
        </>
      )}
      <Field label={t("Dział", "Team")}>
        <select value={value.team} onChange={(e) => set("team", e.target.value)}>
          <option value="">{t("Całe studio", "Whole studio")}</option>
          {session.teams.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
        </select>
      </Field>
      <label className="check" title={t("Steam i inne sklepy o to pytają", "Steam and other stores ask about this")}>
        <input type="checkbox" checked={value.ai} onChange={(e) => set("ai", e.target.checked)} />
        <span>{t("Zrobione z pomocą AI", "Made with AI")}</span>
      </label>
    </>
  );
}

export function TagsField({ value, onChange, tags, label = t("Tagi", "Tags") }: { label?: string; value: string[]; onChange(v: string[]): void; tags: string[] }) {
  return <div className="field"><span>{label}</span><TagInput value={value} onChange={onChange} suggestions={tags} /></div>;
}
