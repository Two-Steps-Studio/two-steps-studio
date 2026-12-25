// /admin/pipelines: the studio's GitHub Actions workflows in one place.
// Types and pure rules, shared by the server and the page.
import { isMap, isScalar, isSeq, parseDocument, type YAMLMap } from "yaml";

export interface PipelineRun {
  id: number;
  status: string; // queued | in_progress | completed ...
  conclusion: string | null;
  branch: string;
  event: string;
  startedAt: string;
  seconds: number;
  url: string;
}

export interface Pipeline {
  id: number;
  name: string;
  path: string;
  enabled: boolean;
  /** Has a workflow_dispatch trigger, so "Uruchom" works. */
  runnable: boolean;
  /** Newest first: the default branch when it has any, else whatever ran. */
  runs: PipelineRun[];
  problems: number;
  tips: number;
  /** Over the latest runs on every branch. */
  stats: RunStats;
  /** What to set before it does its work: it passes, but builds nothing. */
  setup: string | null;
}

export interface RunStats { finished: number; failed: number; /** Median of the successful runs. */ seconds: number | null }

export interface PipelineRepo {
  repo: string; // owner/name
  isPrivate: boolean;
  branch: string;
  url: string;
  /** false: the token can't read this repo's Actions. */
  readable: boolean;
  pipelines: Pipeline[];
}

export interface FailedJob { name: string; step: string | null; url: string }

export const WORKFLOW_PATH = /^\.github\/workflows\/[\w-][\w.-]*\.ya?ml$/;

export type RunState = "ok" | "failed" | "running" | "other" | "none";

export function runState(run: PipelineRun | undefined): RunState {
  if (!run) return "none";
  if (run.status !== "completed") return "running";
  if (run.conclusion === "success") return "ok";
  return ["failure", "timed_out", "startup_failure"].includes(run.conclusion ?? "") ? "failed" : "other";
}

/** How often it fails and how long it takes; stopped and skipped runs don't count. */
export function runStats(runs: PipelineRun[]): RunStats {
  const states = runs.map(runState);
  const times = runs.filter((_, i) => states[i] === "ok").map((r) => r.seconds).sort((a, b) => a - b);
  const failed = states.filter((s) => s === "failed").length;
  return { finished: times.length + failed, failed, seconds: times.length ? times[Math.floor(times.length / 2)] : null };
}

/**
 * A pipeline without its secrets or variables skips its work and passes, so
 * main stays green. It says so in a step named "Not set up: <what to do>".
 */
export function setupNote(stepNames: string[]): string | null {
  return stepNames.find((name) => name.startsWith("Not set up: "))?.slice("Not set up: ".length) ?? null;
}

/** GitHub's compare of the running site's commit with main. */
export interface SiteDiff { commits: { commit: { committer: { date: string } } }[]; files?: { filename: string }[] }
export type SiteVersion = { state: "manual" } | { state: "current" } | { state: "waiting" | "stuck"; since: string };

/** What the server rebuilds the site for (scripts/nas-update.sh). */
const SITE_FILE = /^(tss-website\/|docker-compose\.yml$)/;
const UPDATE_MS = 30 * 60_000; // the server looks every 5 minutes, then builds

/** Whether the server has picked up main; null: started without nas-update.sh. */
export function siteVersion(diff: SiteDiff | null, now: number): SiteVersion {
  if (!diff) return { state: "manual" };
  if (!diff.files?.some((f) => SITE_FILE.test(f.filename))) return { state: "current" };
  const since = diff.commits[diff.commits.length - 1].commit.committer.date;
  return { state: now - Date.parse(since) > UPDATE_MS ? "stuck" : "waiting", since };
}

/** Needs a person: it fails, or GitHub would refuse the file. */
export const needsFix = (p: Pipeline) => p.enabled && (runState(p.runs[0]) === "failed" || p.problems > 0);

export interface Finding {
  key: string;
  level: "problem" | "tip";
  text: string;
  /** The whole file with this one thing fixed, comments and layout kept. */
  fixed?: string;
}

type Node = YAMLMap<unknown, unknown>;
const mapAt = (node: Node | null, key: string): Node | null => {
  const value = node?.get(key, true);
  return isMap(value) ? (value as Node) : null;
};
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : value == null ? [] : [String(value)]);

/** Triggers of a workflow, however `on` is written. */
function triggers(on: unknown): string[] {
  return on && typeof on === "object" && !Array.isArray(on) ? Object.keys(on) : strings(on);
}

/** Values anybody outside can write (a PR title, a branch name). */
const UNTRUSTED = /\$\{\{[^}]*github\.(head_ref|event\.(issue|pull_request|comment|review|discussion|head_commit)\.(title|body|message|head\.ref|head\.label))/;

/** What is wrong with a workflow file and what would make it better. */
export function reviewWorkflow(text: string): Finding[] {
  const doc = parseDocument(text);
  if (doc.errors.length) {
    const at = doc.errors[0].linePos?.[0].line;
    return [{ key: "yaml", level: "problem", text: `Plik nie jest poprawnym YAML-em${at ? ` (linia ${at})` : ""}: ${doc.errors[0].message.split("\n")[0]}` }];
  }
  const root = isMap(doc.contents) ? (doc.contents as Node) : null;
  const jobs = mapAt(root, "jobs");
  const out: Finding[] = [];
  const problem = (key: string, message: string) => out.push({ key, level: "problem", text: message });
  const tip = (key: string, message: string, fixed?: string) => out.push({ key, level: "tip", text: message, fixed });

  let data: Record<string, unknown>;
  try {
    data = (doc.toJS() ?? {}) as Record<string, unknown>;
  } catch { // e.g. an alias to nothing
    return [{ key: "yaml", level: "problem", text: "Pliku nie da się odczytać: błędne odwołanie YAML (&, *)." }];
  }
  const on = triggers(data.on);
  if (!on.length) problem("on", "Brakuje sekcji „on”, więc nic tego nie uruchomi.");
  if (!jobs || !jobs.items.length) {
    problem("jobs", "Brakuje sekcji „jobs”, czyli tego, co ma się wykonać.");
    return out;
  }

  const names = jobs.items.map((item) => String(isScalar(item.key) ? item.key.value : item.key));
  const jobData = (data.jobs ?? {}) as Record<string, Record<string, unknown> | null>;
  const slow: { name: string; at: number }[] = []; // offset of the runs-on key
  const moving = new Set<string>();
  for (const name of names) {
    const job = jobData[name];
    if (!job || typeof job !== "object") { problem(`job-${name}`, `Zadanie „${name}” jest puste.`); continue; }
    if (!job["runs-on"] && !job.uses) problem(`runs-on-${name}`, `Zadanie „${name}” nie mówi, na czym ma działać (runs-on).`);
    for (const need of strings(job.needs)) {
      if (!names.includes(need)) problem(`needs-${name}-${need}`, `Zadanie „${name}” czeka na „${need}”, którego nie ma.`);
    }
    const runsOn = mapAt(jobs, name)?.items.find((item) => isScalar(item.key) && item.key.value === "runs-on");
    if (job["runs-on"] && job["timeout-minutes"] === undefined && isScalar(runsOn?.key) && runsOn.key.range) slow.push({ name, at: runsOn.key.range[0] });
    for (const step of Array.isArray(job.steps) ? (job.steps as Record<string, unknown>[]) : []) {
      if (typeof step?.uses === "string" && /@(main|master)$/.test(step.uses)) moving.add(step.uses);
      if (typeof step?.run === "string" && UNTRUSTED.test(step.run)) {
        problem(`inject-${name}`, `Zadanie „${name}” wkleja do polecenia tekst, który może napisać ktoś obcy (np. tytuł PR-a). Przekaż go przez „env”.`);
      }
    }
  }

  if (slow.length) {
    let fixed = text;
    for (const { at } of [...slow].reverse()) {
      const indent = text.slice(text.lastIndexOf("\n", at - 1) + 1, at);
      // Jobs written on one line ({ runs-on: ... }) have no line to add to.
      if (indent.trim() === "") fixed = `${fixed.slice(0, at)}timeout-minutes: 60\n${indent}${fixed.slice(at)}`;
    }
    tip("timeout", `Bez limitu czasu: ${slow.map((j) => j.name).join(", ")}. Zawieszone zadanie blokuje maszynę przez 6 godzin.`, fixed === text ? undefined : fixed);
  }
  if (on.includes("pull_request") && data.concurrency === undefined) {
    const at = root?.items.find((item) => isScalar(item.key) && item.key.value === "jobs");
    const start = isScalar(at?.key) ? at.key.range?.[0] : undefined;
    tip("concurrency", "Każdy nowy commit w PR-ze buduje się od zera, a stare budowanie dalej trwa. Można je przerywać.", start === undefined ? undefined
      : `${text.slice(0, start)}concurrency:\n  group: \${{ github.workflow }}-\${{ github.ref }}\n  cancel-in-progress: \${{ github.event_name == 'pull_request' }}\n\n${text.slice(start)}`);
  }
  if (data.permissions === undefined && names.some((name) => jobData[name] && jobData[name]?.permissions === undefined)) {
    tip("permissions", "Brak „permissions”: token dostaje domyślne uprawnienia repo. Najczęściej wystarcza „contents: read”.");
  }
  if (moving.size) tip("moving", `Akcje bez wersji: ${[...moving].join(", ")}. Mogą się zmienić z dnia na dzień, wpisz numer wersji.`);
  return out;
}

export function isRunnable(text: string): boolean {
  const on = parseDocument(text).get("on", true);
  return triggers(isScalar(on) ? on.value : isMap(on) || isSeq(on) ? on.toJSON() : null).includes("workflow_dispatch");
}

export interface DiffLine { kind: "same" | "add" | "del"; text: string; line: number }

/** Changed lines with two lines of context, for the preview before a PR. */
export function diffLines(before: string, after: string, context = 2): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  // Longest common subsequence; workflow files are a few hundred lines.
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  }
  const all: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { all.push({ kind: "same", text: a[i], line: j + 1 }); i++; j++; }
    else if (i < a.length && (j >= b.length || lcs[i + 1][j] >= lcs[i][j + 1])) all.push({ kind: "del", text: a[i++], line: i });
    else all.push({ kind: "add", text: b[j++], line: j });
  }
  return all.filter((line, at) => line.kind !== "same" || all.slice(Math.max(0, at - context), at + context + 1).some((near) => near.kind !== "same"));
}

/** Starting points for a repository that has no pipeline yet. */
export const TEMPLATES: { name: string; file: string; text: string }[] = [
  {
    name: "Node.js",
    file: "ci.yml",
    text: `name: CI

on:
  pull_request:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: ci-\${{ github.ref }}
  cancel-in-progress: \${{ github.event_name == 'pull_request' }}

jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run lint --if-present
      - run: npm test --if-present
      - run: npm run build --if-present
`,
  },
  {
    name: "Gra Unity",
    file: "game.yml",
    text: `name: Game

on:
  pull_request:
  push:
    branches: [main]
    tags: ["v*"]
  workflow_dispatch:

permissions:
  contents: write

concurrency:
  group: game-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  game:
    uses: Two-Steps-Studio/two-steps-studio/.github/workflows/unity-game.yml@main
    secrets: inherit
    with:
      name: NazwaGry
`,
  },
];
