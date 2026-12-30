"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { askConfirm } from "@/components/ui/confirm";
import { useAppNotifications } from "@/hooks/use-app-notifications";
import { useIsDesktopApp } from "@/hooks/use-desktop";
import { useFreshSite } from "@/hooks/use-fresh-site";
import { useLanguage } from "@/hooks/use-translation";
import { answerUpdate, onAppDownload, onAppMessage, onUpdateProgress, takeAppMessage } from "@/lib/desktop-messages";
import { ContextMenu } from "./ContextMenu";
import { GameDownloads } from "./GameDownloads";

const UPDATE_TOAST = "app-update";

// Shortcuts that open a piece of the browser: print, find (F3, Ctrl+G too),
// save page, source, downloads, caret browsing. Reload and zoom stay: they
// open nothing, and reload is the way out of a stuck page.
const BROWSER_KEYS = new Set(["p", "g", "s", "u", "j"]);

function onKeyDown(e: KeyboardEvent) {
  const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey;
  const key = e.key.toLowerCase();
  if (ctrl && key === "f") {
    e.preventDefault();
    const search = document.querySelector<HTMLInputElement>('[role="search"] input');
    search?.focus();
    search?.select();
  } else if (key === "f3" || key === "f7" || (ctrl && BROWSER_KEYS.has(key))) {
    e.preventDefault();
  }
}

/** Dragging a link or a picture carries a ghost of it around, as only a web page does. */
function onDragStart(e: DragEvent) {
  const el = e.target instanceof Element ? e.target.closest("a, img, [draggable='true']") : null;
  if (el && el.getAttribute("draggable") !== "true") e.preventDefault();
}

/** The middle button starts the browser's scrolling with a round marker. */
function onMouseDown(e: MouseEvent) {
  if (e.button === 1) e.preventDefault();
}

/** What makes the site inside the desktop app behave like an app. Nothing in a browser. */
export function DesktopShell() {
  return useIsDesktopApp() ? <Shell /> : null;
}

function Shell() {
  const { messages } = useLanguage();
  // Not from `t`, which is a new object on every page: the effect would run again.
  const ta = messages.nativeUi.app;
  useAppNotifications();
  useFreshSite();

  useEffect(() => {
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("dragstart", onDragStart);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("dragstart", onDragStart);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, []);

  useEffect(() => {
    const show = async () => {
      const message = await takeAppMessage();
      if (message?.kind === "up-to-date") toast.success(ta.upToDate, { id: UPDATE_TOAST });
      if (message?.kind === "update-failed") toast.error(ta.updateFailed, { id: UPDATE_TOAST, description: message.detail });
      if (message?.kind === "update-available") {
        const install = await askConfirm({
          title: ta.updateTitle,
          description: ta.updateText.replace("{version}", message.version).replace("{current}", message.current),
          action: ta.updateNow,
          cancel: ta.updateLater,
        });
        // Stays until the app restarts itself or says it failed.
        if (install) toast.loading(ta.updating, { id: UPDATE_TOAST });
        await answerUpdate(install);
      }
    };
    void show();
    const stopMessages = onAppMessage(show);
    const stopProgress = onUpdateProgress((percent) => {
      if (percent !== null) toast.loading(`${ta.updating} ${percent}%`, { id: UPDATE_TOAST });
    });
    const stopDownloads = onAppDownload(({ name, success }) =>
      success ? toast.success(ta.saved, { description: name }) : toast.error(ta.saveFailed, { description: name })
    );
    return () => {
      stopMessages();
      stopProgress();
      stopDownloads();
    };
  }, [ta]);

  return (
    <>
      <ContextMenu />
      <GameDownloads />
    </>
  );
}
