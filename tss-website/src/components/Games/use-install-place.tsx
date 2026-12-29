"use client";

import { useState } from "react";
import { FolderOpen } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/hooks/use-translation";
import { getGamesApi } from "@/lib/desktop-games";

/**
 * "Install it here?" before a download, with the folder the app suggests.
 * The system's folder window opens only to change it: the app takes no path
 * that is not from one of the two (tss-desktop/src-tauri/src/games.rs).
 */
export function useInstallPlace(title: string, install: (dir: string) => void) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [dir, setDir] = useState("");

  const pick = async () => {
    const picked = await getGamesApi()?.chooseInstallDir(title);
    return picked && !picked.canceled ? picked.path ?? null : null;
  };

  const ask = async () => {
    const suggested = await getGamesApi()?.suggestInstallDir(title).catch(() => null);
    if (suggested) {
      setDir(suggested);
      setOpen(true);
      return;
    }
    // An app before 2.4.0 has only the system's window.
    const picked = await pick();
    if (picked) install(picked);
  };

  const dialog = (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent className="rounded-[var(--radius-card)] sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{t.compGameInstall.placeTitle.replace("{title}", title)}</AlertDialogTitle>
          <AlertDialogDescription className="break-all rounded-xl border border-[var(--border-color)] bg-[var(--bg)] px-3.5 py-2.5 text-left text-[var(--text)]">
            {dir}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="ghost" className="sm:mr-auto" onClick={async () => setDir((await pick()) ?? dir)}>
            <FolderOpen size={16} />
            {t.compGameInstall.placeChange}
          </Button>
          <AlertDialogCancel>{t.compGameInstall.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={() => install(dir)}>{t.compGameInstall.install}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { ask, dialog };
}
