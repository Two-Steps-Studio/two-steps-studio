import { describe, expect, it } from "vitest";
import { isGithubRepo, updatesFromGitHub } from "./github-devlog";

describe("isGithubRepo", () => {
  it("accepts owner/name and nothing else", () => {
    expect(isGithubRepo("Two-Steps-Studio/two-steps-studio")).toBe(true);
    expect(isGithubRepo("owner/my.repo_1")).toBe(true);
    for (const bad of ["https://github.com/a/b", "a", "a/b/c", "a b/c", "../x", ""]) {
      expect(isGithubRepo(bad)).toBe(false);
    }
  });
});

describe("updatesFromGitHub", () => {
  const release = { name: "v1.0", tag_name: "v1.0", html_url: "https://github.com/a/b/releases/v1.0", published_at: "2026-12-01T10:00:00Z" };
  const commit = { html_url: "https://github.com/a/b/commit/1", commit: { message: "Fix jump\n\nlong body", author: { date: "2026-12-02T10:00:00Z" } } };

  it("prefers releases and skips drafts and non-GitHub links", () => {
    expect(updatesFromGitHub([release, { ...release, draft: true }, { ...release, html_url: "javascript:alert(1)" }], [commit]))
      .toEqual([{ kind: "release", title: "v1.0", url: release.html_url, date: release.published_at }]);
  });

  it("lists each product once when a repository has several", () => {
    const named = (name: string) => ({ ...release, name });
    const titles = (names: string[]) => updatesFromGitHub(names.map(named), null).map((u) => u.title);
    expect(titles(["App 1.0.2", "App 1.0.1", "Editor plugins", "App 1.0.0"])).toEqual(["App 1.0.2", "Editor plugins"]);
    expect(titles(["App 1.0.2", "App 1.0.1"])).toEqual(["App 1.0.2", "App 1.0.1"]);
  });

  it("falls back to the first line of commits", () => {
    expect(updatesFromGitHub([], [commit])).toEqual([
      { kind: "commit", title: "Fix jump", url: commit.html_url, date: "2026-12-02T10:00:00Z" },
    ]);
  });

  it("tolerates junk from the API", () => {
    expect(updatesFromGitHub({ message: "Not Found" }, null)).toEqual([]);
  });
});
