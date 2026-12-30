import { FolderUp, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { guessKind } from "../../shared/catalog.ts";
import { analyze, readDrop, readPicked, toBase64, type Dropped } from "./analyze.ts";
import { api, isAbort, message, pool, uploadFile } from "./api.ts";
import { useApp } from "./context.ts";
import { NO_ORIGIN, OriginFields, TagsField, useSuggestions, type Origin } from "./Fields.tsx";
import { assets, size } from "./format.ts";
import { Dialog, Field } from "./ui.tsx";
import { t } from "./lang.ts";
import { openPacks, type PackLicense } from "./unpack.ts";
import { UploadRow, type Item } from "./UploadRow.tsx";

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
  const gone = useRef(false);
  const [opening, setOpening] = useState(0);
  const [unpacks, setUnpacks] = useState(() => localStorage.getItem("unpack") !== "no");
  const autoLicense = useRef<Origin["license"]>("");
  const unpack = useRef(unpacks);
  unpack.current = unpacks;
  const [notes, setNotes] = useState<PackLicense[]>([]);

  const patch = useCallback((key: string, part: Partial<Item>) =>
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...part } : i))), []);

  const addFiles = useCallback(async (dropped: Dropped[]) => {
    setOpening((n) => n + 1);
    const { files, found } = await openPacks(dropped, unpack.current, session.maxFile, (name) =>
      toast(t(`Nie udało się rozpakować ${name}, trafi jako ZIP.`, `Could not unpack ${name}, it will go in as a ZIP.`), true)).finally(() => setOpening((n) => n - 1));
    if (gone.current) return;
    if (found.length) setNotes((all) => [...all, ...found]);
    const fresh = files.map(({ file, folders }): Item => ({
      key: crypto.randomUUID(), file, folders, title: niceTitle(file.name), kind: guessKind(file.name), kindChosen: false, sent: 0,
      ...(file.size > session.maxFile ? { state: "failed", error: t(`Plik ma ponad ${size(session.maxFile)}`, `The file is over ${size(session.maxFile)}`) } : { state: "waiting" }),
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
  }, [session.maxFile, toast]);

  // The first files come from the drop that opened this window.
  const opened = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; };
  }, []);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void addFiles(initial);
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

  // What the packs say about themselves fills the form, until someone chooses otherwise.
  const licenses = new Set(notes.map((n) => n.license).filter((l) => l !== null));
  useEffect(() => {
    if (!notes.length) return;
    const text = [...new Set(notes.map((n) => n.text))].join("\n\n").slice(0, 4000);
    setOrigin((o) => (o.license && o.license !== autoLicense.current ? o
      : { ...o, license: autoLicense.current = licenses.size === 1 ? [...licenses][0] : "", licenseNote: text }));
  }, [notes]);

  const retry = useCallback((key: string) => { started.current.delete(key); patch(key, { state: "waiting", error: undefined }); }, [patch]);
  const remove = useCallback((item: Item) => {
    aborts.current.get(item.key)?.abort();
    if (item.done) void api(`/api/uploads/${item.done.id}`, { method: "DELETE" }).catch(() => {});
    if (item.picture) URL.revokeObjectURL(item.picture);
    setItems((all) => all.filter((i) => i.key !== item.key));
  }, []);

  const left = items.filter((i) => i.state !== "saved");
  const close = async () => {
    if (saving) return;
    if (left.length && !(await ask({ title: t("Porzucić wrzucanie?", "Discard this upload?"), text: t(`${assets(left.length)} nie trafi do magazynu.`, `${assets(left.length)} will not be saved.`), action: t("Porzuć", "Discard") }))) return;
    left.forEach(remove);
    onClose();
  };

  const busy = opening > 0 || left.some((i) => i.state === "waiting" || i.state === "sending" || (i.state === "ready" && !i.analysis));
  const ready = left.filter((i) => i.state === "ready" && i.analysis);
  const canSave = ready.length > 0 && !busy && !saving && origin.license !== "";

  const save = async () => {
    setSaving(true);
    let failed = 0;
    await pool(ready, 4, async (item) => {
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
    });
    setSaving(false);
    changed();
    if (failed) return toast(t(`Nie udało się zapisać: ${assets(failed)}`, `Could not save ${assets(failed)}`), true);
    toast(t(`W magazynie: ${assets(ready.length)}`, `Saved: ${assets(ready.length)}`));
    if (left.length === ready.length) onClose();
  };

  const drop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(false);
    void addFiles(await readDrop(e.dataTransfer));
  };
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) void addFiles(readPicked(e.target.files));
    e.target.value = "";
  };
  const hasFolders = items.some((i) => i.folders.length > 0);

  return (
    <Dialog title={t("Wrzuć do magazynu", "Upload")} wide onClose={() => void close()}>
      <div className="upload" onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOver(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={(e) => void drop(e)}>
        <div className="upload-files">
          <div className={over ? "dropzone over" : "dropzone"}>
            <p>{t("Upuść tu pliki albo całe foldery", "Drop files or whole folders here")}</p>
            <div className="row">
              <button type="button" className="button" onClick={() => picker.current!.click()}><Plus size={16} aria-hidden />{t("Pliki", "Files")}</button>
              <button type="button" className="button" onClick={() => folderPicker.current!.click()}><FolderUp size={16} aria-hidden />{t("Folder", "Folder")}</button>
            </div>
            <label className="check"><input type="checkbox" checked={unpacks} onChange={(e) => { setUnpacks(e.target.checked); localStorage.setItem("unpack", e.target.checked ? "yes" : "no"); }} /><span>{t("Rozpakowuj paczki ZIP", "Unpack ZIP packs")}</span></label>
            <input ref={picker} type="file" multiple hidden onChange={pick} />
            <input ref={folderPicker} type="file" multiple hidden onChange={pick} {...{ webkitdirectory: "" }} />
          </div>
          <ul className="upload-list">
            {items.map((item) => (
              <UploadRow key={item.key} item={item} locked={saving} canRetry={item.file.size <= session.maxFile} onPatch={patch} onRetry={retry} onRemove={remove} />
            ))}
          </ul>
        </div>
        <form className="upload-form" onSubmit={(e) => { e.preventDefault(); if (canSave) void save(); }}>
          <p className="muted">{t("Wspólne dla wszystkich plików z listy", "Shared by every file on the list")}</p>
          {notes.length > 0 && (licenses.size > 1
            ? <p className="warn">{t("W paczkach są różne licencje. Wrzuć je osobno.", "These packs have different licences. Upload them separately.")}</p>
            : <p className="muted">{t("Licencja z pliku", "Licence from the file")} {notes[0].from}. {licenses.size ? t("Sprawdź, czy się zgadza.", "Check that it is right.") : t("Wybierz ją sam, tekst jest w dowodzie.", "Choose it yourself, the text is in the proof field.")}</p>)}
          <OriginFields value={origin} onChange={setOrigin} authors={suggestions.authors} />
          <TagsField value={tags} onChange={setTags} tags={suggestions.tags} />
          {hasFolders && (
            <label className="check"><input type="checkbox" checked={folderTags} onChange={(e) => setFolderTags(e.target.checked)} /><span>{t("Nazwy folderów jako tagi", "Folder names as tags")}</span></label>
          )}
          <Field label={t("Kolekcja", "Collection")}>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">{t("Bez kolekcji", "No collection")}</option>
              {session.collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <button type="submit" className="button primary" disabled={!canSave}>
            {saving ? t("Zapisuję", "Saving") : opening ? t("Rozpakowuję", "Unpacking") : busy ? t("Wysyłam pliki", "Sending files") : ready.length ? t(`Zapisz ${assets(ready.length)}`, `Save ${assets(ready.length)}`) : t("Zapisz", "Save")}
          </button>
        </form>
      </div>
    </Dialog>
  );
}
