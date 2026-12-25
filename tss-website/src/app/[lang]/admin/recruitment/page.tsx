"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserPlus, Check, X, Mail, MessageSquare, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { AdminHeader, AdminState } from "@/components/admin/AdminPage";
import { pillClass } from "@/lib/pill";

interface Application {
  id: string;
  source: "recruitment" | "dev_recruitment";
  type: "dev" | "discord_admin";
  name: string;
  email: string;
  discord: string;
  position: string;
  experience: string;
  motivation: string;
  portfolio: string | null;
  status: "pending" | "accepted" | "rejected";
  created_at: string;
}

const STATUS_FILTERS = ["pending", "accepted", "rejected", "all"] as const;
const STATUS_LABEL: Record<Application["status"], string> = {
  pending: "Oczekujące",
  accepted: "Zaakceptowane",
  rejected: "Odrzucone",
};
const STATUS_COLOR: Record<Application["status"], string> = {
  pending: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  accepted: "bg-green-500/20 text-green-400 border-green-500/30",
  rejected: "bg-red-500/20 text-red-400 border-red-500/30",
};

export default function AdminRecruitmentPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]>("pending");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/admin/recruitment${filter === "all" ? "" : `?status=${filter}`}`)
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        if (!res.ok) throw new Error(String(res.status));
        setApplications((await res.json()).applications || []);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, [filter]);
  useEffect(load, [load]);

  const handleStatusChange = async (id: string, status: "accepted" | "rejected") => {
    setUpdatingId(id);
    try {
      const response = await fetch("/api/admin/recruitment", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!response.ok) throw new Error("update failed");
      toast.success(status === "accepted" ? "Zgłoszenie zaakceptowane." : "Zgłoszenie odrzucone.");
      setApplications((prev) =>
        filter === "all"
          ? prev.map((a) => (a.id === id ? { ...a, status } : a))
          // Leaving this status filter's list now that it no longer matches.
          : prev.filter((a) => a.id !== id)
      );
    } catch (error) {
      console.error("Failed to update application:", error);
      toast.error("Nie udało się zaktualizować statusu.");
    } finally {
      setUpdatingId(null);
    }
  };

  if (state !== "ready") return <AdminState state={state} retry={load} />;

  return (
    <div className="flex max-w-4xl flex-col gap-6 pb-12">
      <AdminHeader icon={UserPlus} title="Rekrutacja">Zgłoszenia z /recruitment.</AdminHeader>

      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={pillClass(filter === f)}>
            {f === "all" ? "Wszystkie" : STATUS_LABEL[f]}
          </button>
        ))}
      </div>

      {applications.length === 0 ? (
        <Card className="bg-[var(--card-bg)] border-[var(--border-color)]">
          <CardContent className="p-12 text-center text-[var(--text-muted)]">
            Brak zgłoszeń w tej kategorii.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {applications.map((app) => (
            <Card key={app.id} className="bg-[var(--card-bg)] border-[var(--border-color)]">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <CardTitle className="text-lg text-[var(--text)]">{app.name}</CardTitle>
                    <CardDescription className="mt-1">
                      {app.position} · {app.source === "dev_recruitment" ? "Dev" : app.type === "discord_admin" ? "Administracja Discord" : "Dev"} ·{" "}
                      {new Date(app.created_at).toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" })}
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className={STATUS_COLOR[app.status]}>
                    {STATUS_LABEL[app.status]}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-4 text-sm text-[var(--text-muted)]">
                  <a href={`mailto:${app.email}`} className="flex items-center gap-1.5 hover:text-[var(--text)]">
                    <Mail size={14} /> {app.email}
                  </a>
                  <span className="flex items-center gap-1.5">
                    <MessageSquare size={14} /> {app.discord}
                  </span>
                  {app.portfolio && (
                    <a href={app.portfolio} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-[var(--text)]">
                      <ExternalLink size={14} /> Portfolio
                    </a>
                  )}
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--text-muted)] mb-1">Doświadczenie</p>
                  <p className="text-sm text-[var(--text)] whitespace-pre-line">{app.experience}</p>
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--text-muted)] mb-1">Motywacja</p>
                  <p className="text-sm text-[var(--text)] whitespace-pre-line">{app.motivation}</p>
                </div>
                {app.status === "pending" && (
                  <div className="flex gap-2 pt-2">
                    <Button
                      size="sm"
                      disabled={updatingId === app.id}
                      onClick={() => handleStatusChange(app.id, "accepted")}
                      className="bg-green-600 hover:bg-green-700 text-white gap-1.5"
                    >
                      <Check size={14} /> Akceptuj
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={updatingId === app.id}
                      onClick={() => handleStatusChange(app.id, "rejected")}
                      className="border-red-500/30 text-red-400 hover:bg-red-500/10 gap-1.5"
                    >
                      <X size={14} /> Odrzuć
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
