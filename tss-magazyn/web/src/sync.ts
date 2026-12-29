// Copies a collection, or the whole library, into a folder on this computer, with the File System
// Access API (Chrome, Edge and the Windows app).
import type { CollectionFiles } from "../../shared/api.ts";
import { NOTES_FILE } from "../../shared/catalog.ts";
import { t } from "./lang.ts";
import { api, ApiError, downloadUrl, pool } from "./api.ts";
import { planSync, type Manifest } from "./sync-plan.ts";

// Not in TypeScript's own list yet: only Chromium has them.
type Folder = FileSystemDirectoryHandle & { requestPermission(o: { mode: "readwrite" }): Promise<PermissionState> };
type Picker = (o: { id: string; mode: "readwrite" }) => Promise<Folder>;
const picker = (window as { showDirectoryPicker?: Picker }).showDirectoryPicker?.bind(window);
export const canSync = !!picker;

/** Hidden from Unity by the dot. Goes into the game's repository, so colleagues continue from it. */
const MANIFEST = ".magazyn.json";

// localStorage cannot hold a folder, IndexedDB can.
function store<T>(mode: IDBTransactionMode, use: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("magazyn", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("folders");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const request = use(open.result.transaction("folders", mode).objectStore("folders"));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.transaction!.oncomplete = () => open.result.close();
    };
  });
}
export const rememberedFolder = (collection: string) => store<Folder | undefined>("readonly", (s) => s.get(collection)).catch(() => undefined);

export async function pickFolder(collection: string): Promise<Folder> {
  const folder = await picker!({ id: "magazyn", mode: "readwrite" });
  // Without it the folder is simply asked for again next time.
  await store("readwrite", (s) => s.put(folder, collection)).catch(() => {});
  return folder;
}

const isMissing = (error: unknown) => error instanceof DOMException && (error.name === "NotFoundError" || error.name === "TypeMismatchError");

async function handle(root: Folder, path: string, create: boolean): Promise<FileSystemFileHandle> {
  const parts = path.split("/");
  let dir: FileSystemDirectoryHandle = root;
  for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create });
  return dir.getFileHandle(parts.at(-1)!, { create });
}
const look = (root: Folder) => (path: string): Promise<File | null> =>
  handle(root, path, false).then((h) => h.getFile()).catch((error: unknown) => { if (isMissing(error)) return null; throw error; });

/** The browser writes next to the file and swaps at the end, so a broken download leaves the old one. */
async function write(root: Folder, path: string, data: ReadableStream<Uint8Array<ArrayBuffer>> | string, signal?: AbortSignal) {
  const out = await (await handle(root, path, true)).createWritable();
  if (typeof data === "string") { await out.write(data); await out.close(); } else await data.pipeTo(out, { signal });
}

async function readManifest(root: Folder): Promise<Manifest | null> {
  const file = await look(root)(MANIFEST);
  if (!file) return null;
  try {
    const m = JSON.parse(await file.text()) as Manifest;
    if (typeof m.collection === "string" && Object.values(m.files).every((f) => typeof f.path === "string" && typeof f.sha256 === "string")) return m;
  } catch { /* below */ }
  throw new Error(t(`Plik ${MANIFEST} w tym folderze jest uszkodzony, np. po konflikcie w Gicie. Napraw go albo usuń.`, `${MANIFEST} in this folder is damaged, for example after a Git conflict. Repair it or delete it.`));
}

/** The whole library instead of a collection. */
export const ALL = "all";
export interface Source { id: string; name: string }
export interface SyncResult { written: number; same: number; edited: string[]; left: string[] }

export async function syncFolder(root: Folder, { id, name }: Source, signal: AbortSignal, onProgress: (part: number) => void): Promise<SyncResult> {
  if (await root.requestPermission({ mode: "readwrite" }) !== "granted") throw new Error(t("Przeglądarka nie dostała zgody na ten folder.", "The browser was not allowed to use this folder."));
  const old = await readManifest(root).catch((error: unknown) => {
    throw isMissing(error) ? new Error(t("Tego folderu już nie ma. Wybierz go jeszcze raz.", "This folder is gone. Choose it again.")) : error;
  });
  if (old && old.collection !== id) throw new Error(t(`W tym folderze jest już „${old.name}”. Wybierz inny.`, `This folder already holds “${old.name}”. Choose another one.`));
  const { files, notes } = await api<CollectionFiles>(id === ALL ? "/api/files" : `/api/collections/${id}/files`, { signal });
  const plan = await planSync(files, old, look(root));

  const manifest: Manifest = { collection: id, name, files: { ...old?.files } };
  for (const { file, path } of plan.same) manifest.files[file.id] = { path, sha256: file.sha256 };
  const total = plan.write.reduce((sum, w) => sum + w.file.size, 0);
  let done = 0;
  try {
    await pool(plan.write, 4, async ({ file, path }) => {
      const res = await fetch(downloadUrl({ id: file.version, name: file.name }), { signal });
      if (!res.ok || !res.body) throw new ApiError(res.status, t(`Nie udało się pobrać: ${file.name}`, `Could not download ${file.name}`));
      await write(root, path, res.body, signal);
      manifest.files[file.id] = { path, sha256: file.sha256 };
      onProgress((done += file.size) / total);
    });
  } finally {
    // Also after a break, so the next run knows what is already there.
    const sorted = Object.fromEntries(Object.entries(manifest.files).sort(([a], [b]) => (a < b ? -1 : 1)));
    await write(root, MANIFEST, `${JSON.stringify({ ...manifest, files: sorted }, null, 2)}\n`);
  }
  if (notes) await write(root, NOTES_FILE.en, `${notes}\n`);
  return { written: plan.write.length, same: plan.same.length, edited: plan.edited, left: plan.left };
}
