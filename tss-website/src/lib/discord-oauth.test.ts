import { describe, expect, it } from "vitest";
import { desktopCallbackUrl, desktopState, isDiscordConfigured } from "./discord-oauth";

describe("desktopCallbackUrl", () => {
  const state = desktopState("abc");

  it("hands a connection started in the app back to the app", () => {
    expect(desktopCallbackUrl(new URLSearchParams({ code: "c&1", state }))).toBe(
      "tss://api/integrations/discord/callback?code=c%261&state=desktop.abc&app=1"
    );
  });

  it("does not bounce the app's own visit again", () => {
    expect(desktopCallbackUrl(new URLSearchParams({ code: "c", state, app: "1" }))).toBeNull();
  });

  it("leaves browser connections and incomplete callbacks alone", () => {
    expect(desktopCallbackUrl(new URLSearchParams({ code: "c", state: "abc" }))).toBeNull();
    expect(desktopCallbackUrl(new URLSearchParams({ state }))).toBeNull();
    expect(desktopCallbackUrl(new URLSearchParams({ code: "c" }))).toBeNull();
  });
});

describe("isDiscordConfigured", () => {
  const real = { clientId: "123456789012345678", clientSecret: "s3cret" };

  it("accepts real values", () => {
    expect(isDiscordConfigured(real)).toBe(true);
  });

  it("refuses missing and example values", () => {
    expect(isDiscordConfigured({ ...real, clientId: "" })).toBe(false);
    expect(isDiscordConfigured({ ...real, clientId: "your-discord-app-id" })).toBe(false);
    expect(isDiscordConfigured({ ...real, clientSecret: "" })).toBe(false);
    expect(isDiscordConfigured({ ...real, clientSecret: "your-discord-app-secret" })).toBe(false);
  });
});
