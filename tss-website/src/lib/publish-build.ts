import { supabase } from "@/lib/supabase";
import type { Build } from "@/lib/game-build";
import type { ManifestFileEntry } from "@/types/game-distribution";

// Sends a game build from the browser straight to Storage, file by file, then
// asks the server to check it and hand it to players.

/** What is already on the server, so "try again" carries on from there. */
export interface UploadSession {
  releaseId: string | null;
  done: Map<string, ManifestFileEntry>;
}

export interface UploadProgress {
  filesDone: number;
  bytesDone: number;
  currentFile: string;
}

// Together a bit over a minute: the site's limit of requests starts over every minute.
const WAITS_MS = [2_000, 5_000, 15_000, 40_000];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const OFFLINE = "Połączenie się urwało. Sprawdź internet i spróbuj ponownie, wyślą się tylko brakujące pliki.";

/** Runs `attempt` again while it returns null (worth another try), then gives up. */
async function patiently<T>(attempt: () => Promise<T | null>): Promise<T> {
  for (const ms of [...WAITS_MS, null]) {
    const result = await attempt();
    if (result !== null) return result;
    if (ms !== null) await wait(ms);
  }
  throw new Error(OFFLINE);
}

export async function callApi<T>(url: string, init: { method: string; body?: unknown }, retry = true): Promise<T> {
  const attempt = async (): Promise<{ data: T } | null> => {
    const res = await fetch(url, {
      method: init.method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(init.body ?? {}),
    }).catch(() => null);
    if (!res || res.status === 429 || res.status >= 502) return null;
    const json = await res.json().catch(() => ({}));
    if (res.ok) return { data: json.data };
    if (res.status === 401) throw new Error("Wylogowało Cię. Zaloguj się w drugiej karcie i spróbuj ponownie tutaj.");
    throw new Error(json.error || "Serwer zgłosił błąd. Spróbuj ponownie.");
  };
  if (retry) return (await patiently(attempt)).data;
  const result = await attempt();
  if (!result) throw new Error(OFFLINE);
  return result.data;
}

async function send(target: { path: string; token: string }, name: string, body: Blob) {
  if (!supabase) throw new Error("Strona nie ma połączenia z magazynem plików.");
  const bucket = supabase.storage.from("game-builds");
  await patiently(async () => {
    const { error } = await bucket.uploadToSignedUrl(target.path, target.token, body);
    if (!error) return true;
    const status = Number((error as { status?: number }).status);
    if (status === 413) throw new Error(`Plik „${name}” jest za duży dla serwera (limit 100 MB na plik).`);
    if (status >= 400 && status < 500 && status !== 429) throw new Error(`Serwer nie przyjął pliku „${name}”: ${error.message}`);
    return null;
  });
}

async function sha256(data: ArrayBuffer) {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function publishBuild({ gameId, version, exe, notes, build, session, onProgress }: {
  gameId: number;
  version: string;
  exe: string;
  notes: string;
  build: Build;
  session: UploadSession;
  onProgress: (progress: UploadProgress) => void;
}) {
  const release = await callApi<{ id: string }>(`/api/admin/games/${gameId}/releases`, {
    method: "POST",
    body: { version, platform: "windows", executable_path: exe, release_notes: notes || undefined },
  });
  if (session.releaseId !== release.id) {
    session.releaseId = release.id;
    session.done.clear();
  }

  // One at a time, so only one file is in memory.
  let bytesDone = 0;
  for (const [index, file] of build.files.entries()) {
    onProgress({ filesDone: index, bytesDone, currentFile: file.path });
    if (!session.done.has(file.path)) {
      const data = await file.read().catch(() => {
        throw new Error(`Nie da się odczytać pliku „${file.path}”. Jeśli gra została zbudowana od nowa, wybierz folder jeszcze raz.`);
      });
      const target = await callApi<{ path: string; token: string }>(`/api/admin/games/releases/${release.id}/upload-url`, {
        method: "POST",
        body: { relativePath: file.path, size: data.byteLength },
      });
      await send(target, file.path, new Blob([data]));
      session.done.set(file.path, { path: file.path, size: data.byteLength, sha256: await sha256(data) });
    }
    bytesDone += file.size;
  }
  onProgress({ filesDone: build.files.length, bytesDone, currentFile: "" });

  const manifest = { version, files: build.files.map((f) => session.done.get(f.path)) };
  const target = await callApi<{ path: string; token: string }>(`/api/admin/games/releases/${release.id}/manifest-upload-url`, { method: "POST" });
  await send(target, "manifest.json", new Blob([JSON.stringify(manifest)], { type: "application/json" }));
  await callApi(`/api/admin/games/releases/${release.id}/finalize`, { method: "POST", body: { setAsCurrent: true } }, false);
}
