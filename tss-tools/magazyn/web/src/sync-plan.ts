// Decides what copying a collection into a game's folder would change.
// It only reads. The rules, in order of importance: never overwrite what a
// person changed, never delete, and keep a file's path when it gets a new
// version, because Unity and Godot refer to files by their place.
import type { CollectionFile } from "../../shared/api.ts";
import { extensionOf, KINDS } from "../../shared/catalog.ts";

export interface Manifest {
  collection: string;
  name: string;
  /** By asset: where it was put and what was put there. */
  files: Record<string, { path: string; sha256: string }>;
}
export interface Plan {
  write: { file: CollectionFile; path: string }[];
  /** Already right, also when a colleague's commit brought it. */
  same: { file: CollectionFile; path: string }[];
  /** Changed in the folder by hand; left alone. */
  edited: string[];
  /** Still in the folder, no longer in the collection. */
  left: string[];
}

export async function sha256(data: Blob): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", await data.arrayBuffer());
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A name every system accepts. */
export const safeName = (name: string) => {
  const clean = name.replace(/[<>:"/\\|?*\p{Cc}]/gu, "_").replace(/[. ]+$/, "");
  return !clean ? "plik" : /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(clean) ? `_${clean}` : clean;
};

function* paths(file: CollectionFile) {
  const name = safeName(file.name);
  const dot = name.lastIndexOf(".") > 0 ? name.lastIndexOf(".") : name.length;
  const folder = KINDS[file.kind].folder;
  yield `${folder}/${name}`;
  for (let i = 2; ; i++) yield `${folder}/${name.slice(0, dot)} (${i})${name.slice(dot)}`;
}

/** `look` gives what lies in the folder at a path, null when nothing does. */
export async function planSync(files: CollectionFile[], manifest: Manifest | null, look: (path: string) => Promise<Blob | null>): Promise<Plan> {
  const known = manifest?.files ?? {};
  const taken = new Set(Object.values(known).map((f) => f.path.toLowerCase()));
  const plan: Plan = { write: [], same: [], edited: [], left: [] };
  const kept = new Set<string>();

  for (const file of files) {
    const old = known[file.id];
    if (old && extensionOf(old.path) === extensionOf(file.name)) {
      kept.add(file.id);
      const { path } = old;
      const disk = await look(path);
      if (!disk) plan.write.push({ file, path });
      else if (old.sha256 === file.sha256 && disk.size === file.size) plan.same.push({ file, path });
      else {
        const now = await sha256(disk);
        if (now === file.sha256) plan.same.push({ file, path });
        else if (now === old.sha256) plan.write.push({ file, path });
        else plan.edited.push(path);
      }
      continue;
    }
    for (const path of paths(file)) {
      if (taken.has(path.toLowerCase())) continue;
      const disk = await look(path);
      const same = disk !== null && disk.size === file.size && await sha256(disk) === file.sha256;
      if (disk && !same) continue; // someone's own file with this name
      taken.add(path.toLowerCase());
      plan[same ? "same" : "write"].push({ file, path });
      break;
    }
  }
  for (const [id, { path }] of Object.entries(known)) if (!kept.has(id) && await look(path)) plan.left.push(path);
  return plan;
}
