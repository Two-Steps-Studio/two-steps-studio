// What the library knows about files and licences. Used by the server (which
// decides) and the page (which shows it), so both always agree.
import { both, type Lang, type Text } from "./lang.ts";

export const KINDS = {
  // folder: its name inside a game project, without Polish letters on purpose.
  music: { label: both("Muzyka", "Music"), one: both("utwór", "track"), folder: "Music" },
  sound: { label: both("Dźwięki", "Sounds"), one: both("dźwięk", "sound"), folder: "Sounds" },
  image: { label: both("Grafiki", "Graphics"), one: both("grafika", "graphic"), folder: "Images" },
  model: { label: both("Modele 3D", "3D models"), one: both("model", "model"), folder: "Models" },
  video: { label: both("Wideo", "Video"), one: both("film", "video"), folder: "Video" },
  font: { label: both("Czcionki", "Fonts"), one: both("czcionka", "font"), folder: "Fonts" },
  other: { label: both("Inne pliki", "Other files"), one: both("plik", "file"), folder: "Other" },
} as const;
export type Kind = keyof typeof KINDS;
export const KIND_IDS = Object.keys(KINDS) as Kind[];

/** Goes along with every packed or copied set. */
export const NOTES_FILE = both("Autorzy i licencje.txt", "Credits and licences.txt");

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
export const USAGE_LABEL: Record<Usage, Text> = {
  ok: both("Można używać", "Free to use"),
  credit: both("Trzeba podpisać autora", "Credit the author"),
  no: both("Nie do wydania", "Not for release"),
};

export const LICENSES = {
  own: { label: both("Własne studia", "Studio's own"), usage: "ok", note: both("Zrobione przez nas.", "Made by us."), url: "" },
  permission: { label: both("Zgoda autora", "Author's permission"), usage: "credit", note: both("Wklej treść zgody w polu z dowodem.", "Paste the permission into the proof field."), url: "" },
  bought: { label: both("Kupiona licencja", "Bought licence"), usage: "ok", note: both("Zapisz numer zamówienia albo link do licencji.", "Save the order number or a link to the licence."), url: "" },
  free: { label: both("Darmowa do użytku komercyjnego", "Free for commercial use"), usage: "ok", note: both("Np. Pixabay albo Sonniss. Zapisz link.", "E.g. Pixabay or Sonniss. Save the link."), url: "" },
  cc0: { label: both("CC0", "CC0"), usage: "ok", note: both("Domena publiczna.", "Public domain."), url: "https://creativecommons.org/publicdomain/zero/1.0/" },
  "cc-by": { label: both("CC BY", "CC BY"), usage: "credit", note: both("", ""), url: "https://creativecommons.org/licenses/by/4.0/" },
  "cc-by-sa": { label: both("CC BY-SA", "CC BY-SA"), usage: "credit", note: both("Przeróbki trzeba udostępnić na tej samej licencji.", "Changed versions must be shared under the same licence."), url: "https://creativecommons.org/licenses/by-sa/4.0/" },
  "cc-by-nd": { label: both("CC BY-ND", "CC BY-ND"), usage: "credit", note: both("Bez przerabiania.", "No changes allowed."), url: "https://creativecommons.org/licenses/by-nd/4.0/" },
  "cc-by-nc": { label: both("CC BY-NC", "CC BY-NC"), usage: "no", note: both("Tylko do projektów niekomercyjnych.", "Non-commercial projects only."), url: "https://creativecommons.org/licenses/by-nc/4.0/" },
  ofl: { label: both("SIL Open Font License", "SIL Open Font License"), usage: "ok", note: both("Czcionki.", "Fonts."), url: "https://openfontlicense.org/" },
  unknown: { label: both("Nie wiadomo", "Unknown"), usage: "no", note: both("Najpierw ustal, skąd to jest.", "First find out where it comes from."), url: "" },
} as const satisfies Record<string, { label: Text; usage: Usage; note: Text; url: string }>;
export type License = keyof typeof LICENSES;
export const LICENSE_IDS = Object.keys(LICENSES) as License[];
export const licensesFor = (usage: Usage) => LICENSE_IDS.filter((id) => LICENSES[id].usage === usage);

/** The licence a pack's own License.txt names, null when it names none or more than one. */
export function detectLicense(text: string): License | null {
  const found = new Set<License>();
  if (/\bCC[- ]?0\b|publicdomain\/zero|Creative Commons Zero/i.test(text)) found.add("cc0");
  if (/SIL Open Font License|openfontlicense\.org|scripts\.sil\.org\/OFL/i.test(text)) found.add("ofl");
  for (const [, terms] of text.matchAll(/(?:\bCC[- ]|licenses\/)BY((?:[- ](?:NC|SA|ND)\b)*)(?![a-z])/gi)) {
    const t = terms.toUpperCase();
    found.add(t.includes("NC") ? "cc-by-nc" : t.includes("ND") ? "cc-by-nd" : t.includes("SA") ? "cc-by-sa" : "cc-by");
  }
  return found.size === 1 ? [...found][0] : null;
}

/** Colours a picture can be searched by; `hex` is only the dot in the filter. */
export const COLORS = {
  red: { label: both("Czerwony", "Red"), hex: "#d93a3a" }, orange: { label: both("Pomarańczowy", "Orange"), hex: "#ef8a34" }, yellow: { label: both("Żółty", "Yellow"), hex: "#f2cc3a" },
  green: { label: both("Zielony", "Green"), hex: "#4caf50" }, teal: { label: both("Turkusowy", "Teal"), hex: "#1bbdbd" }, blue: { label: both("Niebieski", "Blue"), hex: "#3f74e0" },
  purple: { label: both("Fioletowy", "Purple"), hex: "#8e5be8" }, pink: { label: both("Różowy", "Pink"), hex: "#ee7ab6" }, brown: { label: both("Brązowy", "Brown"), hex: "#8a5a35" },
  black: { label: both("Czarny", "Black"), hex: "#1a1a1a" }, gray: { label: both("Szary", "Gray"), hex: "#969696" }, white: { label: both("Biały", "White"), hex: "#ffffff" },
} as const;
export type Color = keyof typeof COLORS;
export const COLOR_IDS = Object.keys(COLORS) as Color[];

/** Musical keys as producers write them: C, F#, Am. */
export const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"].flatMap((note) => [note, `${note}m`]);
export const MAX_BPM = 400;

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

export function formatSize(bytes: number, lang: Lang): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
  return `${bytes.toLocaleString(lang, { maximumFractionDigits: bytes < 10 && i > 0 ? 1 : 0 })} ${units[i]}`;
}
