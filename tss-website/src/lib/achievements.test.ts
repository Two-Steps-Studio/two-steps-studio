import { describe, expect, it } from "vitest";
import { achievementText, type Achievement } from "./achievements";

const base: Achievement = {
  id: 1, name: "Gaduła", description: "100 wiadomości", icon: null, image_url: null,
  rarity: "common", requirement_type: "messages", requirement_value: 100,
};

describe("achievementText", () => {
  it("uses English on /en when there is a translation", () => {
    expect(achievementText({ ...base, name_en: "Chatterbox", description_en: "100 messages" }, "en"))
      .toEqual({ name: "Chatterbox", description: "100 messages" });
  });
  it("falls back to Polish without a translation and on /pl", () => {
    expect(achievementText({ ...base, name_en: null }, "en").name).toBe("Gaduła");
    expect(achievementText({ ...base, name_en: "Chatterbox" }, "pl").name).toBe("Gaduła");
  });
});
