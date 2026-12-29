export interface Config {
  port: number;
  dataDir: string;
  webDir: string;
  /** Public address, no trailing slash. */
  url: string;
  maxFile: number;
  /** Uploads stop when the disk has less than this left. */
  keepFree: number;
  discord: { id: string; secret: string };
  supabase: { url: string; key: string };
  /** Local development only: signs everyone in as this name. */
  devUser: string;
}

const GB = 1024 ** 3;

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const devUser = env.NODE_ENV === "production" ? "" : env.MAGAZYN_DEV_USER ?? "";
  const need = (name: string) => {
    const value = env[name] ?? "";
    if (!value && !devUser) throw new Error(`Brakuje ustawienia ${name} (README.md)`);
    return value;
  };
  const number = (name: string, fallback: number) => {
    const value = Number(env[name] || fallback);
    if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} musi być liczbą większą od zera`);
    return value;
  };
  return {
    port: number("PORT", 3020),
    dataDir: env.DATA_DIR || "data",
    webDir: env.WEB_DIR || "dist",
    url: (env.MAGAZYN_URL || "http://localhost:3020").replace(/\/+$/, ""),
    maxFile: number("MAX_FILE_GB", 4) * GB,
    keepFree: number("KEEP_FREE_GB", 20) * GB,
    discord: { id: need("DISCORD_CLIENT_ID"), secret: need("DISCORD_CLIENT_SECRET") },
    supabase: { url: need("SUPABASE_URL").replace(/\/+$/, ""), key: need("SUPABASE_SERVICE_ROLE_KEY") },
    devUser,
  };
}
