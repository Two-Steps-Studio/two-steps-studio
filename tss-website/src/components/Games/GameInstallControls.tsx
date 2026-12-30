"use client";

import Link from "@/components/locale-link";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Download, FolderOpen, Play, RefreshCw, Trash2, ShieldCheck, XCircle, Loader2, Check } from "lucide-react";
import { AddToAccount } from "@/components/Games/AddToAccount";
import { useInstallPlace } from "@/components/Games/use-install-place";
import { useAccountGames } from "@/hooks/use-account-games";
import { useHasGamesApi, useGameDownload } from "@/hooks/use-desktop";
import { useLanguage } from "@/hooks/use-translation";
import { minutesLeft } from "@/lib/download-speed";
import { toast } from "sonner";
import { usePathname } from "next/navigation";
import { loginHref } from "@/lib/safe-next";

interface GameInstallControlsProps {
  gameId: number;
  title: string;
  /** Compact mode: one status-driven button + a thin progress bar, for use in list cards. */
  compact?: boolean;
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}

export function GameInstallControls({ gameId, title, compact = false }: GameInstallControlsProps) {
  const { t } = useLanguage();
  const pathname = usePathname();
  const hasGames = useHasGamesApi();
  const shouldReduceMotion = useReducedMotion();
  const { status, progress, error, currentVersion, install, resume, update, repair, retry, cancel, launch, uninstall, openFolder, speed } = useGameDownload(gameId);
  const place = useInstallPlace(title, install);
  const account = useAccountGames();
  const onAccount = account.gameIds.includes(gameId);

  const isBusy = status === "checking" || status === "downloading" || status === "updating" || status === "repairing" || status === "verifying" || status === "finalizing";

  const primaryClass = compact
    ? "flex-1 w-full rounded-xl bg-[var(--color-games)] text-white hover:bg-[var(--color-games)]/80"
    : "w-full bg-[var(--color-games)] hover:bg-[var(--color-games)]/90 text-white";

  // A game goes on the account first and is installed from there. One that
  // is already on this computer keeps working either way, and without the
  // account list (offline) nothing is held back.
  const beforeInstall = !hasGames || status === "not-installed" || status === "unavailable" || status === "needs-login";
  if (beforeInstall && account.status !== "unavailable" && !onAccount) {
    return (
      <div className={compact ? "flex-1" : "space-y-3"}>
        <AddToAccount gameId={gameId} account={account} className={primaryClass} />
        {!compact && account.status !== "loading" && (
          <p className="text-sm text-[var(--text-muted)]">
            {hasGames && status === "unavailable" ? t.compGameInstall.unavailable : t.compGameInstall.addHint}
          </p>
        )}
      </div>
    );
  }
  const onAccountNote = !compact && beforeInstall && onAccount && (
    <p role="status" className="flex items-center gap-2 text-sm font-medium">
      <Check size={16} aria-hidden="true" />
      {t.compGameInstall.onAccount}
    </p>
  );

  if (!hasGames) {
    return (
      <div className={compact ? "flex-1" : "space-y-3"}>
        {onAccountNote}
        <Button asChild className={primaryClass}>
          <Link href="/download">
            <Download size={compact ? 16 : 18} className="mr-2" />
            {compact ? t.compGameInstall.download : t.compGameInstall.downloadDesktopApp}
          </Link>
        </Button>
      </div>
    );
  }

  if (status === "needs-login") {
    return (
      <Button asChild className={primaryClass}>
        <Link href={loginHref(pathname)}>{compact ? t.compGameInstall.loginShort : t.compGameInstall.login}</Link>
      </Button>
    );
  }

  if (compact) {
    const label = isBusy
      ? `${Math.round(progress?.bytesTotal ? (progress.bytesDone / progress.bytesTotal) * 100 : 0)}%`
      : status === "starting" ? t.compGameInstall.starting
      : status === "running" ? t.compGameInstall.running
      : status === "update-available" ? t.compGameInstall.update
      : status === "installed" ? t.compGameInstall.play
      : status === "unavailable" ? t.compGameInstall.unavailableShort
      : status === "error" ? t.compGameInstall.retry
      : status === "unfinished" ? t.compGameInstall.finish
      : t.compGameInstall.install;
    const blocked = isBusy || status === "starting" || status === "running" || status === "unavailable";
    const onClick = blocked ? undefined
      : status === "error" ? retry
      : status === "unfinished" ? resume
      : status === "update-available" ? update
      : status === "installed" ? launch
      : place.ask;

    return (
      <div className="flex-1 space-y-1">
        <Button
          onClick={onClick}
          disabled={blocked}
          className="w-full rounded-xl bg-[var(--color-games)] text-white hover:bg-[var(--color-games)]/80"
        >
          {(isBusy || status === "starting") && <Loader2 size={14} className="mr-2 animate-spin" />}
          {status === "installed" && <Play size={14} className="mr-2" />}
          {label}
        </Button>
        {isBusy && (
          <>
            <Progress value={progress?.bytesTotal ? (progress.bytesDone / progress.bytesTotal) * 100 : 0} className="h-1" />
            <button type="button" onClick={cancel} className="text-xs text-[var(--text-muted)] underline underline-offset-2 hover:text-[var(--text)]">
              {t.compGameInstall.cancel}
            </button>
          </>
        )}
        {place.dialog}
        {error && !isBusy && <p role="alert" className="text-xs text-red-700 dark:text-red-400">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {onAccountNote}
      {place.dialog}
      {isBusy && progress && (
        <div className="space-y-2">
          <div className="text-[var(--text-muted)] text-xs tabular-nums truncate">
            {speed
              ? t.compGameInstall.speed
                  .replace("{speed}", formatBytes(speed))
                  .replace("{minutes}", String(minutesLeft(progress.bytesTotal - progress.bytesDone, speed)))
              : status === "finalizing" ? t.compGameInstall.finalizing
              : `${progress.currentFile} (${progress.fileIndex}/${progress.fileCount})`}
          </div>
          <Progress value={progress.bytesTotal ? (progress.bytesDone / progress.bytesTotal) * 100 : 0} />
          <div className="flex items-center justify-between gap-3 text-xs tabular-nums text-[var(--text-muted)]">
            <span>{formatBytes(progress.bytesDone)} / {formatBytes(progress.bytesTotal)}</span>
            <button type="button" onClick={cancel} className="text-red-700 hover:underline dark:text-red-400">{t.compGameInstall.cancel}</button>
          </div>
        </div>
      )}

      {/* Used to appear with no transition, same jarring pop-in as any other
          teleporting state change. */}
      <AnimatePresence>
        {error && !isBusy && (
          <m.div
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -4 }}
            transition={{ duration: shouldReduceMotion ? 0.01 : 0.3, ease: [0.16, 1, 0.3, 1] }}
            role="alert"
            className="flex items-start gap-2 text-red-700 dark:text-red-400 text-sm bg-red-500/10 border border-red-500/30 rounded-xl p-3"
          >
            <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </m.div>
        )}
      </AnimatePresence>

      {status === "unavailable" ? (
        <p className="text-sm text-[var(--text-muted)]">{t.compGameInstall.unavailable}</p>
      ) : status === "error" ? (
        <Button
          onClick={retry}
          className="w-full bg-[var(--color-games)] hover:bg-[var(--color-games)]/90 text-white"
        >
          <RefreshCw size={18} className="mr-2" />
          {t.compGameInstall.retry}
        </Button>
      ) : status === "unfinished" ? (
        <>
          <Button onClick={resume} className="w-full bg-[var(--color-games)] hover:bg-[var(--color-games)]/90 text-white">
            <Download size={18} className="mr-2" />
            {t.compGameInstall.finish}
          </Button>
          <Button onClick={uninstall} variant="outline" size="sm" className="w-full text-xs">
            <Trash2 size={14} className="mr-1" /> {t.compGameInstall.dropUnfinished}
          </Button>
        </>
      ) : status === "not-installed" ? (
        <Button
          onClick={place.ask}
          className="w-full bg-[var(--color-games)] hover:bg-[var(--color-games)]/90 text-white"
        >
          <Download size={18} className="mr-2" />
          {t.compGameInstall.downloadAndInstall}
        </Button>
      ) : isBusy || status === "starting" ? (
        <Button disabled className="w-full font-medium">
          <Loader2 size={18} className="mr-2 animate-spin" />
          {status === "starting" ? t.compGameInstall.starting : status === "finalizing" ? t.compGameInstall.finalizing : status === "updating" ? t.compGameInstall.updating : status === "repairing" ? t.compGameInstall.repairing : status === "verifying" || status === "checking" ? t.compGameInstall.verifying : t.compGameInstall.downloading}
        </Button>
      ) : status === "running" ? (
        <Button disabled className="w-full font-medium">
          {t.compGameInstall.gameRunning}
        </Button>
      ) : (
        <>
          {status === "update-available" && (
            <Button
              onClick={update}
              className="w-full bg-[var(--color-games)] hover:bg-[var(--color-games)]/90 text-white"
            >
              <RefreshCw size={18} className="mr-2" />
              {t.compGameInstall.updateTo} {currentVersion}
            </Button>
          )}
          <Button
            onClick={launch}
            variant={status === "update-available" ? "outline" : "default"}
            className={status === "update-available"
              ? "w-full border-[var(--color-games)]/30 text-[var(--color-games)] hover:bg-[var(--color-games)]/10 font-medium"
              : "w-full bg-[var(--color-games)] hover:bg-[var(--color-games)]/90 text-white font-medium"}
          >
            <Play size={18} className="mr-2" />
            {t.compGameInstall.play}
          </Button>
          <div className="flex gap-2">
            <Button
              onClick={async () => (await openFolder()) || toast.error(t.compGameInstall.folderFailed)}
              variant="outline"
              size="sm"
              className="px-2.5"
              aria-label={t.compGameInstall.folder}
              title={t.compGameInstall.folder}
            >
              <FolderOpen size={14} />
            </Button>
            <Button onClick={repair} variant="outline" size="sm" className="flex-1 text-xs">
              <ShieldCheck size={14} className="mr-1" /> {t.compGameInstall.verify}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="flex-1 text-xs text-red-700 dark:text-red-400 border-red-500/30">
                  <Trash2 size={14} className="mr-1" /> {t.compGameInstall.uninstall}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t.compGameInstall.uninstallTitle.replace("{title}", title)}</AlertDialogTitle>
                  <AlertDialogDescription>{t.compGameInstall.uninstallDesc}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t.compGameInstall.cancel}</AlertDialogCancel>
                  <AlertDialogAction onClick={uninstall}>{t.compGameInstall.uninstall}</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </>
      )}
    </div>
  );
}
