// What the library knows about files and licences. Used by the server (which
// decides) and the page (which shows it), so both always agree.

export const KINDS = {
  music: { label: "Muzyka", one: "utwór" },
  sound: { label: "Dźwięki", one: "dźwięk" },
  image: { label: "Grafiki", one: "grafika" },
  model: { label: "Modele 3D", one: "model" },
  video: { label: "Wideo", one: "film" },
  font: { label: "Czcionki", one: "czcionka" },
  other: { label: "Inne pliki", one: "plik" },
} as const;
export type Kind = keyof typeof KINDS;
export const KIND_IDS = Object.keys(KINDS) as Kind[];

/** Content types the server sends with a preview. Anything else downloads. */
export const PREVIEW_TYPES: Record<string, string> = {
  wav: "audio/wav", mp3: "audio/mpeg", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg",
  flac: "audio/flac", m4a: "audio/mp4", aac: "audio/aac",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  avif: "image/avif", svg: "image/svg+xml", bmp: "image/bmp",
  mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mov: "video/quicktime",
  ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2",
  glb: "model/gltf-binary", gltf: "model/gltf+json", obj: "text/plain", stl: "model/stl",
  fbx: "application/octet-stream",
};

const EXTENSIONS: Record<Exclude<Kind, "music" | "other">, string[]> = {
  sound: ["wav", "mp3", "ogg", "oga", "opus", "flac", "m4a", "aac", "aif", "aiff"],
  image: ["png", "jpg", "jpeg", "webp", "gif", "avif", "svg", "bmp", "tga", "tif", "tiff", "exr", "hdr", "psd", "kra", "af", "afdesign", "afphoto", "clip", "ai", "eps", "ase", "aseprite"],
  model: ["glb", "gltf", "fbx", "obj", "stl", "blend", "dae", "3ds", "usdz", "ztl", "spp"],
  video: ["mp4", "m4v", "webm", "mov", "mkv", "avi"],
  font: ["ttf", "otf", "woff", "woff2"],
};
/** What the browser can turn into a 3D view. */
export const VIEWABLE_MODELS = ["glb", "gltf", "fbx", "obj", "stl"];
/** From this length on, a new audio file is suggested as music. */
export const MUSIC_FROM_SECONDS = 45;

export const extensionOf = (name: string) => /\.([a-z0-9]{1,12})$/i.exec(name)?.[1].toLowerCase() ?? "";

export function guessKind(name: string, seconds?: number): Kind {
  const ext = extensionOf(name);
  for (const [kind, list] of Object.entries(EXTENSIONS)) {
    if (!list.includes(ext)) continue;
    return kind === "sound" && seconds !== undefined && seconds >= MUSIC_FROM_SECONDS ? "music" : (kind as Kind);
  }
  return "other";
}

/**
 * ok = use it in anything, credit = also name the author, no = not in
 * something we publish or sell.
 */
export type Usage = "ok" | "credit" | "no";
export const USAGE_LABEL: Record<Usage, string> = {
  ok: "Można używać",
  credit: "Trzeba podpisać autora",
  no: "Nie do wydania",
};

export const LICENSES = {
  own: { label: "Własne studia", usage: "ok", note: "Zrobione przez nas.", url: "" },
  permission: { label: "Zgoda autora", usage: "credit", note: "Wklej treść zgody w polu z dowodem.", url: "" },
  bought: { label: "Kupiona licencja", usage: "ok", note: "Zapisz numer zamówienia albo link do licencji.", url: "" },
  free: { label: "Darmowa do użytku komercyjnego", usage: "ok", note: "Np. Pixabay albo Sonniss. Zapisz link.", url: "" },
  cc0: { label: "CC0", usage: "ok", note: "Domena publiczna.", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
  "cc-by": { label: "CC BY", usage: "credit", note: "", url: "https://creativecommons.org/licenses/by/4.0/" },
  "cc-by-sa": { label: "CC BY-SA", usage: "credit", note: "Przeróbki trzeba udostępnić na tej samej licencji.", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
  "cc-by-nd": { label: "CC BY-ND", usage: "credit", note: "Bez przerabiania.", url: "https://creativecommons.org/licenses/by-nd/4.0/" },
  "cc-by-nc": { label: "CC BY-NC", usage: "no", note: "Tylko do projektów niekomercyjnych.", url: "https://creativecommons.org/licenses/by-nc/4.0/" },
  ofl: { label: "SIL Open Font License", usage: "ok", note: "Czcionki.", url: "https://openfontlicense.org/" },
  unknown: { label: "Nie wiadomo", usage: "no", note: "Najpierw ustal, skąd to jest.", url: "" },
} as const satisfies Record<string, { label: string; usage: Usage; note: string; url: string }>;
export type License = keyof typeof LICENSES;
export const LICENSE_IDS = Object.keys(LICENSES) as License[];
export const licensesFor = (usage: Usage) => LICENSE_IDS.filter((id) => LICENSES[id].usage === usage);

/** Search text without case or Polish letters, so "zolw" finds "Żółw". */
export const plain = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l").replace(/Ł/g, "L").toLowerCase();

/** One spelling per tag: lower case, single spaces, no leading #. */
export function cleanTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const tags = raw.filter((t): t is string => typeof t === "string")
    .map((t) => t.trim().replace(/^#+/, "").replace(/\s+/g, " ").toLowerCase().slice(0, 40)).filter(Boolean);
  return [...new Set(tags)].slice(0, 30);
}

export function formatSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
  return `${bytes.toLocaleString("pl-PL", { maximumFractionDigits: bytes < 10 && i > 0 ? 1 : 0 })} ${units[i]}`;
}
