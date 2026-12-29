"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Edit,
  Trash2,
  Search,
  Filter,
  Gamepad2,
  Eye,
  Download,
  Calendar,
  Upload,
  X,
  Shield
} from "lucide-react";
import { askConfirm } from "@/components/ui/confirm";
import { toast } from "sonner";
import { useLanguage } from "@/hooks/use-translation";
import type { Game, GameCategory, GameStatus } from "@/types/games-records";

const CATEGORIES: GameCategory[] = ['action', 'adventure', 'rpg', 'strategy', 'simulation', 'sports', 'racing', 'puzzle', 'horror', 'indie', 'other'];

const STATUS_COLORS: Record<GameStatus, string> = {
  draft: 'bg-gray-500/20 text-[var(--text)]',
  published: 'bg-green-500/20 text-green-800 dark:text-green-300',
  archived: 'bg-red-500/20 text-red-800 dark:text-red-300',
  coming_soon: 'bg-yellow-500/20 text-yellow-900 dark:text-yellow-300',
};

export default function GamesAdminPage() {
  const { t } = useLanguage();
  const CATEGORY_LABELS: Record<GameCategory, string> = {
    action: t.devGamesAdmin.categories.action,
    adventure: t.devGamesAdmin.categories.adventure,
    rpg: t.devGamesAdmin.categories.rpg,
    strategy: t.devGamesAdmin.categories.strategy,
    simulation: t.devGamesAdmin.categories.simulation,
    sports: t.devGamesAdmin.categories.sports,
    racing: t.devGamesAdmin.categories.racing,
    puzzle: t.devGamesAdmin.categories.puzzle,
    horror: t.devGamesAdmin.categories.horror,
    indie: t.devGamesAdmin.categories.indie,
    other: t.devGamesAdmin.categories.other,
  };
  const STATUS_LABELS: Record<GameStatus, string> = {
    draft: t.devGamesAdmin.statuses.draft,
    published: t.devGamesAdmin.statuses.published,
    archived: t.devGamesAdmin.statuses.archived,
    coming_soon: t.devGamesAdmin.statuses.coming_soon,
  };
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<GameCategory | "all">("all");
  const [selectedStatus, setSelectedStatus] = useState<GameStatus | "all">("all");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkedAdmin, setCheckedAdmin] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/admin/auth");
        const data = await res.json();
        setIsAdmin(data.isAdmin || false);
      } catch (error) {
        console.error("Failed to check admin status:", error);
      } finally {
        setCheckedAdmin(true);
      }
    })();
  }, []);

  const fetchGames = async (): Promise<Game[]> => {
    try {
      const res = await fetch("/api/games");
      const data = await res.json();
      setGames(data.data || []);
      return data.data || [];
    } catch (error) {
      console.error("Błąd pobierania gier:", error);
      toast.error(t.devGamesAdmin.errors.loadFailed);
      return [];
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    // ?edit=<id> from /admin/pages opens that game right away.
    const wanted = Number(new URLSearchParams(window.location.search).get("edit"));
    fetchGames().then((list) => setEditingGame(list.find((g) => g.id === wanted) ?? null));
  }, [isAdmin]);


  const handleDelete = async (id: number) => {
    if (!(await askConfirm({ title: t.devGamesAdmin.confirmDelete, action: t.devCrudCommon.delete, destructive: true }))) return;

    try {
      const res = await fetch(`/api/games?id=${id}`, { method: "DELETE" });
      const data = await res.json();

      if (data.success) {
        toast.success(t.devGamesAdmin.gameDeleted);
        fetchGames();
      } else {
        toast.error(data.error || t.devCrudCommon.errorDeleting);
      }
    } catch (error) {
      console.error("Błąd usuwania gry:", error);
      toast.error(t.devCrudCommon.errorDeletingGeneric);
    }
  };

  const filteredGames = games.filter((game) => {
    const matchesSearch =
      searchQuery === "" ||
      game.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      game.developer?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory =
      selectedCategory === "all" || game.category === selectedCategory;

    const matchesStatus =
      selectedStatus === "all" || game.status === selectedStatus;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  if (checkedAdmin && !isAdmin) {
    return (
      <Card className="max-w-md mx-auto mt-20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5" />
            {t.devCrudCommon.noAccess}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            {t.devCrudCommon.noAccessDescription}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-black dark:text-white font-[family-name:var(--font-space)]">
            {t.devGamesAdmin.title}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t.devGamesAdmin.subtitle}
          </p>
        </div>
        <Button
          onClick={() => setShowCreateModal(true)}
          className="bg-[var(--color-games)] text-white hover:bg-[var(--color-games)]/80"
        >
          <Plus size={16} className="mr-2" />
          {t.devGamesAdmin.addGame}
        </Button>
      </div>

      {/* Filters */}
      <Card className="rounded-2xl border-[var(--border-color)]">
        <CardContent className="p-6">
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" size={20} />
              <Input
                aria-label={t.devGamesAdmin.searchPlaceholder}
                placeholder={t.devGamesAdmin.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-12"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Filter size={16} />
                <span>{t.devGamesAdmin.categoryLabel}</span>
              </div>
              <Button
                variant={selectedCategory === "all" ? "default" : "outline"}
                onClick={() => setSelectedCategory("all")}
                size="sm"
              >
                {t.devCrudCommon.all}
              </Button>
              {CATEGORIES.map((category) => (
                <Button
                  key={category}
                  variant={selectedCategory === category ? "default" : "outline"}
                  onClick={() => setSelectedCategory(category)}
                  size="sm"
                >
                  {CATEGORY_LABELS[category]}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Filter size={16} />
                <span>{t.devGamesAdmin.statusLabel}</span>
              </div>
              <Button
                variant={selectedStatus === "all" ? "default" : "outline"}
                onClick={() => setSelectedStatus("all")}
                size="sm"
              >
                {t.devCrudCommon.all}
              </Button>
              {(Object.keys(STATUS_LABELS) as GameStatus[]).map((status) => (
                <Button
                  key={status}
                  variant={selectedStatus === status ? "default" : "outline"}
                  onClick={() => setSelectedStatus(status)}
                  size="sm"
                >
                  {STATUS_LABELS[status]}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Games List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="rounded-2xl animate-pulse h-48" />
          ))}
        </div>
      ) : filteredGames.length === 0 ? (
        <Card className="rounded-2xl">
          <CardContent className="p-12 text-center">
            <Gamepad2 className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-lg font-semibold mb-2">{t.devGamesAdmin.noGames}</h3>
            <p className="text-muted-foreground">
              {searchQuery || selectedCategory !== "all" || selectedStatus !== "all"
                ? t.devCrudCommon.noResultsFiltered
                : t.devGamesAdmin.noGamesInDb}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGames.map((game) => (
            <Card key={game.id} className="rounded-2xl border-[var(--border-color)] hover:border-[var(--color-games)]/50 transition-all">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base font-semibold line-clamp-1">
                    {game.title}
                  </CardTitle>
                  {game.status && (
                    <Badge className={`text-xs ${STATUS_COLORS[game.status]}`}>
                      {STATUS_LABELS[game.status]}
                    </Badge>
                  )}
                </div>
                {game.developer && (
                  <p className="text-sm text-muted-foreground">{game.developer}</p>
                )}
              </CardHeader>

              <CardContent className="space-y-3">
                {game.short_description && (
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    {game.short_description}
                  </p>
                )}

                {game.category && (
                  <Badge variant="outline" className="text-xs">
                    {CATEGORY_LABELS[game.category]}
                  </Badge>
                )}

                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Eye size={12} />
                    <span>{game.views || 0}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Download size={12} />
                    <span>{game.downloads || 0}</span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => setEditingGame(game)}
                  >
                    <Edit size={14} className="mr-1" />
                    {t.devCrudCommon.edit}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 text-red-500 hover:text-red-600"
                    onClick={() => handleDelete(game.id!)}
                  >
                    <Trash2 size={14} className="mr-1" />
                    {t.devCrudCommon.delete}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      {(showCreateModal || editingGame) && (
        <GameFormModal
          game={editingGame}
          onClose={() => {
            setShowCreateModal(false);
            setEditingGame(null);
          }}
          onSave={() => {
            setShowCreateModal(false);
            setEditingGame(null);
            fetchGames();
          }}
        />
      )}
    </div>
  );
}

// Game Form Modal Component
function GameFormModal({ game, onClose, onSave }: { game: Game | null; onClose: () => void; onSave: () => void }) {
  const { t } = useLanguage();
  const CATEGORY_LABELS: Record<GameCategory, string> = {
    action: t.devGamesAdmin.categories.action,
    adventure: t.devGamesAdmin.categories.adventure,
    rpg: t.devGamesAdmin.categories.rpg,
    strategy: t.devGamesAdmin.categories.strategy,
    simulation: t.devGamesAdmin.categories.simulation,
    sports: t.devGamesAdmin.categories.sports,
    racing: t.devGamesAdmin.categories.racing,
    puzzle: t.devGamesAdmin.categories.puzzle,
    horror: t.devGamesAdmin.categories.horror,
    indie: t.devGamesAdmin.categories.indie,
    other: t.devGamesAdmin.categories.other,
  };
  const STATUS_LABELS: Record<GameStatus, string> = {
    draft: t.devGamesAdmin.statuses.draft,
    published: t.devGamesAdmin.statuses.published,
    archived: t.devGamesAdmin.statuses.archived,
    coming_soon: t.devGamesAdmin.statuses.coming_soon,
  };
  const [formData, setFormData] = useState({
    title: game?.title || "",
    short_description: game?.short_description || "",
    full_description: game?.full_description || "",
    version: game?.version || "",
    developer: game?.developer || "",
    publisher: game?.publisher || "",
    release_date: game?.release_date || "",
    category: game?.category || "indie" as GameCategory,
    genres: game?.genres?.join(", ") || "",
    tags: game?.tags?.join(", ") || "",
    thumbnail_url: game?.thumbnail_url || "",
    banner_url: game?.banner_url || "",
    download_url: game?.download_url || "",
    steam_url: game?.steam_url || "",
    itch_url: game?.itch_url || "",
    epic_url: game?.epic_url || "",
    changelog: game?.changelog || "",
    status: game?.status || "published" as GameStatus,
    visibility: game?.visibility || "public" as "public" | "private" | "unlisted",
    featured: game?.featured || false,
  });

  const [uploading, setUploading] = useState(false);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  // For a brand-new game there's no DB row yet when an image is picked --
  // uploads used to go under a literal "temp" storage path that no game
  // row ever pointed back to (same bug already fixed on the music admin
  // page). Create a minimal draft row on first upload and reuse its id for
  // every subsequent upload/save in this modal session. draftCreationRef
  // shares the in-flight creation promise so a thumbnail+banner upload
  // picked in quick succession can't each create their own draft row.
  const [draftId, setDraftId] = useState<number | null>(game?.id ?? null);
  const draftCreationRef = useRef<Promise<number | null> | null>(null);

  const ensureDraftId = async (): Promise<number | null> => {
    if (draftId) return draftId;
    if (draftCreationRef.current) return draftCreationRef.current;

    const promise = (async (): Promise<number | null> => {
      if (!formData.title.trim()) {
        toast.error(t.devGamesAdmin.errors.titleRequired);
        return null;
      }
      const draftRes = await fetch('/api/games', {
        method: 'POST',
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: formData.title.trim(), status: 'draft', visibility: 'private' }),
      });
      const draftData = await draftRes.json();
      if (!draftRes.ok || !draftData.success) {
        toast.error(draftData.error || t.devCrudCommon.errorSaving);
        return null;
      }
      const id = draftData.data.id as number;
      setDraftId(id);
      return id;
    })();

    draftCreationRef.current = promise;
    try {
      return await promise;
    } finally {
      draftCreationRef.current = null;
    }
  };

  const handleImageUpload = async (file: File, type: 'thumbnail' | 'banner') => {
    if (!file) return;

    setUploading(true);
    try {
      const gameId = await ensureDraftId();
      if (!gameId) {
        setUploading(false);
        return;
      }

      const uploadFormData = new FormData();
      uploadFormData.append('file', file);
      uploadFormData.append('type', type);
      uploadFormData.append('gameId', String(gameId));

      const res = await fetch('/api/upload/games', {
        method: 'POST',
        body: uploadFormData,
      });

      const data = await res.json();

      if (data.success) {
        if (type === 'thumbnail') {
          setFormData({ ...formData, thumbnail_url: data.data.publicUrl });
        } else {
          setFormData({ ...formData, banner_url: data.data.publicUrl });
        }
        toast.success(t.devGamesAdmin.imageUploaded);
      } else {
        toast.error(data.error || t.devCrudCommon.errorUploading);
      }
    } catch (error) {
      console.error('Upload error:', error);
      toast.error(t.devCrudCommon.errorUploadingGeneric);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validation
    if (!formData.title.trim()) {
      toast.error(t.devGamesAdmin.errors.titleRequired);
      return;
    }

    const payload: any = {
      ...formData,
      genres: formData.genres.split(",").map(g => g.trim()).filter(Boolean),
      tags: formData.tags.split(",").map(t => t.trim()).filter(Boolean),
    };

    try {
      const url = "/api/games";
      const method = draftId ? "PUT" : "POST";

      if (draftId) {
        payload.id = draftId;
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || `${t.devCrudCommon.httpError}: ${res.status}`);
        return;
      }

      if (data.success) {
        toast.success(draftId ? t.devGamesAdmin.gameUpdated : t.devGamesAdmin.gameCreated);
        onSave();
      } else {
        toast.error(data.error || t.devCrudCommon.errorSaving);
      }
    } catch (error) {
      console.error("Błąd zapisu:", error);
      toast.error(t.devCrudCommon.errorSavingGeneric);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <Card className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl">
        <CardHeader>
          <CardTitle>{game ? t.devGamesAdmin.editGame : t.devGamesAdmin.addNewGame}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="f-title" className="text-sm font-medium">{t.devGamesAdmin.fields.title} *</label>
              <Input
                id="f-title"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
              />
            </div>

            <div>
              <label htmlFor="f-short_description" className="text-sm font-medium">{t.devGamesAdmin.fields.shortDescription}</label>
              <Input
                id="f-short_description"
                value={formData.short_description}
                onChange={(e) => setFormData({ ...formData, short_description: e.target.value })}
              />
            </div>

            <div>
              <label htmlFor="f-full_description" className="text-sm font-medium">{t.devGamesAdmin.fields.fullDescription}</label>
              <textarea
                id="f-full_description"
                className="w-full min-h-[100px] px-3 py-2 rounded-lg border border-input bg-background"
                value={formData.full_description}
                onChange={(e) => setFormData({ ...formData, full_description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="f-version" className="text-sm font-medium">{t.devGamesAdmin.fields.version}</label>
                <Input
                  id="f-version"
                  value={formData.version}
                  onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="f-release_date" className="text-sm font-medium">{t.devGamesAdmin.fields.releaseDate}</label>
                <Input
                  id="f-release_date"
                  type="date"
                  value={formData.release_date}
                  onChange={(e) => setFormData({ ...formData, release_date: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="f-developer" className="text-sm font-medium">{t.devGamesAdmin.fields.developer}</label>
                <Input
                  id="f-developer"
                  value={formData.developer}
                  onChange={(e) => setFormData({ ...formData, developer: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="f-publisher" className="text-sm font-medium">{t.devGamesAdmin.fields.publisher}</label>
                <Input
                  id="f-publisher"
                  value={formData.publisher}
                  onChange={(e) => setFormData({ ...formData, publisher: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label htmlFor="f-category" className="text-sm font-medium">{t.devGamesAdmin.fields.category}</label>
              <select
                id="f-category"
                className="w-full px-3 py-2 rounded-lg border border-input bg-background"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value as GameCategory })}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="f-genres" className="text-sm font-medium">{t.devCrudCommon.genresCommaSeparated}</label>
              <Input
                id="f-genres"
                placeholder={t.devGamesAdmin.genresPlaceholder}
                value={formData.genres}
                onChange={(e) => setFormData({ ...formData, genres: e.target.value })}
              />
            </div>

            <div>
              <label htmlFor="f-tags" className="text-sm font-medium">{t.devCrudCommon.tagsCommaSeparated}</label>
              <Input
                id="f-tags"
                placeholder={t.devGamesAdmin.tagsPlaceholder}
                value={formData.tags}
                onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
              />
            </div>

            <div>
              <label htmlFor="f-download_url" className="text-sm font-medium">{t.devGamesAdmin.fields.downloadLink}</label>
              <Input
                id="f-download_url"
                type="url"
                value={formData.download_url}
                onChange={(e) => setFormData({ ...formData, download_url: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="f-steam_url" className="text-sm font-medium">{t.devGamesAdmin.fields.steamLink}</label>
                <Input
                  id="f-steam_url"
                  type="url"
                  placeholder="https://store.steampowered.com/app/..."
                  value={formData.steam_url}
                  onChange={(e) => setFormData({ ...formData, steam_url: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="f-itch_url" className="text-sm font-medium">{t.devGamesAdmin.fields.itchLink}</label>
                <Input
                  id="f-itch_url"
                  type="url"
                  placeholder="https://....itch.io/..."
                  value={formData.itch_url}
                  onChange={(e) => setFormData({ ...formData, itch_url: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="f-epic_url" className="text-sm font-medium">{t.devGamesAdmin.fields.epicLink}</label>
                <Input
                  id="f-epic_url"
                  type="url"
                  placeholder="https://store.epicgames.com/..."
                  value={formData.epic_url}
                  onChange={(e) => setFormData({ ...formData, epic_url: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-4">
              <p className="text-sm font-medium">{t.devGamesAdmin.imagesLabel}</p>

              {/* Thumbnail Upload */}
              <div className="space-y-2">
                <label htmlFor="f-file-1" className="text-xs text-muted-foreground">
                  {t.devGamesAdmin.thumbnailHint}
                </label>
                <div className="flex gap-2">
                  <Input
                    id="f-file-1"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) setThumbnailFile(file);
                    }}
                    className="flex-1"
                    disabled={uploading}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => thumbnailFile && handleImageUpload(thumbnailFile, 'thumbnail')}
                    disabled={!thumbnailFile || uploading}
                  >
                    <Upload size={16} className="mr-1" />
                    {uploading ? t.devCrudCommon.uploading : t.devCrudCommon.upload}
                  </Button>
                </div>
                {formData.thumbnail_url && (
                  <div className="relative w-20 aspect-[2/3] rounded-lg overflow-hidden border border-[var(--border-color)]">
                    <img src={formData.thumbnail_url} alt="Thumbnail" className="w-full h-full object-cover" />
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="absolute top-1 right-1 h-6 w-6 p-0"
                      onClick={() => setFormData({ ...formData, thumbnail_url: '' })}
                    >
                      <X size={12} />
                    </Button>
                  </div>
                )}
              </div>

              {/* Banner Upload */}
              <div className="space-y-2">
                <label htmlFor="f-file-2" className="text-xs text-muted-foreground">{t.devGamesAdmin.fields.banner}</label>
                <div className="flex gap-2">
                  <Input
                    id="f-file-2"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) setBannerFile(file);
                    }}
                    className="flex-1"
                    disabled={uploading}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => bannerFile && handleImageUpload(bannerFile, 'banner')}
                    disabled={!bannerFile || uploading}
                  >
                    <Upload size={16} className="mr-1" />
                    {uploading ? t.devCrudCommon.uploading : t.devCrudCommon.upload}
                  </Button>
                </div>
                {formData.banner_url && (
                  <div className="relative w-full h-32 rounded-lg overflow-hidden border border-[var(--border-color)]">
                    <img src={formData.banner_url} alt="Banner" className="w-full h-full object-cover" />
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="absolute top-1 right-1 h-6 w-6 p-0"
                      onClick={() => setFormData({ ...formData, banner_url: '' })}
                    >
                      <X size={12} />
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="f-changelog" className="text-sm font-medium">{t.devGamesAdmin.fields.changelog}</label>
              <textarea
                id="f-changelog"
                className="w-full min-h-[100px] px-3 py-2 rounded-lg border border-input bg-background"
                value={formData.changelog}
                onChange={(e) => setFormData({ ...formData, changelog: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label htmlFor="f-status" className="text-sm font-medium">{t.devCrudCommon.status}</label>
                <select
                  id="f-status"
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background"
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as GameStatus })}
                >
                  {(Object.keys(STATUS_LABELS) as GameStatus[]).map((status) => (
                    <option key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="f-visibility" className="text-sm font-medium">{t.devCrudCommon.visibility}</label>
                <select
                  id="f-visibility"
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background"
                  value={formData.visibility}
                  onChange={(e) => setFormData({ ...formData, visibility: e.target.value as any })}
                >
                  <option value="private">{t.devCrudCommon.visibilityPrivate}</option>
                  <option value="public">{t.devCrudCommon.visibilityPublic}</option>
                  <option value="unlisted">{t.devCrudCommon.visibilityUnlisted}</option>
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={formData.featured}
                    onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
                    className="rounded"
                  />
                  {t.devCrudCommon.featured}
                </label>
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-4">
              <Button type="button" variant="outline" onClick={onClose}>
                {t.devCrudCommon.cancel}
              </Button>
              <Button type="submit" className="bg-[var(--color-games)] text-white hover:bg-[var(--color-games)]/80">
                {game ? t.devCrudCommon.saveChanges : t.devGamesAdmin.createGame}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
