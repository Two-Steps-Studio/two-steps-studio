import { FolderDown, FolderOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isAbort, message } from "./api.ts";
import { files } from "./format.ts";
import { t } from "./lang.ts";
import { canSync, pickFolder, rememberedFolder, syncFolder, type Source, type SyncResult } from "./sync.ts";

/** Copies a collection or everything to this computer; the next time only what is new. */
export function FolderCopy({ source, hint }: { source: Source; hint: string }) {
  const [folder, setFolder] = useState<Awaited<ReturnType<typeof rememberedFolder>>>();
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [problem, setProblem] = useState("");
  const running = useRef<AbortController>(null);
  useEffect(() => { void rememberedFolder(source.id).then(setFolder); }, [source.id]);
  useEffect(() => () => running.current?.abort(), []);

  if (!canSync) return <p>{t("To działa w Chrome, Edge i w aplikacji na Windowsa.", "This works in Chrome, Edge and the Windows app.")}</p>;

  const choose = async () => {
    try { setFolder(await pickFolder(source.id)); setResult(null); setProblem(""); } catch (error) { if (!isAbort(error)) setProblem(message(error)); }
  };
  const copy = async () => {
    const abort = running.current = new AbortController();
    setProgress(0); setResult(null); setProblem("");
    try { setResult(await syncFolder(folder!, source, abort.signal, setProgress)); } catch (error) { if (!isAbort(error)) setProblem(message(error)); }
    setProgress(null);
  };
  const busy = progress !== null;
  const list = (title: string, paths: string[]) => paths.length > 0 && (
    <details className="fold"><summary>{title}: {files(paths.length)}</summary><ul className="paths">{paths.map((p) => <li key={p}>{p}</li>)}</ul></details>
  );
  return (
    <div className="form">
      {folder ? <p className="folder"><FolderOpen size={18} aria-hidden /><b>{folder.name}</b><button type="button" className="link" disabled={busy} onClick={() => void choose()}>{t("Zmień", "Change")}</button></p> : <p className="muted">{hint}</p>}
      {busy && <progress max={1} value={progress} aria-label={t("Pobieranie", "Downloading")} />}
      {problem && <p className="bad">{problem}</p>}
      {result && (
        <>
          <p role="status">{result.written ? `${t("Pobrane", "Downloaded")}: ${files(result.written)}` : t("Wszystko jest aktualne.", "Everything is up to date.")}</p>
          {list(t("Zmienione u Ciebie, więc nieruszone", "Changed by you, so left alone"), result.edited)}
          {list(t("Wyjęte z magazynu lub kolekcji, zostały w folderze", "Taken out of the library or collection, still in the folder"), result.left)}
        </>
      )}
      <div className="row end">
        {busy ? <button type="button" className="button" onClick={() => running.current?.abort()}>{t("Przerwij", "Stop")}</button>
          : folder ? <button type="button" className="button primary" onClick={() => void copy()}><FolderDown size={16} aria-hidden />{t("Pobierz nowe i zmienione", "Download new and changed")}</button>
            : <button type="button" className="button primary" onClick={() => void choose()}><FolderOpen size={16} aria-hidden />{t("Wybierz folder", "Choose a folder")}</button>}
      </div>
    </div>
  );
}
