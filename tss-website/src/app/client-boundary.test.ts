// A Server Component can render a client component, but it can't call a
// plain function exported from a "use client" file: it throws at render time
// and the page answers 500 (the project edit page did, until formValuesOf
// moved to project-form-values.ts). tsc and the build don't catch it.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.join(__dirname, "..");
const files = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))
  .map((f) => path.join(SRC, f));
const source = new Map(files.map((f) => [f, readFileSync(f, "utf8").replace(/^﻿/, "")]));
const isClient = (f: string) => /^\s*["']use client["']/.test(source.get(f)!);

function resolve(from: string, spec: string): string | undefined {
  const base = spec.startsWith("@/") ? path.join(SRC, spec.slice(2))
    : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : undefined;
  if (!base) return;
  return [".tsx", ".ts", "/index.tsx", "/index.ts"].map((e) => base + e).find((f) => source.has(f));
}

describe("server files and \"use client\" modules", () => {
  it("never import a non-component, non-hook function from a client file", () => {
    const problems: string[] = [];
    for (const [file, text] of source) {
      // Client files (and modules only they import) run on the client anyway.
      if (isClient(file)) continue;
      for (const [, names, spec] of text.matchAll(/import \{([^}]*)\} from "([^"]+)"/g)) {
        const target = resolve(file, spec);
        if (!target || !isClient(target)) continue;
        for (const raw of names.split(",")) {
          const name = raw.trim().split(/\s+as\s+/)[0];
          // Components are PascalCase, hooks start with "use"; types are erased.
          if (!name || name.startsWith("type ") || /^[A-Z]/.test(name) || /^use[A-Z]/.test(name)) continue;
          if (new RegExp(`export (async )?(function|const) ${name}\\b`).test(source.get(target)!)) {
            problems.push(`${path.relative(SRC, file)} imports ${name} from ${path.relative(SRC, target)}`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  // locales/index.ts holds both languages: one import of it in browser code
  // and every visitor downloads 60 KB of texts, half of them never shown.
  it("never send both languages to the browser", () => {
    const from = new Map(files.filter(isClient).map((f) => [f, f]));
    for (const [file, client] of from) {
      for (const [, spec] of source.get(file)!.matchAll(/^import (?!type )[^;]*? from "([^"]+)"/gm)) {
        const target = resolve(file, spec);
        if (target && !from.has(target)) from.set(target, client === file ? file : `${client} -> ${file}`);
      }
    }
    expect(from.get(path.join(SRC, "locales/index.ts"))).toBeUndefined();
  });
});
