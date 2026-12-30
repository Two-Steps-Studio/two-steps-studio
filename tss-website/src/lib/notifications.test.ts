import { describe, expect, it } from "vitest";
import pl from "@/locales/pl.json";
import { describeNotification, type Notification } from "./notifications";

const about = (data: Notification["data"]) => describeNotification(
  { id: 1, kind: "moderation", actor: null, post_id: null, project: null, data, read_at: null, created_at: "2026-12-30T12:00:00Z" }, pl.inbox as never, "pl");

describe("a moderator's change to a profile", () => {
  it("says what changed and why, and leads to the profile", () => {
    expect(about({ action: "nick_changed", reason: "offensive" })).toEqual({ text: "Moderator zmienił Twój nick. Powód: obraźliwe lub wulgarne", href: "/profile" });
    expect(about({ action: "avatar_removed", reason: "nsfw", note: "$& rysunek" }).text).toBe("Moderator usunął Twoje zdjęcie profilowe. Powód: treści 18+ ($& rysunek)");
  });
  it("still reads for a reason this version does not know", () => {
    expect(about({ action: "nick_changed", reason: "new" }).text).toContain("niezgodne z zasadami");
  });
  it("leaves hidden posts as they were", () => {
    expect(about({ action: "hidden" }).text).toBe(pl.inbox.kinds.moderationHidden);
  });
});
