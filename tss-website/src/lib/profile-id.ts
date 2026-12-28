import type { User } from "@supabase/supabase-js";

/**
 * profiles.id of a signed-in user, on the server and in the browser. The
 * database computes the same in auth_profile_id().
 *
 * Discord accounts use their Discord id, everyone else their auth id. The
 * Discord id comes from user.identities (written only by Supabase Auth),
 * never from user_metadata.provider_id, which the user can set themselves
 * through auth.updateUser({ data }).
 */
export function getProfileId(user: Pick<User, "id" | "identities">): string {
  const discord = user.identities?.find((identity) => identity.provider === "discord");
  return discord?.id ?? user.id;
}
