"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useLanguage } from "@/hooks/use-translation";
import { supabase } from "@/lib/supabase";
import { SettingsSection } from "@/components/SettingsSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

// Account deletion for /settings: the user types a confirmation word, the
// API removes the profile, its data and the login (api/user/account).
export function DeleteAccountCard() {
  const { t } = useLanguage();
  const d = t.deleteAccount;
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const ready = confirm.trim().toUpperCase() === d.confirmWord;

  const handleDelete = async () => {
    if (!ready || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/user/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm }),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: "" }));
        toast.error(error === "balance_not_empty" ? d.errorBalance : d.errorGeneric);
        return;
      }
      await supabase?.auth.signOut().catch(() => {});
      toast.success(d.success);
      window.location.assign("/");
    } catch {
      toast.error(d.errorGeneric);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <SettingsSection title={d.title}>
      <div className="flex max-w-xl flex-col items-start gap-4">
        <p className="text-sm text-muted-foreground">{d.description}</p>
        <AlertDialog onOpenChange={(open) => !open && setConfirm("")}>
          <AlertDialogTrigger asChild>
            <Button variant="destructive">{d.button}</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{d.dialogTitle}</AlertDialogTitle>
              <AlertDialogDescription>{d.dialogDescription}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-2">
              <Label htmlFor="delete-account-confirm">{d.confirmLabel}</Label>
              <Input
                id="delete-account-confirm"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>{d.cancel}</AlertDialogCancel>
              <Button variant="destructive" disabled={!ready || deleting} onClick={handleDelete}>
                {deleting ? d.deleting : d.confirmButton}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </SettingsSection>
  );
}
