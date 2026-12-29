import { DISCORD_URL } from "./links";

/**
 * Whether the studio's Discord invite still opens the server. Invites expire
 * or lose their name without anyone here noticing, and then every "join"
 * button on the site leads to an error page. Only a clear "unknown invite"
 * counts as broken: when Discord can't be asked, people are sent there anyway.
 */
export async function discordInviteWorks(): Promise<boolean> {
  const code = DISCORD_URL.split("/").pop();
  try {
    const res = await fetch(`https://discord.com/api/v10/invites/${code}`, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(3000),
    });
    return res.status !== 404;
  } catch {
    return true;
  }
}
