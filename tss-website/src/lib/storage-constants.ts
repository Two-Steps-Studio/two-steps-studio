// Storage bucket names
export const STORAGE_BUCKETS = {
  GAMES_IMAGES: 'games-images',
  MUSIC_FILES: 'music-files',
  PODCAST_FILES: 'podcast-files',
  DEV_FILES: 'dev-files',
  GAME_BUILDS: 'game-builds', // private: game binaries/manifests, signed URLs only
} as const;

// Allowed file types
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const ALLOWED_AUDIO_TYPES = ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/flac', 'audio/m4a'];
export const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'];
export const ALLOWED_DEV_FILE_EXTENSIONS = ['.txt', '.md', '.json', '.yaml', '.yml', '.xml', '.csv', '.log', '.ini', '.config'];

// File size limits (in bytes)
export const FILE_SIZE_LIMITS = {
  IMAGE: 10 * 1024 * 1024, // 10MB
  AUDIO: 50 * 1024 * 1024, // 50MB
  VIDEO: 100 * 1024 * 1024, // 100MB
  DEV_FILE: 10 * 1024 * 1024, // 10MB per file
  DEV_PROJECT: 500 * 1024 * 1024, // 500MB per project
  GAME_BUILD_FILE: 100_000_000, // 100 MB per file of a build: Cloudflare Free and our Storage (tss-supabase) refuse more
} as const;

// File extension for an upload, taken from its (already allow-listed) MIME
// type rather than from the name the browser sent, so "cover.html" sent as
// image/png is still stored as .png.
const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/flac': 'flac',
  'audio/m4a': 'm4a',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

export function extensionForMime(mime: string): string {
  const ext = EXTENSION_BY_MIME[mime];
  if (!ext) throw new Error('Nieobsługiwany typ pliku');
  return ext;
}

// One storage path segment from a client-sent id (game/music/podcast id or
// "temp"): letters, digits, - and _ only, so "1/../other" can't step into
// another folder of the bucket.
export function storagePathSegment(id: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new Error('Nieprawidłowe ID');
  return id;
}
