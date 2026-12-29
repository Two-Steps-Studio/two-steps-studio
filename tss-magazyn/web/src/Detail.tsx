import { Copy, Download, FilePlus2, Heart, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AssetDetail, FileInfo } from "../../shared/api.ts";
import { formatSize, KIND_IDS, KINDS, LICENSES, type Kind } from "../../shared/catalog.ts";
import { ApiError, api, downloadUrl, isAbort, message, uploadFile } from "./api.ts";
import { analyze, toBase64 } from "./analyze.ts";
import { useApp } from "./context.ts";
import { prepareFiles } from "./desktop.ts";
import { OriginFields, TagsField, useSuggestions, type Origin } from "./Fields.tsx";
import { date, dateTime, length, number } from "./format.ts";
import { Preview } from "./Preview.tsx";
import { useRoute } from "./route.ts";
import { Field, IconButton, UsageMark } from "./ui.tsx";

const ACTIONS: Record<string, string> = {
  added: "Dodanie", edited: "Zmiana opisu", version: "Nowa wersja", switched: "Zmiana używanej wersji", deleted: "Do kosza", restored: "Z kosza",
};

function facts(info: FileInfo): [string, string][] {
  const rows: [string, string | undefined | 0 | false][] = [
    ["Długość", info.seconds && length(info.seconds)],
    ["Próbkowanie", info.sampleRate && `${number(info.sampleRate / 1000)} kHz`],
    ["Kanały", info.channels && (info.channels === 1 ? "Mono" : info.channels === 2 ? "Stereo" : String(info.channels))],
    ["Wymiary", !!info.width && !!info.height && `${info.width} × ${info.height} px`],
    ["Trójkąty", info.triangles && number(info.triangles)],
    ["Materiały", info.materials && number(info.materials)],
    ["Animacje", info.animations && number(info.animations)],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}

export function Detail({ id, onClose }: { id: string; onClose(): void }) {
  const { version, act, ask, toast } = useApp();
  const { change } = useRoute();
  const [asset, setAsset] = useState<AssetDetail | null>(null);
  const [problem, setProblem] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    api<AssetDetail>(`/api/assets/${id}`, { signal: abort.signal })
      .then((a) => { setAsset(a); setProblem(""); prepareFiles([a]); })
      .catch((error: unknown) => {
        if (!isAbort(error)) setProblem(error instanceof ApiError && error.status === 404 ? "Tego zasobu już nie ma." : message(error));
      });
    return () => abort.abort();
  }, [id, version]);
  useEffect(() => setEditing(false), [id]);

  const shown = asset?.id === id ? asset : null;
  if (!shown) {
    return (
      <aside className="detail" aria-label="Szczegóły" aria-busy={!problem}>
        <header className="detail-head"><IconButton label="Zamknij" icon={X} onClick={onClose} /></header>
        {problem && <p className="muted pad">{problem}</p>}
      </aside>
    );
  }
  const { file } = shown;
  const license = LICENSES[shown.license];
  const edit = (body: object, done?: string) => act(() => api("/api/edit", { body: { ids: [id], ...body } }), done);
  const filter = (part: { tag?: string; author?: string; collection?: string }) => change({ q: "", kind: "", usage: "", team: "", tag: "", author: "", collection: "", view: "", ...part });

  return (
    <aside className="detail" aria-label="Szczegóły" data-kind={shown.kind}>
      <header className="detail-head">
        <a className="button primary" href={downloadUrl(file)} download={file.name}><Download size={16} aria-hidden />Pobierz</a>
        <IconButton label={shown.favorite ? "Usuń z ulubionych" : "Do ulubionych"} icon={Heart} active={shown.favorite} className="heart"
          onClick={() => void act(() => api(`/api/assets/${id}/favorite`, { method: shown.favorite ? "DELETE" : "PUT" }))} />
        <IconButton label="Kopiuj link" icon={Copy} onClick={() => navigator.clipboard.writeText(`${location.origin}/?id=${id}`).then(() => toast("Link skopiowany"), () => toast("Nie udało się skopiować", true))} />
        {!shown.deletedAt && <IconButton label="Edytuj" icon={Pencil} active={editing} onClick={() => setEditing(!editing)} />}
        {shown.deletedAt
          ? <IconButton label="Przywróć z kosza" icon={RotateCcw} onClick={() => void edit({ deleted: false }, "Przywrócone")} />
          : shown.canDelete && (
            <IconButton label="Do kosza" icon={Trash2} onClick={async () => {
              if (await ask({ title: `Usunąć „${shown.title}”?`, text: "Przez 30 dni można go przywrócić z kosza.", action: "Usuń" }) && await edit({ deleted: true }, "W koszu")) onClose();
            }} />
          )}
        <span className="push" />
        <IconButton label="Zamknij" icon={X} onClick={onClose} />
      </header>
      <div className="detail-body">
        <Preview asset={shown} />
        {editing ? <EditForm asset={shown} onSave={async (body) => { if (await edit(body, "Zapisane")) setEditing(false); }} onCancel={() => setEditing(false)} /> : (
          <>
            <h2>{shown.title}</h2>
            <p className="byline">
              {shown.author ? <button type="button" className="link" onClick={() => filter({ author: shown.author })}>{shown.author}</button> : <span className="muted">Autor nieznany</span>}
            </p>
            {shown.description && <p className="description">{shown.description}</p>}
            {shown.tags.length > 0 && <div className="chips">{shown.tags.map((t) => <button type="button" className="chip" key={t} onClick={() => filter({ tag: t })}>{t}</button>)}</div>}

            <section className={`license license-${license.usage}`}>
              <UsageMark license={shown.license} full />
              <p>{license.url ? <a href={license.url} target="_blank" rel="noreferrer">{license.label}</a> : license.label}{license.usage !== "ok" && license.note && `. ${license.note}`}</p>
              {shown.licenseNote && <p className="description">{shown.licenseNote}</p>}
              {shown.sourceUrl && <p><a href={shown.sourceUrl} target="_blank" rel="noreferrer">{shown.sourceUrl.replace(/^https?:\/\/(www\.)?/, "")}</a></p>}
              {shown.ai && <p>Zrobione z pomocą AI</p>}
            </section>

            <dl className="facts">
              {facts(file.info).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              <div><dt>Plik</dt><dd>{file.name}</dd></div>
              <div><dt>Rozmiar</dt><dd>{formatSize(file.size)}</dd></div>
              <div><dt>Dodane</dt><dd>{date(shown.createdAt)}, {shown.createdBy}</dd></div>
            </dl>
          </>
        )}
        <Collections asset={shown} open={(collection) => filter({ collection })} />
        <Versions asset={shown} />
        <details className="fold"><summary>Historia</summary>
          <ul className="history">{shown.history.map((h, i) => <li key={i}><span>{ACTIONS[h.action] ?? h.action}</span><small>{h.by}, {dateTime(h.at)}</small></li>)}</ul>
        </details>
      </div>
    </aside>
  );
}

function EditForm({ asset, onSave, onCancel }: { asset: AssetDetail; onSave(body: object): Promise<void>; onCancel(): void }) {
  const suggestions = useSuggestions();
  const [title, setTitle] = useState(asset.title);
  const [kind, setKind] = useState<Kind>(asset.kind);
  const [description, setDescription] = useState(asset.description);
  const [tags, setTags] = useState(asset.tags);
  const [origin, setOrigin] = useState<Origin>({ license: asset.license, author: asset.author, sourceUrl: asset.sourceUrl, licenseNote: asset.licenseNote, team: asset.team ?? "", ai: asset.ai });
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); void onSave({ title, kind, description, tags, ...origin }); }}>
      <Field label="Nazwa"><input required value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Rodzaj">
        <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{KIND_IDS.map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}</select>
      </Field>
      <TagsField value={tags} onChange={setTags} tags={suggestions.tags} />
      <Field label="Opis"><textarea rows={3} value={description} maxLength={4000} onChange={(e) => setDescription(e.target.value)} /></Field>
      <OriginFields value={origin} onChange={setOrigin} authors={suggestions.authors} />
      <div className="row"><button type="submit" className="button primary">Zapisz</button><button type="button" className="button" onClick={onCancel}>Anuluj</button></div>
    </form>
  );
}

function Collections({ asset, open }: { asset: AssetDetail; open(id: string): void }) {
  const { session, act, editCollection } = useApp();
  const inside = new Set(asset.collections.map((c) => c.id));
  const set = (collection: string, on: boolean) => act(() => api(`/api/collections/${collection}/items`, { body: { ids: [asset.id], inside: on } }));
  if (asset.deletedAt) return null;
  return (
    <section className="block">
      <h3>Kolekcje</h3>
      <div className="chips">
        {asset.collections.map((c) => (
          <span className="chip" key={c.id}><button type="button" className="plain" onClick={() => open(c.id)}>{c.name}</button>
            <button type="button" aria-label={`Wyjmij z kolekcji ${c.name}`} onClick={() => void set(c.id, false)}><X size={12} aria-hidden /></button></span>
        ))}
        <select className="chip-select" value="" aria-label="Dodaj do kolekcji" onChange={(e) => (e.target.value === "new" ? editCollection(null, [asset.id]) : void set(e.target.value, true))}>
          <option value="" disabled>Dodaj</option>
          {session.collections.filter((c) => !inside.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          <option value="new">Nowa kolekcja</option>
        </select>
      </div>
    </section>
  );
}

function Versions({ asset }: { asset: AssetDetail }) {
  const { act } = useApp();
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<number | null>(null);
  const send = async () => {
    if (!file) return;
    setSent(0);
    const worked = await act(async () => {
      const [analysis, done] = await Promise.all([analyze(file), uploadFile(file, new AbortController().signal, setSent)]);
      await api(`/api/assets/${asset.id}/versions`, { body: { upload: done.id, note, info: analysis.info, thumb: await toBase64(analysis.thumb) } });
    }, "Nowa wersja zapisana");
    setSent(null);
    if (worked) { setFile(null); setNote(""); }
  };
  return (
    <section className="block">
      <h3>Wersje</h3>
      <ol className="versions">
        {asset.versions.map((v) => {
          const used = v.id === asset.file.id;
          return (
            <li key={v.id} data-used={used}>
              <b>{v.n}</b>
              <div><span>{v.note || v.name}</span><small>{v.by}, {date(v.at)}, {formatSize(v.size)}</small></div>
              {used ? asset.versions.length > 1 && <small className="muted">Używana</small>
                : !asset.deletedAt && <IconButton label="Używaj tej wersji" icon={RotateCcw} onClick={() => void act(() => api(`/api/assets/${asset.id}/use/${v.id}`, { method: "POST" }), `Używana wersja: ${v.n}`)} />}
              <a className="icon-button" href={downloadUrl(v)} download={v.name} aria-label={`Pobierz wersję ${v.n}`} data-tip="Pobierz"><Download size={18} aria-hidden /></a>
            </li>
          );
        })}
      </ol>
      {!asset.deletedAt && !file && <button type="button" className="button" onClick={() => picker.current!.click()}><FilePlus2 size={16} aria-hidden />Nowa wersja</button>}
      <input ref={picker} type="file" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      {file && (
        <form className="form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <p className="muted">{file.name}, {formatSize(file.size)}</p>
          <Field label="Co się zmieniło"><input value={note} maxLength={300} disabled={sent !== null} onChange={(e) => setNote(e.target.value)} /></Field>
          {sent !== null && <progress max={file.size} value={sent} aria-label="Wysyłanie" />}
          <div className="row"><button type="submit" className="button primary" disabled={sent !== null}>Zapisz wersję</button>
            <button type="button" className="button" disabled={sent !== null} onClick={() => setFile(null)}>Anuluj</button></div>
        </form>
      )}
    </section>
  );
}
