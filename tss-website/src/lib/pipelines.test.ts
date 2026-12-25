import { describe, expect, it } from "vitest";
import { diffLines, isRunnable, needsFix, reviewWorkflow, runState, runStats, setupNote, siteVersion, TEMPLATES, WORKFLOW_PATH, type Pipeline, type PipelineRun } from "./pipelines";

const keys = (text: string) => reviewWorkflow(text).map((f) => f.key);
const run = (status: string, conclusion: string | null): PipelineRun => ({ id: 1, status, conclusion, branch: "main", event: "push", startedAt: "", seconds: 1, url: "" });

const PLAIN = `# keep me
name: CI
on:
  pull_request:
jobs:
  a:
    runs-on: ubuntu-latest # why
    steps:
      - uses: actions/checkout@v4
  b:
    needs: a
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
`;

describe("reviewWorkflow", () => {
  it("has nothing to say about our own templates", () => {
    const [node, unity] = TEMPLATES;
    expect(reviewWorkflow(node.text)).toEqual([]);
    expect(keys(unity.text)).toEqual([]);
  });
  it("fixes timeouts and concurrency without touching the rest", () => {
    const timeout = reviewWorkflow(PLAIN).find((f) => f.key === "timeout");
    expect(timeout?.text).toContain("a, b");
    expect(timeout?.fixed?.match(/^ {4}timeout-minutes: 60$/gm)).toHaveLength(2);
    expect(timeout?.fixed?.replace(/^ {4}timeout-minutes: 60\n/gm, "")).toBe(PLAIN);
    const both = reviewWorkflow(timeout!.fixed!).find((f) => f.key === "concurrency")!.fixed!;
    expect(both).toContain("# keep me");
    expect(keys(both)).toEqual(["permissions"]);
  });
  it("offers no timeout fix for a job written on one line", () => {
    const f = reviewWorkflow("on: push\npermissions: {}\njobs:\n  a: { runs-on: x, steps: [] }\n");
    expect(f.map((x) => [x.key, x.fixed])).toEqual([["timeout", undefined]]);
  });
  it("finds what GitHub would refuse", () => {
    expect(keys("a: [")).toEqual(["yaml"]);
    expect(keys("a: *nope")).toEqual(["yaml"]);
    expect(keys("")).toEqual(["on", "jobs"]);
    expect(keys(PLAIN.replace("needs: a", "needs: [a, c]"))).toContain("needs-b-c");
    expect(keys(PLAIN.replace("    runs-on: ubuntu-latest # why\n", ""))).toContain("runs-on-a");
  });
  it("warns about foreign text in a command and unpinned actions", () => {
    expect(keys(PLAIN.replace("echo hi", "echo ${{ github.event.pull_request.title }}"))).toContain("inject-b");
    expect(keys(PLAIN.replace("checkout@v4", "checkout@main"))).toContain("moving");
  });
});

it("knows which workflows can be started by hand", () => {
  expect(isRunnable("on: workflow_dispatch")).toBe(true);
  expect(isRunnable("on: [push, workflow_dispatch]")).toBe(true);
  expect(isRunnable("on:\n  workflow_dispatch:\n")).toBe(true);
  expect(isRunnable("on: push")).toBe(false);
  expect(isRunnable("")).toBe(false);
});

it("reads the state of a run", () => {
  expect([run("queued", null), run("completed", "success"), run("completed", "timed_out"), run("completed", "skipped"), undefined].map(runState))
    .toEqual(["running", "ok", "failed", "other", "none"]);
  const p: Pipeline = { id: 1, name: "", path: "", enabled: true, runnable: true, runs: [run("completed", "failure")], problems: 0, tips: 0, stats: runStats([]), setup: null };
  expect(needsFix(p)).toBe(true);
  expect(needsFix({ ...p, enabled: false })).toBe(false);
});

it("only takes files from .github/workflows", () => {
  expect(WORKFLOW_PATH.test(".github/workflows/ci.yml")).toBe(true);
  for (const bad of ["src/a.yml", ".github/workflows/../a.yml", ".github/workflows/x/a.yml", ".github/workflows/a.sh"]) expect(WORKFLOW_PATH.test(bad)).toBe(false);
});

it("shows changed lines with their surroundings", () => {
  expect(diffLines("a\nb\nc\nd\ne", "a\nb\nc\nX\ne", 1).map((l) => `${l.kind} ${l.text}`)).toEqual(["same c", "del d", "add X", "same e"]);
  expect(diffLines("a", "a")).toEqual([]);
});

describe("runStats", () => {
  it("counts finished runs only and takes the middle time of the good ones", () => {
    const runs = [
      { ...run("completed", "success"), seconds: 60 }, { ...run("completed", "success"), seconds: 600 }, { ...run("completed", "success"), seconds: 90 },
      { ...run("completed", "failure"), seconds: 5 }, run("completed", "cancelled"), run("in_progress", null),
    ];
    expect(runStats(runs)).toEqual({ finished: 4, failed: 1, seconds: 90 });
    expect(runStats([])).toEqual({ finished: 0, failed: 0, seconds: null });
  });
});

describe("setupNote", () => {
  it("finds the step that says what is missing", () => {
    expect(setupNote(["Set up job", "Not set up: add the secrets X"])).toBe("add the secrets X");
    expect(setupNote(["Set up job", "Build"])).toBeNull();
  });
});

describe("siteVersion", () => {
  const now = Date.parse("2026-12-25T10:00:00Z");
  const diff = (date: string, ...files: string[]) => ({ commits: [{ commit: { committer: { date } } }], files: files.map((filename) => ({ filename })) });
  it("knows when the server has not picked up a change", () => {
    expect(siteVersion(null, now).state).toBe("manual");
    expect(siteVersion({ commits: [], files: [] }, now).state).toBe("current");
    expect(siteVersion(diff("2026-12-20T10:00:00Z", "tss-dc-bot/index.js"), now).state).toBe("current");
    expect(siteVersion(diff("2026-12-25T09:50:00Z", "tss-website/package.json"), now).state).toBe("waiting");
    expect(siteVersion(diff("2026-12-25T09:00:00Z", "docker-compose.yml"), now).state).toBe("stuck");
  });
});
