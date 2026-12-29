import { describe, expect, it } from "vitest";
import { setupItems, type SetupProbes } from "./setup-check";

const allTables: SetupProbes = { memberSync: true, studioStatus: true, scheduled: true, economy: true, guidonLinks: true, recruitment: true };
const allEnv = { GUIDON_URL: "u", GUIDON_API_KEY: "k", GITHUB_RELEASES_TOKEN: "t", GITHUB_PIPELINES_TOKEN: "t", PLUGINS_REPO: "a/b", GITHUB_PLUGINS_TOKEN: "p" };

describe("setupItems", () => {
  it("is empty when everything is in place", () => {
    expect(setupItems(allTables, allEnv)).toEqual([]);
  });
  it("names what is missing, one SQL item for all tables", () => {
    const items = setupItems({ ...allTables, economy: false, scheduled: false }, { ...allEnv, GUIDON_API_KEY: "" });
    expect(items.map((i) => i.key)).toEqual(["sql", "guidon"]);
    expect(items[0].what).toContain("korekty ekonomii");
    expect(items[0].what).toContain("ogłoszenia z datą");
  });
});
