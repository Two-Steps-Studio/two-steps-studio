import { AlertTriangle, Check, FolderUp, Plus, RotateCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { UploadDone } from "../../shared/api.ts";
import { formatSize, guessKind, KIND_IDS, KINDS, type Kind } from "../../shared/catalog.ts";
import { analyze, readDrop, readPicked, toBase64, type Analysis, type Dropped } from "./analyze.ts";
import { api, isAbort, message, uploadFile } from "./api.ts";
import { useApp } from "./context.ts";
import { NO_ORIGIN, OriginFields, TagsField, useSuggestions, type Origin } from "./Fields.tsx";
import { assets, headline } from "./format.ts";
import { Dialog, Field, IconButton, KIND_ICON } from "./ui.tsx";

interface Item {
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

/** "Footstep_Grass-01.wav" -> "Footstep Grass 01" */
const niceTitle = (name: string) => name.replace(/\.[^.]+$/, "").replace(/[_\s]+|(?<=\w)-(?=\w)/g, " ").trim().slice(0, 160) || name;
/** Sending two at a time fills a home connection; reading one at a time saves memory. */
const SENDERS = 2;

export function Upload({ initial, collection, onClose }: { initial: Dropped[]; collection?: string; onClose(): void }) {
  const { session, toast, ask, changed } = useApp();
  const suggestions = useSuggestions();
  const [items, setItems] = useState<Item[]>([]);
  const [origin, setOrigin] = useState<Origin>(NO_ORIGIN);
  const [tags, setTags] = useState<string[]>([]);
  const [folderTags, setFolderTags] = useState(true);
  const [target, setTarget] = useState(collection ?? "");
  const [saving, setSaving] = useState(false);
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const folderPicker = useRef<HTMLInputElement>(null);
  const aborts = useRef(new Map<string, AbortController>());
  const analysing = useRef(Promise.resolve());
  const started = useRef(new Set<string>());

  const patch = useCallback((key: string, part: Partial<Item>) =>
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...part } : i))), []);

  const addFiles = useCallback((files: Dropped[]) => {
    const fresh = files.map(({ file, folders }): Item => ({
      key: crypto.randomUUID(), file, folders, title: niceTitle(file.name), kind: guessKind(file.name), kindChosen: false, sent: 0,
      ...(file.size > session.maxFile ? { state: "failed", error: `Plik ma ponad ${formatSize(session.maxFile)}` } : { state: "waiting" }),
    }));
    setItems((all) => [...all, ...fresh]);
    for (const item of fresh) {
      if (item.state === "failed") continue;
      analysing.current = analysing.current.then(async () => {
        const analysis = await analyze(item.file);
        const picture = analysis.thumb ? URL.createObjectURL(analysis.thumb) : undefined;
        setItems((all) => all.map((i) => (i.key === item.key
          ? { ...i, analysis, picture, kind: i.kindChosen ? i.kind : guessKind(i.file.name, analysis.info.seconds) } : i)));
      });
    }
  }, [session.maxFile]);

  // The first files come from the drop that opened this window.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    addFiles(initial);
  }, [addFiles, initial]);

  useEffect(() => {
    const free = SENDERS - items.filter((i) => i.state === "sending").length;
    for (const item of items.filter((i) => i.state === "waiting" && !started.current.has(i.key)).slice(0, Math.max(0, free))) {
      started.current.add(item.key);
      const abort = new AbortController();
      aborts.current.set(item.key, abort);
      patch(item.key, { state: "sending", sent: 0, error: undefined });
      uploadFile(item.file, abort.signal, (sent) => patch(item.key, { sent }))
        .then((done) => patch(item.key, { state: "ready", done, sent: item.file.size }))
        .catch((error: unknown) => { if (!isAbort(error)) patch(item.key, { state: "failed", error: message(error) }); });
    }
  }, [items, patch]);

  const remove = (item: Item) => {
    aborts.current.get(item.key)?.abort();
    if (item.done) void api(`/api/uploads/${item.done.id}`, { method: "DELETE" }).catch(() => {});
    if (item.picture) URL.revokeObjectURL(item.picture);
    setItems((all) => all.filter((i) => i.key !== item.key));
  };

  const left = items.filter((i) => i.state !== "saved");
  const close = async () => {
    if (saving) return;
    if (left.length && !(await ask({ title: "Porzucić wrzucanie?", text: `${assets(left.length)} nie trafi do magazynu.`, action: "Porzuć" }))) return;
    left.forEach(remove);
    onClose();
  };

  const busy = left.some((i) => i.state === "waiting" || i.state === "sending" || (i.state === "ready" && !i.analysis));
  const ready = left.filter((i) => i.state === "ready" && i.analysis);
  const canSave = ready.length > 0 && !busy && !saving && origin.license !== "";

  const save = async () => {
    setSaving(true);
    let failed = 0;
    for (const item of ready) {
      try {
        await api("/api/assets", {
          body: {
            ...origin, upload: item.done!.id, title: item.title.trim() || item.file.name, kind: item.kind,
            tags: folderTags ? [...tags, ...item.folders] : tags, collection: target || undefined,
            info: item.analysis!.info, thumb: await toBase64(item.analysis!.thumb),
          },
        });
        patch(item.key, { state: "saved" });
      } catch (error) {
        failed++;
        // The file is already there, so it stays ready to be saved again.
        patch(item.key, { error: message(error) });
      }
    }
    setSaving(false);
    changed();
    if (failed) return toast(`Nie udało się zapisać: ${assets(failed)}`, true);
    toast(`W magazynie: ${assets(ready.length)}`);
    if (left.length === ready.length) onClose();
  };

  const drop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(false);
    addFiles(await readDrop(e.dataTransfer));
  };
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) addFiles(readPicked(e.target.files));
    e.target.value = "";
  };
  const hasFolders = items.some((i) => i.folders.length > 0);

  return (
    <Dialog title="Wrzuć do magazynu" wide onClose={() => void close()}>
      <div className="upload" onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOver(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={(e) => void drop(e)}>
        <div className="upload-files">
          <div className={over ? "dropzone over" : "dropzone"}>
            <p>Upuść tu pliki albo całe foldery</p>
            <div className="row">
              <button type="button" className="button" onClick={() => picker.current!.click()}><Plus size={16} aria-hidden />Pliki</button>
              <button type="button" className="button" onClick={() => folderPicker.current!.click()}><FolderUp size={16} aria-hidden />Folder</button>
            </div>
            <input ref={picker} type="file" multiple hidden onChange={pick} />
            <input ref={folderPicker} type="file" multiple hidden onChange={pick} {...{ webkitdirectory: "" }} />
          </div>
          <ul className="upload-list">
            {items.map((item) => {
              const Icon = KIND_ICON[item.kind];
              const percent = Math.round((item.sent / item.file.size) * 100);
              return (
                <li key={item.key} data-kind={item.kind} data-state={item.state}>
                  <div className="upload-picture">{item.picture ? <img src={item.picture} alt="" /> : <Icon size={20} aria-hidden />}</div>
                  <div className="upload-main">
                    <input className="quiet" value={item.title} maxLength={160} aria-label="Nazwa" disabled={item.state === "saved"} onChange={(e) => patch(item.key, { title: e.target.value })} />
                    <small>
                      {[item.file.name, formatSize(item.file.size), item.analysis && headline(item.analysis.info)].filter(Boolean).join(" · ")}
                    </small>
                    {item.done?.duplicate && item.state === "ready" && (
                      <small className="warn"><AlertTriangle size={13} aria-hidden />Ten plik już jest: {item.done.duplicate.title}{item.done.duplicate.deleted && " (w koszu)"}</small>
                    )}
                    {item.error && <small className="bad">{item.error}</small>}
                    {item.state === "sending" && <progress max={100} value={percent} aria-label={`Wysyłanie ${item.file.name}`} />}
                  </div>
                  <select className="quiet" value={item.kind} aria-label="Rodzaj" disabled={item.state === "saved"} onChange={(e) => patch(item.key, { kind: e.target.value as Kind, kindChosen: true })}>
                    {KIND_IDS.map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}
                  </select>
                  {item.state === "saved" ? <span className="saved"><Check size={18} aria-label="Zapisane" /></span>
                    : item.state === "failed" && item.file.size <= session.maxFile
                      ? <IconButton label="Spróbuj jeszcze raz" icon={RotateCw} onClick={() => { started.current.delete(item.key); patch(item.key, { state: "waiting", error: undefined }); }} /> : null}
                  {item.state !== "saved" && <IconButton label="Usuń z listy" icon={Trash2} disabled={saving} onClick={() => remove(item)} />}
                </li>
              );
            })}
          </ul>
        </div>
        <form className="upload-form" onSubmit={(e) => { e.preventDefault(); if (canSave) void save(); }}>
          <p className="muted">Wspólne dla wszystkich plików z listy</p>
          <OriginFields value={origin} onChange={setOrigin} authors={suggestions.authors} />
          <TagsField value={tags} onChange={setTags} tags={suggestions.tags} />
          {hasFolders && (
            <label className="check"><input type="checkbox" checked={folderTags} onChange={(e) => setFolderTags(e.target.checked)} /><span>Nazwy folderów jako tagi</span></label>
          )}
          <Field label="Kolekcja">
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Bez kolekcji</option>
              {session.collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <button type="submit" className="button primary" disabled={!canSave}>
            {saving ? "Zapisuję" : busy ? "Wysyłam pliki" : ready.length ? `Zapisz ${assets(ready.length)}` : "Zapisz"}
          </button>
        </form>
      </div>
    </Dialog>
  );
}
