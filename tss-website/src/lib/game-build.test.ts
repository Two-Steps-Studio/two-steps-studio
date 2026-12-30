import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { prepareBuild, readZip } from "./game-build";

const file = (path: string, size = 10) => ({ path, size, read: async () => new ArrayBuffer(size) });
const unity = (root = "", name = "Pixel") =>
  [`${name}.exe`, "UnityPlayer.dll", "UnityCrashHandler64.exe", `${name}_Data/globalgamemanagers`].map((p) => file(root + p));

describe("prepareBuild", () => {
  it("finds the game in a Unity folder and drops the outer folder", () => {
    const build = prepareBuild(unity("Buildy/Windows/"));
    expect(build.exes).toEqual(["Pixel.exe"]);
    expect(build.files.map((f) => f.path)).toContain("Pixel_Data/globalgamemanagers");
    expect(build.totalBytes).toBe(40);
  });

  it("puts the program with its _Data folder first", () => {
    expect(prepareBuild([file("A/Another.exe"), ...unity("A/")]).exes).toEqual(["Pixel.exe", "Another.exe"]);
  });

  it("leaves out what Unity marks as not for players", () => {
    const build = prepareBuild([...unity("B/"), file("B/Pixel_BurstDebugInformation_DoNotShip/x.txt"), file("B/.DS_Store")]);
    expect(build.files).toHaveLength(4);
    expect(build.leftOut).toEqual(["Pixel_BurstDebugInformation_DoNotShip"]);
  });

  it("reads ZIPs packed with backslashes", () => {
    expect(prepareBuild(unity("B\\")).exes).toEqual(["Pixel.exe"]);
  });

  it("takes a game that is not from Unity", () => {
    expect(prepareBuild([file("G/run.exe"), file("G/data.pak")]).exes).toEqual(["run.exe"]);
  });

  it.each([
    ["only the .exe", [file("G/Pixel.exe")], /Sam plik \.exe nie wystarczy/],
    ["the .exe with DLLs", [file("G/Pixel.exe"), file("G/UnityPlayer.dll")], /Sam plik \.exe nie wystarczy/],
    ["no _Data", unity("G/").map((f) => ({ ...f, path: f.path.replace("Pixel_Data", "Mono") })), /Brakuje folderu z końcówką _Data/],
    ["no UnityPlayer.dll", unity("G/").filter((f) => !f.path.endsWith("Player.dll")), /Brakuje pliku UnityPlayer\.dll/],
    ["a renamed .exe", unity("G/").map((f) => ({ ...f, path: f.path.replace("Pixel.exe", "Gra.exe") })), /pasuje plik „Pixel\.exe”/],
    ["a project folder", [file("P/Assets/a.cs"), file("P/ProjectSettings/b.asset")], /Nie ma tu pliku \.exe/],
    ["a file over 100 MB", [...unity("G/"), file("G/Pixel_Data/big.resS", 150_000_000)], /big\.resS \(150 MB\)/],
    ["Polish letters", unity("G/", "Żółw"), /Product Name/],
    ["nothing", [], /nie ma żadnych plików/],
  ])("explains %s", (_, files, message) => {
    expect(() => prepareBuild(files)).toThrow(message);
  });
});

describe("readZip", () => {
  it("reads a game from a ZIP", async () => {
    const zip = new JSZip();
    for (const f of unity("Pixel/")) zip.file(f.path, "0123456789");
    const build = await readZip(new File([await zip.generateAsync({ type: "arraybuffer" })], "Pixel.zip"));
    expect(build.exes).toEqual(["Pixel.exe"]);
    expect((await build.files[0].read()).byteLength).toBe(10);
  });

  it("explains a lone .exe and a broken ZIP", async () => {
    await expect(readZip(new File(["x"], "Pixel.exe"))).rejects.toThrow(/Sam plik \.exe/);
    await expect(readZip(new File(["x"], "Pixel.zip"))).rejects.toThrow(/Rozpakuj go/);
  });
});
