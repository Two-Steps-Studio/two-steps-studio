import { describe, expect, it } from "vitest";
import { lockedUntil, parseProfileModeration, uploadedAvatarPath } from "./profile-moderation";

const ok = { user_id: "222", nick: " user-1 ", reason: "nsfw", lock_days: 7 };

describe("parseProfileModeration", () => {
  it("takes a nick, a picture, or both", () => {
    expect(parseProfileModeration(ok)).toEqual({ userId: "222", nick: "user-1", removeAvatar: false, lockDays: 7, reason: "nsfw", note: null });
    expect(parseProfileModeration({ ...ok, nick: undefined, remove_avatar: true, lock_days: null })).toMatchObject({ nick: null, removeAvatar: true, lockDays: null });
  });
  it.each([
    [{ ...ok, user_id: "" }], [{ ...ok, nick: undefined }], [{ ...ok, nick: "a" }], [{ ...ok, nick: "a".repeat(33) }],
    [{ ...ok, reason: undefined }], [{ ...ok, reason: "toString" }], [{ ...ok, reason: "other" }],
    [{ ...ok, lock_days: undefined }], [{ ...ok, lock_days: 5 }], [{ ...ok, note: "a".repeat(201) }], [null],
  ])("refuses %j", (body) => expect(parseProfileModeration(body)).toHaveProperty("error"));
});

it("lockedUntil", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");
  expect(lockedUntil(undefined, now)).toBeNull();
  expect(lockedUntil("2026-12-29T12:00:00+00:00", now)).toBeNull();
  expect(lockedUntil("2027-01-06T12:00:00+00:00", now)).toEqual(new Date("2027-01-06T12:00:00Z"));
  expect(lockedUntil("infinity", now)).toBe("forever");
});

it("uploadedAvatarPath only points into the person's own folder", () => {
  const base = "https://db.example/storage/v1/object/public/avatars/";
  expect(uploadedAvatarPath(`${base}222/1-a.jpg?x=1`, "222")).toBe("222/1-a.jpg");
  expect(uploadedAvatarPath(`${base}111/1-a.jpg`, "222")).toBeNull();
  expect(uploadedAvatarPath(`${base}222/../111/a.jpg`, "222")).toBeNull();
  expect(uploadedAvatarPath("https://cdn.discordapp.com/avatars/222/a.png", "222")).toBeNull();
  expect(uploadedAvatarPath(null, "222")).toBeNull();
});
