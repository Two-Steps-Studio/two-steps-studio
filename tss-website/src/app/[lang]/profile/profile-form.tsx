"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, User, Image as ImageIcon, Save, Check, Frame, Palette } from "lucide-react";
import { useRouter } from "@/lib/locale-navigation";
import Link from "@/components/locale-link";
import NextImage from "next/image";
import AvatarFrame from "@/components/AvatarFrame";
import AvatarCropper from "@/components/AvatarCropper";
import { useLanguage } from "@/hooks/use-translation";
import { toast } from "sonner";

interface OwnedItem {
  id: string;
  name: string;
  value: string;
}

// Same 19 backgrounds the Discord bot's profile card can draw (see
// tss-dc-bot/assets/discord/backgrounds and profileGenerator.js's
// availableBackgrounds) - mirrored under tss-website/public/assets/discord/
// backgrounds/ so a filename picked here renders identically on both.

export default function ProfileForm({
  user,
  discordId,   // ← Zawsze provider_id z Discorda
  profile,
  onUpdated,
}: {
  user: any;
  discordId: string;
  profile: any;
  onUpdated?: (p: { username?: string; avatar_url?: string; background?: string; equipped_frame?: string | null; equipped_nick_color?: string | null }) => void;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState(profile?.username || "");
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || "");
  const [background, setBackground] = useState(profile?.background && profile.background !== "default" ? profile.background : "Two Steps Studio");
  const [equippedFrame, setEquippedFrame] = useState<string | null>(profile?.equipped_frame ?? null);
  const [equippedNickColor, setEquippedNickColor] = useState<string | null>(profile?.equipped_nick_color ?? null);
  const [ownedFrames, setOwnedFrames] = useState<OwnedItem[]>([]);
  const [ownedNickColors, setOwnedNickColors] = useState<OwnedItem[]>([]);
  const [ownedBackgrounds, setOwnedBackgrounds] = useState<OwnedItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [saveErrorMsg, setSaveErrorMsg] = useState("");
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);

  // What this user has actually bought in /profile/cosmetics - only owned frames/nick
  // colors are selectable here, same restriction the purchase_shop_item RPC
  // enforces server-side.
  useEffect(() => {
    if (!supabase || !discordId) return;
    supabase
      .from("user_inventory")
      .select("shop_items(id, category, name, value)")
      .eq("user_id", discordId)
      .then(({ data }) => {
        const frames: OwnedItem[] = [];
        const colors: OwnedItem[] = [];
        const backgrounds: OwnedItem[] = [];
        for (const row of (data as any[]) || []) {
          const item = row.shop_items;
          if (!item) continue;
          if (item.category === "frame") frames.push(item);
          else if (item.category === "nick_color") colors.push(item);
          else if (item.category === "background") backgrounds.push(item);
        }
        setOwnedFrames(frames);
        setOwnedNickColors(colors);
        setOwnedBackgrounds(backgrounds);
      });
  }, [discordId]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setLoading(true);
    setSaveErrorMsg("");

    // ── KLUCZ: używamy discordId zamiast user.id ──
    // money/pln_balance are NEVER included here - they used to be re-sent
    // from `balance`/`money` React state (read once at page load) on every
    // profile save, which (a) let a tampered client request overwrite its
    // own real-money balance directly, and (b) even untampered, clobbered
    // any legitimate concurrent balance change (e.g. a bot reward) with a
    // stale value. Those columns are only ever written server-side via the
    // atomic RPCs in tss-dc-bot/db/atomic_mutations.sql.
    const { error } = await supabase
      .from("profiles")
      .upsert({
        id: discordId,
        username,
        avatar_url: avatarUrl,
        background,
        equipped_frame: equippedFrame,
        equipped_nick_color: equippedNickColor,
        updated_at: new Date().toISOString(),
      });

    setLoading(false);
    if (!error) {
      onUpdated?.({ username, avatar_url: avatarUrl, background, equipped_frame: equippedFrame, equipped_nick_color: equippedNickColor });
      toast.success(t.profileForm.saved);
      router.refresh();
    } else {
      // Was silently swallowed before - a blocked write (e.g. an RLS policy
      // rejecting the upsert) looked identical to a successful save with no
      // feedback at all. Surface it like uploadAvatarFile already does.
      //
      // Logged as separate primitives, not the raw error object: a native
      // Error/AbortError (e.g. from the supabase-js auth lock being stolen
      // by a concurrent request) has non-enumerable message/name/stack, so
      // `console.error(label, error)` prints it as "{}" in the browser
      // console - useless for diagnosing which failure actually happened.
      console.error("[ProfileForm] upsert failed:", {
        name: (error as any)?.name,
        message: error.message,
        code: (error as any)?.code,
        details: (error as any)?.details,
        hint: (error as any)?.hint,
      });
      // The details are in the log above; a database message is not for visitors.
      setSaveErrorMsg(t.profileForm.genericSaveError);
    }
  };

  // Raw <input type="file"> just hands the picked file to the cropper -
  // the actual upload only happens once the user confirms a crop.
  const onFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingCropFile(file);
    e.target.value = ""; // allow re-picking the exact same file later
  };

  const handleCropped = (blob: Blob) => {
    setPendingCropFile(null);
    uploadAvatarFile(new File([blob], "avatar.jpg", { type: "image/jpeg" }));
  };

  const uploadAvatarFile = async (file: File) => {
    if (!supabase) return;
    setUploading(true);
    setErrorMsg("");

    try {
      await fetch("/api/avatars/ensure", { method: "POST" });
    } catch {}

    const fd = new FormData();
    fd.append("file", file);
    fd.append("userId", discordId);  // ← discordId zamiast user.id
    fd.append("username", username);

    try {
      // Try to use API route first (which handles permissions)
      const res = await fetch("/api/avatars/upload", { method: "POST", body: fd });
      const json = await res.json();

      if (res.status === 400 && json.code === "invalid_file") {
        // Wrong file type: retrying it through the direct upload makes no sense.
        setErrorMsg(t.profileForm.invalidFile);
      } else if (!res.ok) {
        // Fallback to direct upload (bucket is now private)
        // Never use the original filename as (part of) the storage key:
        // Supabase Storage rejects characters like `~` and `[`/`]`, which
        // show up in filenames straight from phone/TikTok/etc. downloads
        // (e.g. "...~tplv-tiktokx-cropcenter_1080_1080.jpeg") and made
        // every such upload fail with "Invalid key: ...".
        const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const filePath = `${discordId}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(filePath, file, { upsert: true });

        if (uploadError) {
          // Raw API/storage messages are Polish-only or technical: log them, show ours.
          console.error("[avatar upload]", json.error, uploadError);
          setErrorMsg(t.profileForm.genericUploadError);
        } else {
          // The "avatars" bucket is public (see api/avatars/ensure/route.ts,
          // always called right before this upload) - a signed URL here
          // used to be stored straight into profiles.avatar_url, which
          // expired after 1 hour and left the avatar permanently broken.
          // getPublicUrl() never expires, matching the bucket's actual mode.
          const { data: urlData } = supabase.storage
            .from("avatars")
            .getPublicUrl(filePath);

          if (urlData && urlData.publicUrl) {
            setAvatarUrl(urlData.publicUrl);

            // See handleUpdate above - money/pln_balance must never be
            // written from the client.
            await supabase.from("profiles").upsert({
              id: discordId,
              username,
              avatar_url: urlData.publicUrl,
              background,
              equipped_frame: equippedFrame,
              equipped_nick_color: equippedNickColor,
              updated_at: new Date().toISOString(),
            });

            onUpdated?.({ username, avatar_url: urlData.publicUrl, background, equipped_frame: equippedFrame, equipped_nick_color: equippedNickColor });
            window.dispatchEvent(new CustomEvent("profile:updated", { detail: { avatar_url: urlData.publicUrl, username } }));
            router.refresh();
          } else {
            throw new Error("Failed to get public URL");
          }
        }
      } else {
        const url = json.url as string;
        setAvatarUrl(url);
        onUpdated?.({ username, avatar_url: url });
        window.dispatchEvent(new CustomEvent("profile:updated", { detail: { avatar_url: url, username } }));
        router.refresh();
      }
    } catch (err: any) {
      setErrorMsg(t.profileForm.connectionUploadError);
    }

    setUploading(false);
  };

  return (
    <Card className="group relative flex flex-col overflow-hidden rounded-2xl bg-[var(--bg)] border border-[var(--border-color)] backdrop-blur-xl shadow-xl">

      <CardHeader className="relative z-10 border-b border-[var(--border-color)] pb-6">
        <CardTitle className="font-[family-name:var(--font-space)] text-xl flex items-center gap-2">
          <User className="text-ocean-ink" /> {t.profileForm.editProfile}
        </CardTitle>
      </CardHeader>

      <CardContent className="relative z-10 pt-6">
        <form onSubmit={handleUpdate} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 space-y-2">
              <Label htmlFor="username" className="text-[var(--text)] ml-1 font-[family-name:var(--font-outfit)] flex items-center gap-2">
                <User size={14} /> {t.profileForm.usernameLabel}
              </Label>
              <Input
                id="username"
                required
                maxLength={50}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="rounded-2xl border-[var(--border-color)] bg-[var(--card-bg)] text-[var(--text)] placeholder:text-zinc-500 focus:border-[var(--color-general)] focus:ring-[var(--color-general)]/20 transition-all duration-300 h-12"
                placeholder={t.profileForm.usernamePlaceholder}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="avatarFile" className="text-[var(--text)] ml-1 font-[family-name:var(--font-outfit)] flex items-center gap-2">
                <ImageIcon size={14} /> {t.profileForm.uploadFileLabel}
              </Label>
              <Input
                id="avatarFile"
                type="file"
                accept="image/*"
                onChange={onFileSelected}
                className="rounded-2xl border-[var(--border-color)] bg-[var(--card-bg)] text-[var(--text)] file:text-[var(--text)] file:bg-[var(--color-general)] file:border-0 file:rounded-xl file:px-4 file:py-2 h-12"
              />
              <p className="text-xs text-[var(--text)] font-[family-name:var(--font-outfit)]">
                {uploading ? t.profileForm.uploading : t.profileForm.supportedFormats}
              </p>
              {errorMsg && <p className="text-xs text-red-500 font-[family-name:var(--font-outfit)]">{errorMsg}</p>}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-[var(--text)] ml-1 font-[family-name:var(--font-outfit)] flex items-center gap-2">
              <ImageIcon size={14} /> {t.profileForm.backgroundLabel}
            </Label>
            {/* "Two Steps Studio" stays free/always-selectable (the shared
                default both the bot and website fall back to) - every other
                background is now a shop_items purchase, same restriction as
                frames/nick colors. */}
            {ownedBackgrounds.length === 0 && (
              <p className="text-xs text-[var(--text)] opacity-60 font-[family-name:var(--font-outfit)]">
                {t.profileForm.noBackgroundsOwnedPrefix}<Link href="/profile/cosmetics" className="text-ocean-ink underline">{t.profileForm.visitShop}</Link>.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {["Two Steps Studio", ...ownedBackgrounds.map((b) => b.value)].map((bg) => (
                <button
                  key={bg}
                  type="button"
                  aria-pressed={background === bg}
                  onClick={() => setBackground(bg)}
                  title={bg}
                  className={`relative w-24 aspect-[2/1] rounded-xl overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                    background === bg
                      ? "border-[var(--color-general)] ring-2 ring-[var(--color-general)]/40"
                      : "border-[var(--border-color)] opacity-70 hover:opacity-100"
                  }`}
                >
                  <NextImage
                    src={`/assets/discord/backgrounds/${encodeURIComponent(bg)}.png`}
                    alt={bg}
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                  {background === bg && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                      <Check size={18} className="text-[var(--text)] drop-shadow" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-[var(--text)] ml-1 font-[family-name:var(--font-outfit)] flex items-center gap-2">
              <Frame size={14} /> {t.profileForm.frameLabel}
            </Label>
            {ownedFrames.length === 0 ? (
              <p className="text-xs text-[var(--text)] opacity-60 font-[family-name:var(--font-outfit)]">
                {t.profileForm.noFramesOwnedPrefix}<Link href="/profile/cosmetics" className="text-ocean-ink underline">{t.profileForm.visitShop}</Link>.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={equippedFrame === null}
                  onClick={() => setEquippedFrame(null)}
                  className={`h-12 w-12 rounded-full border-2 flex items-center justify-center text-[0.625rem] font-bold shrink-0 cursor-pointer ${
                    equippedFrame === null
                      ? "border-[var(--color-general)] ring-2 ring-[var(--color-general)]/40"
                      : "border-[var(--border-color)] opacity-70 hover:opacity-100"
                  }`}
                  title={t.profileForm.noFrame}
                >
                  {t.profileForm.noFrame}
                </button>
                {ownedFrames.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={equippedFrame === f.id}
                    onClick={() => setEquippedFrame(f.id)}
                    title={f.name}
                    className={`relative h-12 w-12 rounded-full shrink-0 cursor-pointer flex items-center justify-center transition-all ${
                      equippedFrame === f.id ? "ring-2 ring-offset-2 ring-offset-[var(--bg)] ring-[var(--color-general)]" : ""
                    }`}
                  >
                    <span className="h-8 w-8 rounded-full bg-[var(--bg)]" />
                    <AvatarFrame frameId={f.id} className="absolute -inset-0.5" />
                    {equippedFrame === f.id && <Check size={14} className="absolute text-[var(--text)] drop-shadow z-10" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-[var(--text)] ml-1 font-[family-name:var(--font-outfit)] flex items-center gap-2">
              <Palette size={14} /> {t.profileForm.nickColorLabel}
            </Label>
            {ownedNickColors.length === 0 ? (
              <p className="text-xs text-[var(--text)] opacity-60 font-[family-name:var(--font-outfit)]">
                {t.profileForm.noColorsOwnedPrefix}<Link href="/profile/cosmetics" className="text-ocean-ink underline">{t.profileForm.visitShop}</Link>.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={equippedNickColor === null}
                  onClick={() => setEquippedNickColor(null)}
                  className={`h-9 w-9 rounded-full border-2 bg-white flex items-center justify-center shrink-0 cursor-pointer ${
                    equippedNickColor === null
                      ? "border-[var(--color-general)] ring-2 ring-[var(--color-general)]/40"
                      : "border-[var(--border-color)] opacity-70 hover:opacity-100"
                  }`}
                  title={t.profileForm.defaultColor}
                />
                {ownedNickColors.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={equippedNickColor === c.id}
                    onClick={() => setEquippedNickColor(c.id)}
                    title={c.name}
                    className={`relative h-9 w-9 rounded-full border-2 shrink-0 cursor-pointer flex items-center justify-center ${
                      equippedNickColor === c.id ? "border-[var(--color-general)] ring-2 ring-[var(--color-general)]/40" : "border-[var(--border-color)]"
                    }`}
                    style={{ backgroundColor: c.value }}
                  >
                    {equippedNickColor === c.id && <Check size={14} className="text-[var(--text)] drop-shadow" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {saveErrorMsg && (
            <p className="text-sm text-red-500 font-[family-name:var(--font-outfit)] text-center md:text-right">{saveErrorMsg}</p>
          )}

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              disabled={loading || uploading}
              className="w-full md:w-auto px-8 rounded-2xl bg-[var(--color-general)] hover:bg-[var(--color-general)]/80 text-on-accent font-bold h-12 transition-colors"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t.profileForm.saving}
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  {t.profileForm.saveChanges}
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
      <AvatarCropper file={pendingCropFile} onCancel={() => setPendingCropFile(null)} onCropped={handleCropped} />
    </Card>
  );
}