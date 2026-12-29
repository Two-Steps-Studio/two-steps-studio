import { CHUNK, type UploadDone, type UploadState } from "../../shared/api.ts";
import { lang, t } from "./lang.ts";

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const HEADERS = { "x-magazyn": "1", "x-lang": lang };
const OFFLINE = t("Nie ma połączenia z magazynem.", "No connection to the library.");

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const { method = init.body === undefined ? "GET" : "POST", body, signal } = init;
  const res = await fetch(path, { method, signal, headers: HEADERS, body: body === undefined ? undefined : JSON.stringify(body) }).catch((error: unknown) => {
    if (signal?.aborted) throw error;
    throw new ApiError(0, OFFLINE);
  });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? t("Serwer nie odpowiada tak, jak powinien.", "The server is not answering as it should."));
  return data as T;
}

export const message = (error: unknown) => (error instanceof Error ? error.message : t("Coś poszło nie tak.", "Something went wrong."));
export const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

export const fileUrl = (file: { id: string; name: string }) => `/files/${file.id}/${encodeURIComponent(file.name)}`;
export const downloadUrl = (file: { id: string; name: string }) => `${fileUrl(file)}?download`;
export const thumbUrl = (file: { id: string }) => `/thumbs/${file.id}`;

// fetch() cannot report how much it has sent, XMLHttpRequest can.
function sendPiece(url: string, piece: Blob, signal: AbortSignal, onSent: (bytes: number) => void): Promise<UploadState> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const stop = () => xhr.abort();
    signal.addEventListener("abort", stop, { once: true });
    xhr.open("PUT", url);
    xhr.responseType = "json";
    for (const [name, value] of Object.entries(HEADERS)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => onSent(e.loaded);
    xhr.onload = () => (xhr.status === 200
      ? resolve(xhr.response as UploadState)
      : reject(new ApiError(xhr.status, (xhr.response as { error?: string } | null)?.error ?? OFFLINE)));
    xhr.onerror = () => reject(new ApiError(0, OFFLINE));
    xhr.onabort = () => reject(new DOMException("", "AbortError"));
    xhr.onloadend = () => signal.removeEventListener("abort", stop);
    xhr.send(piece);
  });
}

const TRIES = 6;

/** Sends a file in pieces. After a lost connection it goes on from what the server already has. */
export async function uploadFile(file: File, signal: AbortSignal, onProgress: (sent: number) => void): Promise<UploadDone & { id: string }> {
  let state = await api<UploadState>("/api/uploads", { body: { name: file.name, size: file.size }, signal });
  const path = `/api/uploads/${state.id}`;
  try {
    let failures = 0;
    while (state.received < file.size) {
      const from = state.received;
      try {
        state = await sendPiece(`${path}?offset=${from}`, file.slice(from, from + CHUNK), signal, (sent) => onProgress(from + sent));
        failures = 0;
      } catch (error) {
        const passing = error instanceof ApiError && (error.status === 0 || error.status === 409 || error.status >= 500) && error.status !== 507;
        if (!passing || ++failures >= TRIES) throw error;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** failures));
        state = await api<UploadState>(path, { signal }).catch((e: unknown) => {
          if (e instanceof ApiError && e.status === 0) return state;
          throw e;
        });
      }
    }
    return { ...(await api<UploadDone>(`${path}/finish`, { method: "POST", signal })), id: state.id };
  } catch (error) {
    void api(path, { method: "DELETE" }).catch(() => {}); // the server also forgets it by itself in two days
    throw error;
  }
}

/** Works through a list a few at a time. The first error stops what has not started yet and is thrown after the running ones end. */
export async function pool<T>(list: T[], width: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...list];
  const worker = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      try { await work(item); } catch (error) { queue.length = 0; throw error; }
    }
  };
  const results = await Promise.allSettled(Array.from({ length: Math.min(width, list.length) }, worker));
  const failed = results.find((r) => r.status === "rejected");
  if (failed) throw failed.reason;
}
