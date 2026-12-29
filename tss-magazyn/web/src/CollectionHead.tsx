import { AlertTriangle, CircleCheck, Copy, Download, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Collection, CollectionReport } from "../../shared/api.ts";
import { formatSize, LICENSES } from "../../shared/catalog.ts";
import { api, isAbort } from "./api.ts";
import { useApp } from "./context.ts";
import { plural } from "./format.ts";
import { useRoute } from "./route.ts";
import { Dialog, IconButton } from "./ui.tsx";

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
    if (!(await ask({ title: `Usunąć kolekcję „${name}”?`, text: "Zasoby zostaną w magazynie.", action: "Usuń" }))) return;
    if (await act(() => api(`/api/collections/${id}`, { method: "DELETE" }), "Kolekcja usunięta")) change({ collection: "" });
  };
  const problems = report ? new Set([...report.blocked, ...report.missing].map((p) => p.id)).size : 0;

  return (
    <section className="collection-head">
      <div className="collection-title">
        <h1>{name}</h1>
        <IconButton label="Zmień nazwę i opis" icon={Pencil} onClick={() => editCollection(id)} />
        {collection.canDelete && <IconButton label="Usuń kolekcję" icon={Trash2} onClick={() => void remove()} />}
      </div>
      {description && <p className="description">{description}</p>}
      {count > 0 && (
        <div className="row">
          {report && (
            <button type="button" className={problems ? "verdict bad" : "verdict ok"} onClick={() => setReading(true)}>
              {problems ? <AlertTriangle size={16} aria-hidden /> : <CircleCheck size={16} aria-hidden />}
              {problems ? `Do wyjaśnienia przed wydaniem: ${problems}` : "Licencje w porządku"}
            </button>
          )}
          <button type="button" className="button" onClick={() => setReading(true)} disabled={!report}>Autorzy i licencje</button>
          <a className="button" href={`/api/collections/${id}/zip`} download><Download size={16} aria-hidden />ZIP, {formatSize(size)}</a>
        </div>
      )}
      {reading && report && (
        <Dialog title="Autorzy i licencje" onClose={() => setReading(false)}>
          <div className="report">
            {report.blocked.length > 0 && (
              <section><h3>Nie do wydania</h3>
                <ul>{report.blocked.map((b) => <li key={b.id}><button type="button" className="link" onClick={() => { setReading(false); change({ id: b.id }); }}>{b.title}</button> <small>{LICENSES[b.license].label}</small></li>)}</ul>
              </section>
            )}
            {report.missing.length > 0 && (
              <section><h3>Do uzupełnienia</h3>
                <ul>{report.missing.map((m) => <li key={m.id}><button type="button" className="link" onClick={() => { setReading(false); change({ id: m.id }); }}>{m.title}</button> <small>{m.what}</small></li>)}</ul>
              </section>
            )}
            {report.ai > 0 && <section><h3>AI</h3><p>{plural(report.ai, "zasób zrobiony", "zasoby zrobione", "zasobów zrobionych")} z pomocą AI. Steam pyta o to przy wydaniu gry.</p></section>}
            <section>
              <div className="collection-title"><h3>Do napisów</h3>
                {report.credits && <button type="button" className="button" onClick={() => navigator.clipboard.writeText(report.credits).then(() => toast("Skopiowane"), () => toast("Nie udało się skopiować", true))}><Copy size={16} aria-hidden />Kopiuj</button>}
              </div>
              {report.credits ? <pre>{report.credits}</pre> : <p className="muted">Nikogo nie trzeba podpisywać.</p>}
            </section>
          </div>
        </Dialog>
      )}
    </section>
  );
}
