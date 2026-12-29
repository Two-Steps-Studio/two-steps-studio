import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { matchPlugins, PLUGIN_INFO } from "./plugin-info";

const plugins = [{ slug: "cineview", name: "CineView" }, { slug: "voiceshift", name: "VoiceShift" }, { slug: "tape", name: "Tape" }];
const found = (term: string) => matchPlugins(plugins, term).map((p) => p.slug);

describe("matchPlugins", () => {
  it("finds a plugin by its name and by what it does, in both languages", () => {
    expect(found("voice")).toEqual(["voiceshift"]);
    expect(found("KINIE")).toEqual(["cineview"]);
    expect(found("cinema")).toEqual(["cineview"]);
  });
  it("finds a plugin nobody has described yet", () => {
    expect(found("tape")).toEqual(["tape"]);
    expect(found("nothing like it")).toEqual([]);
  });
});

describe("PLUGIN_INFO", () => {
  it.each(Object.entries(PLUGIN_INFO))("%s has a picture and the same features in both languages", (_, info) => {
    expect(existsSync(`public${info!.image}`)).toBe(true);
    expect(info!.does.pl).toHaveLength(info!.does.en.length);
  });
});
