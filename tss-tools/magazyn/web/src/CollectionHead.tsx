import { AlertTriangle, CircleCheck, Copy, Download, FolderDown, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Collection, CollectionReport } from "../../shared/api.ts";
import { LICENSES } from "../../shared/catalog.ts";
import { api, isAbort } from "./api.ts";
import { useApp } from "./context.ts";
import { assets, size as sizeText } from "./format.ts";
import { FolderCopy } from "./FolderCopy.tsx";
import { useRoute } from "./route.ts";
import { Dialog, IconButton } from "./ui.tsx";
import { lang, say, t } from "./lang.ts";

export function CollectionHead({ collection }: { collection: Collection }) {
  const { version, act, ask, toast, editCollection } = useApp();
  const { change } = useRoute();
  const [report, setReport] = useState<CollectionReport | null>(null);
  const [reading, setReading] = useState(false);
  const { id, name, description, count, size } = collection;

  useEffect(() => {
    const abort = new AbortController();
    setReport(null);
    api<CollectionReport>(`/api/collections/${id}/report`, { signal: abort.signal }).then(setReport).catch((e: unknown) => { if (!isAbort(e)) console.error(e); });
    return () => abort.abort();
  }, [id, version]);

  const remove = async () => {
    if (!(await ask({ title: t(`Usunąć kolekcję „${name}”?`, `Delete the collection “${name}”?`), text: t("Zasoby zostaną w magazynie.", "The assets stay in the library."), action: t("Usuń", "Delete") }))) return;
    if (await act(() => api(`/api/collections/${id}`, { method: "DELETE" }), t("Kolekcja usunięta", "Collection deleted"))) change({ collection: "" });
  };
  const [copying, setCopying] = useState(false);
  const problems = report ? new Set([...report.blocked, ...report.missing].map((p) => p.id)).size : 0;

  return (
    <section className="collection-head">
      <div className="collection-title">
        <h1>{name}</h1>
        <IconButton label={t("Zmień nazwę i opis", "Change name and description")} icon={Pencil} onClick={() => editCollection(id)} />
        {collection.canDelete && <IconButton label={t("Usuń kolekcję", "Delete collection")} icon={Trash2} onClick={() => void remove()} />}
      </div>
      {description && <p className="description">{description}</p>}
      {count > 0 && (
        <div className="row">
          {report && (
            <button type="button" className={problems ? "verdict bad" : "verdict ok"} onClick={() => setReading(true)}>
              {problems ? <AlertTriangle size={16} aria-hidden /> : <CircleCheck size={16} aria-hidden />}
              {problems ? t(`Do wyjaśnienia przed wydaniem: ${problems}`, `To sort out before release: ${problems}`) : t("Licencje w porządku", "Licences are fine")}
            </button>
          )}
          <button type="button" className="button" onClick={() => setReading(true)} disabled={!report}>{t("Autorzy i licencje", "Credits and licences")}</button>
          <button type="button" className="button" onClick={() => setCopying(true)}><FolderDown size={16} aria-hidden />{t("Do folderu gry", "To a game folder")}</button>
          <a className="button" href={`/api/collections/${id}/zip?lang=${lang}`} download><Download size={16} aria-hidden />ZIP, {sizeText(size)}</a>
        </div>
      )}
      {copying && (
        <Dialog title={t("Do folderu gry", "To a game folder")} onClose={() => setCopying(false)}>
          <div className="pad"><FolderCopy source={collection} hint={t("Np. Assets/Magazyn w projekcie Unity.", "E.g. Assets/Library in a Unity project.")} /></div>
        </Dialog>
      )}
      {reading && report && (
        <Dialog title={t("Autorzy i licencje", "Credits and licences")} onClose={() => setReading(false)}>
          <div className="report">
            {report.blocked.length > 0 && (
              <section><h3>{t("Nie do wydania", "Not for release")}</h3>
                <ul>{report.blocked.map((b) => <li key={b.id}><button type="button" className="link" onClick={() => { setReading(false); change({ id: b.id }); }}>{b.title}</button> <small>{say(LICENSES[b.license].label)}</small></li>)}</ul>
              </section>
            )}
            {report.missing.length > 0 && (
              <section><h3>{t("Do uzupełnienia", "To fill in")}</h3>
                <ul>{report.missing.map((m) => <li key={m.id}><button type="button" className="link" onClick={() => { setReading(false); change({ id: m.id }); }}>{m.title}</button> <small>{m.what}</small></li>)}</ul>
              </section>
            )}
            {report.ai > 0 && <section><h3>{t("Zrobione z pomocą AI", "Made with AI")}</h3><p>{assets(report.ai)}. {t("Steam pyta o to przy wydaniu gry.", "Steam asks about this when a game is released.")}</p></section>}
            <section>
              <div className="collection-title"><h3>{t("Do napisów", "For the credits")}</h3>
                {report.credits && <button type="button" className="button" onClick={() => navigator.clipboard.writeText(report.credits).then(() => toast("Skopiowane"), () => toast("Nie udało się skopiować", true))}><Copy size={16} aria-hidden />{t("Kopiuj", "Copy")}</button>}
              </div>
              {report.credits ? <pre>{report.credits}</pre> : <p className="muted">{t("Nikogo nie trzeba podpisywać.", "Nobody needs to be credited.")}</p>}
            </section>
          </div>
        </Dialog>
      )}
    </section>
  );
}
