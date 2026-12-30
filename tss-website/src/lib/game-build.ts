import type JSZip from "jszip";
import { FILE_SIZE_LIMITS } from "@/lib/storage-constants";

// Reads a game build picked in /admin/games: the folder Unity wrote, or a ZIP
// of it. Everything that would fail later (a file the server refuses, no .exe)
// is found here, before the first byte is sent. Runs in the browser.

/** A ZIP is held in memory whole; browsers give up around 2 GB. */
export const MAX_ZIP_BYTES = 1_900_000_000;

export interface BuildFile {
  path: string;
  size: number;
  read: () => Promise<ArrayBuffer>;
}

export interface Build {
  files: BuildFile[];
  totalBytes: number;
  /** Programs a player could start, the most likely one first. */
  exes: string[];
  /** Folders Unity itself marks as not for players. */
  leftOut: string[];
}

/** A problem the person can fix, in words for them. */
export class BuildError extends Error {}

const JUNK = /(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$|desktop\.ini$)/i;
const NOT_FOR_PLAYERS = /(DoNotShip|DontShipItWithYourGame)$/;
const HELPER_EXE = /^(UnityCrashHandler(32|64)?|CrashReportClient|unins\d*|vc_?redist.*|dxsetup)\.exe$/i;
// Names Supabase Storage accepts (isValidKey in supabase/storage).
const STORAGE_NAME = /^[A-Za-z0-9_/!.*'() &$=@;:+,?-]+$/;

const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const some = (paths: string[]) => paths.slice(0, 3).map((p) => `„${p}”`).join(", ") + (paths.length > 3 ? ` i ${paths.length - 3} innych` : "");

/** Drops the folder everything sits in ("Build/Game.exe" -> "Game.exe"). */
function withoutOuterFolder(files: BuildFile[]): BuildFile[] {
  const top = files[0]?.path.split("/", 1)[0];
  if (!top || !files.every((f) => f.path.startsWith(`${top}/`))) return files;
  return withoutOuterFolder(files.map((f) => ({ ...f, path: f.path.slice(top.length + 1) })));
}

const ONLY_EXE = "Sam plik .exe nie wystarczy, gra się z niego nie włączy. Unity zapisuje obok niego folder z końcówką _Data i plik UnityPlayer.dll. Wybierz cały ten folder.";

/** What a Unity game can't start without. Null when nothing is missing, or it isn't a Unity game. */
function missingUnityParts(files: BuildFile[], exes: string[]): string | null {
  if (files.every((f) => /\.(exe|dll)$/i.test(f.path))) return ONLY_EXE;
  const data = new Set(files.flatMap((f) => /^(?:.*\/)?[^/]+_Data(?=\/)/.exec(f.path)?.[0] ?? []));
  const player = files.some((f) => baseName(f.path) === "UnityPlayer.dll");
  if (!data.size) return player ? "Brakuje folderu z końcówką _Data, który Unity zapisuje obok pliku .exe. Wybierz cały folder z grą." : null;
  if (!exes.some((exe) => data.has(`${exe.slice(0, -4)}_Data`))) {
    const folder = [...data][0];
    return `Plik .exe i folder _Data muszą mieć tę samą nazwę, inaczej gra się nie włączy. Do folderu „${folder}” pasuje plik „${folder.slice(0, -5)}.exe”.`;
  }
  return player ? null : "Brakuje pliku UnityPlayer.dll, który Unity zapisuje obok pliku .exe. Wybierz cały folder z grą.";
}

export function prepareBuild(picked: BuildFile[]): Build {
  const leftOut = new Set<string>();
  const kept = picked
    .map((f) => ({ ...f, path: f.path.replaceAll("\\", "/") }))
    .filter((f) => {
      if (JUNK.test(f.path)) return false;
      const folder = f.path.split("/").slice(0, -1).find((part) => NOT_FOR_PLAYERS.test(part));
      if (folder) leftOut.add(folder);
      return !folder;
    });
  const files = withoutOuterFolder(kept);
  if (!files.length) throw new BuildError("Tu nie ma żadnych plików gry.");

  const depth = (path: string) => path.split("/").length;
  const paths = new Set(files.map((f) => f.path.split("/").slice(0, -1).join("/")));
  // Unity puts "Game_Data" next to "Game.exe", so that .exe is the game.
  const hasData = (exe: string) => paths.has(`${exe.slice(0, -4)}_Data`);
  const exes = files
    .map((f) => f.path)
    .filter((p) => /\.exe$/i.test(p) && !HELPER_EXE.test(baseName(p)))
    .sort((a, b) => Number(hasData(b)) - Number(hasData(a)) || depth(a) - depth(b) || a.localeCompare(b));
  if (!exes.length) {
    throw new BuildError("Nie ma tu pliku .exe gry. Wybierz folder, do którego Unity zapisało gotową grę na Windowsa, a nie folder projektu.");
  }

  const problem = missingUnityParts(files, exes);
  if (problem) throw new BuildError(problem);

  const tooBig = files.filter((f) => f.size > FILE_SIZE_LIMITS.GAME_BUILD_FILE).map((f) => `${f.path} (${Math.ceil(f.size / 1_000_000)} MB)`);
  if (tooBig.length) {
    throw new BuildError(`Serwer przyjmuje pliki do 100 MB, a za duże są: ${some(tooBig)}. Cała gra może ważyć więcej, limit dotyczy jednego pliku.`);
  }
  const badNames = files.filter((f) => !STORAGE_NAME.test(f.path)).map((f) => f.path);
  if (badNames.length) {
    throw new BuildError(`Serwer nie przyjmie nazw z polskimi literami i znakami takimi jak # czy [ ]: ${some(badNames)}. Zmień je (w Unity nazwę gry ustawia Product Name) i zbuduj grę jeszcze raz.`);
  }

  return { files, totalBytes: files.reduce((sum, f) => sum + f.size, 0), exes, leftOut: [...leftOut] };
}

export function readFolder(list: Iterable<File>): Build {
  return prepareBuild(Array.from(list, (file) => ({
    path: file.webkitRelativePath || file.name,
    size: file.size,
    read: () => file.arrayBuffer(),
  })));
}

export async function readZip(file: File): Promise<Build> {
  if (/\.exe$/i.test(file.name)) throw new BuildError(ONLY_EXE);
  if (!/\.zip$/i.test(file.name)) throw new BuildError("To nie jest plik ZIP. Wybierz ZIP albo cały folder z grą.");
  if (file.size > MAX_ZIP_BYTES) throw new BuildError("Ten ZIP jest za duży, żeby przeglądarka go otworzyła. Rozpakuj go i wybierz folder.");
  let zip: JSZip;
  try {
    const { default: JSZipLib } = await import("jszip");
    zip = await JSZipLib.loadAsync(file);
  } catch {
    throw new BuildError("Nie da się otworzyć tego ZIP-a. Rozpakuj go i wybierz folder.");
  }
  return prepareBuild(Object.values(zip.files).filter((entry) => !entry.dir).map((entry) => {
    // JSZip has no public way to ask for the size before unpacking.
    const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
    if (typeof size !== "number") throw new BuildError("Nie da się odczytać tego ZIP-a. Rozpakuj go i wybierz folder.");
    return { path: entry.name, size, read: () => entry.async("arraybuffer") };
  }));
}
