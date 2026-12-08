import { describe, expect, it } from "vitest";
import type { UserIdentity } from "@supabase/supabase-js";
import { getProfileId } from "./profile-id";

const identity = (provider: string, id: string) => ({ provider, id }) as UserIdentity;

describe("getProfileId", () => {
  it("uses the Discord identity id", () => {
    expect(getProfileId({ id: "auth-uuid", identities: [identity("email", "x"), identity("discord", "123")] })).toBe("123");
  });

  it("falls back to the auth id without a Discord identity", () => {
    expect(getProfileId({ id: "auth-uuid", identities: [identity("email", "x")] })).toBe("auth-uuid");
    expect(getProfileId({ id: "auth-uuid", identities: undefined })).toBe("auth-uuid");
  });
});
