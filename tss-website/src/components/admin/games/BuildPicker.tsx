"use client";

import { useRef, useState } from "react";
import { FileArchive, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format-bytes";
import { BuildError, readFolder, readZip, type Build } from "@/lib/game-build";

/** Picks the folder (or ZIP) with the game and says at once if something is wrong with it. */
export function BuildPicker({ build, exe, disabled, onBuild, onExe }: {
  build: Build | null;
  exe: string;
  disabled: boolean;
  onBuild: (build: Build | null) => void;
  onExe: (exe: string) => void;
}) {
  const folder = useRef<HTMLInputElement>(null);
  const zip = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");

  const pick = async (label: string, read: () => Build | Promise<Build>) => {
    setName(label);
    setError("");
    setReading(true);
    onBuild(null);
    try {
      onBuild(await read());
    } catch (e) {
      setError(e instanceof BuildError ? e.message : "Nie da się odczytać tych plików. Wybierz je jeszcze raz.");
    } finally {
      setReading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={folder} type="file" webkitdirectory="" className="sr-only" tabIndex={-1} aria-label="Folder z grą"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = ""; // the same folder can be picked again after a new build
          if (files.length) pick(files[0].webkitRelativePath.split("/")[0], () => readFolder(files));
        }}
      />
      {/* .exe too: picking only that file gets an explanation instead of a greyed-out file. */}
      <input
        ref={zip} type="file" accept=".zip,.exe" className="sr-only" tabIndex={-1} aria-label="ZIP z grą"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) pick(file.name, () => readZip(file));
        }}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant={build ? "outline" : "default"} disabled={disabled || reading} onClick={() => folder.current?.click()}>
          <FolderOpen className="size-4" aria-hidden /> Wybierz folder
        </Button>
        <Button type="button" variant="outline" disabled={disabled || reading} onClick={() => zip.current?.click()}>
          <FileArchive className="size-4" aria-hidden /> Wybierz ZIP
        </Button>
      </div>

      {reading && <p role="status" className="text-sm text-muted-foreground">Sprawdzam „{name}”...</p>}
      {error && <p role="alert" className="break-words text-sm font-semibold text-destructive">{error}</p>}
      {build && (
        <div className="flex flex-col gap-1 text-sm">
          <p className="break-words font-semibold">{name}: {formatBytes(build.totalBytes)}, plików: {build.files.length}</p>
          {build.exes.length === 1 && <p className="break-words">Grę uruchamia {exe}</p>}
          {build.leftOut.length > 0 && <p className="break-words text-muted-foreground">Pominięte, bo Unity oznacza to jako nie dla graczy: {build.leftOut.join(", ")}</p>}
          {build.exes.length > 1 && (
            <label className="mt-2 flex max-w-md flex-col gap-1.5">
              Który plik uruchamia grę?
              <select
                value={exe} disabled={disabled} onChange={(e) => onExe(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2"
              >
                {build.exes.map((path) => <option key={path} value={path}>{path}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
