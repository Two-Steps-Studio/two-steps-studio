"use client";

import { useCallback, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { AdminHeader, AdminState } from "@/components/admin/AdminPage";
import { Candidates } from "@/components/admin/recruitment/Candidates";
import { Roles } from "@/components/admin/recruitment/Roles";
import { pillClass } from "@/lib/pill";
import type { Application, RecruitmentRole } from "@/lib/recruitment";

// Internal tool, Polish only like the rest of /admin. Applicants from first
// message to a decision, and the ads on /recruitment. A team lead sees only
// the applicants to their department; /api/admin/recruitment decides that.

type Data = { isAdmin: boolean; missingSql: boolean; applications: Application[]; roles: RecruitmentRole[] };

export default function AdminRecruitmentPage() {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");
  // ?tab=roles from Ctrl+K. Nothing is drawn before the first load, so the
  // server's value never shows.
  const [tab, setTab] = useState<"candidates" | "roles">(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "roles" ? "roles" : "candidates");

  const load = useCallback(() => {
    fetch("/api/admin/recruitment")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        if (!res.ok) throw new Error(String(res.status));
        setData(await res.json());
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);
  useEffect(load, [load]);

  if (state !== "ready" || !data) {
    return <AdminState state={state === "ready" ? "loading" : state} forbidden="Ta strona jest dla administratorów i szefów działów." retry={load} />;
  }

  const openRoles = data.roles.filter((r) => r.open).length;
  return (
    <div className="flex max-w-4xl flex-col gap-6 pb-12">
      <AdminHeader icon={UserPlus} title="Rekrutacja">
        {data.isAdmin ? "Kandydaci od zgłoszenia do decyzji i ogłoszenia na stronie." : "Kandydaci do Twojego działu."}
      </AdminHeader>
      {data.missingSql && (
        <p role="alert" className="glass rounded-[var(--radius-card)] p-4 text-sm">
          Ogłoszenia, działy i notatki zadziałają po wklejeniu src/db/rebuild-all.sql w Supabase.
        </p>
      )}
      {data.isAdmin && (
        <div className="flex gap-2">
          <button type="button" aria-pressed={tab === "candidates"} onClick={() => setTab("candidates")} className={pillClass(tab === "candidates")}>Kandydaci</button>
          <button type="button" aria-pressed={tab === "roles"} onClick={() => setTab("roles")} className={pillClass(tab === "roles")}>
            Ogłoszenia{openRoles > 0 && ` (${openRoles})`}
          </button>
        </div>
      )}
      {data.isAdmin && tab === "roles"
        ? <Roles roles={data.roles} onChange={(roles) => setData({ ...data, roles })} />
        : <Candidates applications={data.applications} isAdmin={data.isAdmin} onChange={(update) => setData((d) => d && { ...d, applications: update(d.applications) })} />}
    </div>
  );
}
