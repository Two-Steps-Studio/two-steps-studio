// Level from XP, the same curve the bot and the profile pages use:
// level n starts at (n / 0.1)^2 XP, and nothing below 100 XP.
export function levelFromXp(xp: number) {
  const safe = Math.max(0, xp || 0);
  const level = safe < 100 ? 0 : Math.floor(0.1 * Math.sqrt(safe));
  const start = (level / 0.1) ** 2;
  const next = ((level + 1) / 0.1) ** 2;
  // profiles.level can run ahead of xp; progress always comes from xp.
  const progress = safe >= start ? (safe - start) / (next - start) : safe / next;
  return { level, nextLevelXp: next, progress: Math.min(1, Math.max(0, progress)) };
}
