import { openTasksByColumn, type GuidonColumn, type GuidonTask } from "@/lib/guidon";

// Server-only. GUIDON_URL (e.g. https://guidon.twostepsstudio.gg) and
// GUIDON_API_KEY: a Guidon API key of a studio account with the scopes
// tasks:read, tasks:write and tasks:status only. Never sent to the browser.

export class GuidonError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function config(): { base: string; key: string } | null {
  const base = (process.env.GUIDON_URL ?? "").replace(/\/$/, "");
  const key = process.env.GUIDON_API_KEY ?? "";
  return /^https?:\/\//.test(base) && key ? { base, key } : null;
}

export const guidonConfigured = () => config() !== null;
export const guidonBoardUrl = (projectId: string) => `${config()?.base ?? ""}/projects/${projectId}`;

async function call<T>(path: string, init?: { method: string; body: unknown }): Promise<T> {
  const cfg = config();
  if (!cfg) throw new GuidonError("Guidon nie jest podłączony", 503);
  const res = await fetch(`${cfg.base}/api/v1${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${cfg.key}`, ...(init ? { "Content-Type": "application/json" } : {}) },
    body: init ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new GuidonError((data?.error as string) || `Guidon: HTTP ${res.status}`, res.status);
  return data as T;
}

export async function guidonColumns(projectId: string): Promise<GuidonColumn[]> {
  return (await call<{ columns: GuidonColumn[] }>(`/projects/${projectId}/columns`)).columns;
}

export async function guidonTasks(projectId: string): Promise<GuidonTask[]> {
  const { tasks } = await call<{ tasks: GuidonTask[] }>(`/projects/${projectId}/tasks?limit=500`);
  return tasks.map(({ id, title, status, priority, due_date, updated_at, parent_task_id }) => ({ id, title, status, priority, due_date, updated_at, parent_task_id }));
}

export async function guidonCreateTask(projectId: string, task: { title: string; description?: string; status?: string }) {
  return call<{ task: { id: string } }>(`/projects/${projectId}/tasks`, { method: "POST", body: task });
}

export async function guidonSetStatus(taskId: string, status: string) {
  await call(`/tasks/${taskId}/status`, { method: "PATCH", body: { status } });
}

// The team hub shows a board on every visit: one read per board a minute.
const BOARD_TTL_MS = 60_000;
const boards = new Map<string, { at: number; value: ReturnType<typeof openTasksByColumn> }>();

/** A board's open tasks by column, cached for a minute. Throws like guidonTasks. */
export async function guidonOpenBoard(projectId: string) {
  const hit = boards.get(projectId);
  if (hit && Date.now() - hit.at < BOARD_TTL_MS) return hit.value;
  const [columns, tasks] = await Promise.all([guidonColumns(projectId), guidonTasks(projectId)]);
  const value = openTasksByColumn(columns, tasks);
  boards.set(projectId, { at: Date.now(), value });
  return value;
}
