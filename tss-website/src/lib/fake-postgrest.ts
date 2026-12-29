// Test helper: the real Supabase client over tables held in memory.
import { createClient } from "@supabase/supabase-js";

export type Row = Record<string, unknown>;

/**
 * Knows the eq / neq / in / is.null filters, insert, update and delete, and that
 * projects.slug is unique. `fail` ("DELETE projects") makes one call fail.
 */
export function fakeDb(tables: Record<string, Row[]>, fail?: string) {
  let nextId = 1;
  const fetchFake = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const table = url.pathname.split("/").pop()!;
    const method = init?.method ?? "GET";
    if (`${method} ${table}` === fail) return Response.json({ message: "down" }, { status: 400 });

    const matches = (row: Row) =>
      [...url.searchParams].every(([column, filter]) => {
        if (["select", "limit", "columns", "order"].includes(column)) return true;
        const dot = filter.indexOf(".");
        const [op, value] = [filter.slice(0, dot), filter.slice(dot + 1)];
        if (op === "eq") return String(row[column]) === value;
        if (op === "in") return value.slice(1, -1).split(",").includes(String(row[column]));
        if (op === "neq") return String(row[column]) !== value;
        if (op === "is" && value === "null") return row[column] == null;
        throw new Error(`unexpected filter ${column}=${filter}`);
      });
    const body = init?.body ? (JSON.parse(String(init.body)) as Row) : {};
    let rows = tables[table].filter(matches);
    if (method === "POST") {
      if (table === "projects" && tables.projects.some((p) => p.slug === body.slug)) {
        return Response.json({ code: "23505", message: "duplicate key" }, { status: 409 });
      }
      rows = [{ id: `new-${nextId++}`, created_by: null, ...body }];
      tables[table].push(...rows);
    } else if (method === "PATCH") {
      rows.forEach((row) => Object.assign(row, body));
    } else if (method === "DELETE") {
      tables[table] = tables[table].filter((row) => !matches(row));
    }
    const single = new Headers(init?.headers).get("Accept")?.includes("vnd.pgrst.object");
    return Response.json(single ? rows[0] : rows);
  };
  return createClient("http://db.test", "key", { global: { fetch: fetchFake as typeof fetch } });
}
