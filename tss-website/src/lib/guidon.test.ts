import { describe, expect, it } from "vitest";
import { guidonProjectId, openTasksByColumn, taskFromGameReport } from "./guidon";

const ID = "6f2a6a66-6ba5-49e3-aa1b-7996da42f10c";

describe("guidonProjectId", () => {
  it("finds the project in a board link", () => {
    expect(guidonProjectId(`https://guidon.example.com/projects/${ID}/work`)).toBe(ID);
    expect(guidonProjectId(`https://guidon.example.com/projects/${ID.toUpperCase()}`)).toBe(ID);
    expect(guidonProjectId("https://useguidon.com/projects/games")).toBeNull();
    expect(guidonProjectId(null)).toBeNull();
  });
});

describe("openTasksByColumn", () => {
  it("drops done columns and subtasks", () => {
    const cols = [{ status: "todo", label: "Todo", is_done: false }, { status: "done", label: "Done", is_done: true }];
    const t = (id: string, status: string, parent: string | null = null) => ({ id, title: id, status, priority: "medium", due_date: null, updated_at: "", parent_task_id: parent });
    expect(openTasksByColumn(cols, [t("a", "todo"), t("b", "done"), t("c", "todo", "a")]))
      .toEqual([{ column: cols[0], tasks: [t("a", "todo")] }]);
  });
});

describe("taskFromGameReport", () => {
  it("titles a bug by its first line and links back", () => {
    const task = taskFromGameReport({ kind: "bug", body: "Most znika po skoku\nKroki: ...", version: "0.4", platform: "pc" }, "Skyward Isles", "https://x/admin/reports");
    expect(task.title).toBe("Błąd (Skyward Isles): Most znika po skoku");
    expect(task.description).toContain("Wersja: 0.4 · Platforma: pc");
    expect(task.description).toMatch(/Zgłoszenie: https:\/\/x\/admin\/reports$/);
  });
});
