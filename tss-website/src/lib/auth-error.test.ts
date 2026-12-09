import { describe, expect, it } from "vitest";
import { authErrorText } from "./auth-error";
import pl from "../locales/pl.json";

const texts = pl.auth.supabaseErrors;

describe("authErrorText", () => {
  it("translates a known Supabase code", () => {
    expect(authErrorText({ code: "invalid_credentials", message: "Invalid login credentials" }, texts)).toBe(texts.invalid_credentials);
  });

  it("keeps Supabase's text for an unknown or missing code", () => {
    expect(authErrorText({ code: "something_new", message: "Something new" }, texts)).toBe("Something new");
    expect(authErrorText({ message: "No code" }, texts)).toBe("No code");
  });

  it("turns a failed request into a connection message, not the browser's raw text", () => {
    expect(authErrorText({ name: "AuthRetryableFetchError", message: "Failed to fetch" }, texts)).toBe(texts.network);
  });
});
