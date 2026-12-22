import { describe, expect, it } from "vitest";
import { desktopCallbackUrl, desktopState } from "./discord-oauth";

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
