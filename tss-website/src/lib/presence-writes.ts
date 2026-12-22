// Every open page pings once a minute, but the database needs far less:
// "online now" looks at the last 5 minutes of site_sessions, and the 24 h
// chart counts distinct sessions per 15 minutes of site_presence. This
// remembers what each session already wrote (one container, see
// shared-cache.ts) so a ping only writes what is missing.
const SESSION_EVERY_MS = 2.5 * 60_000;
const BUCKET_MS = 15 * 60_000;
const MAX_SESSIONS = 10_000;

const written = new Map<string, { sessionAt: number; bucket: number }>();

/** What this ping still has to write. Call `done` for each write that worked. */
export function presenceWrites(sessionId: string, userId: string | null, now: number) {
  // Signing in or out is a new key, so the change is written at once.
  const key = `${sessionId}:${userId ?? ""}`;
  const last = written.get(key) ?? { sessionAt: 0, bucket: -1 };
  const bucket = Math.floor(now / BUCKET_MS);
  return {
    session: now - last.sessionAt >= SESSION_EVERY_MS,
    presence: bucket !== last.bucket,
    done(wrote: { session: boolean; presence: boolean }) {
      if (!written.has(key) && written.size >= MAX_SESSIONS) written.delete(written.keys().next().value!);
      written.set(key, {
        sessionAt: wrote.session ? now : last.sessionAt,
        bucket: wrote.presence ? bucket : last.bucket,
      });
    },
  };
}
