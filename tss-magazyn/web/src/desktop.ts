// The Windows app (desktop/) opens this same page and adds one thing a
// browser cannot do: dragging real files into Unity, FL Studio or Blender.
import type { AssetCard } from "../../shared/api.ts";

type Tauri = { core: { invoke(command: string, args: object): Promise<unknown> } };
const tauri = (window as { __TAURI__?: Tauri }).__TAURI__;

/** Set while a file dragged from here is over the window, so it is not offered for upload. */
export let draggingOut = false;
let report = (_: unknown) => {};
export const onDragError = (listener: (error: unknown) => void) => { report = listener; };

/** False in a browser, which drags in its own way. */
export function startNativeDrag(assets: AssetCard[]): boolean {
  if (!tauri) return false;
  draggingOut = true;
  tauri.core.invoke("drag_out", { files: assets.map(({ file }) => ({ id: file.id, name: file.name, size: file.size })) })
    .catch((error: unknown) => report(error))
    .finally(() => { draggingOut = false; });
  return true;
}

/** The app fetches the file as soon as it is opened, so a drag can start at once. */
export function prepareFiles(assets: AssetCard[]) {
  tauri?.core.invoke("prepare", { files: assets.map(({ file }) => ({ id: file.id, name: file.name, size: file.size })) }).catch(() => {}); // drag_out says why
}
