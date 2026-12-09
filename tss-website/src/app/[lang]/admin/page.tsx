"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Shield, Bot, Gamepad2, UserPlus, Flag, Inbox, Mail, Library, Music, Mic, Bug } from "lucide-react";
import Link from "@/components/locale-link";

// Used to be a full user-management panel (project_limit/subscription_plan
// editing) for a "dev projects" feature that turned out to have no
// surviving UI anywhere else in the site (no page ever linked to
// /dev/projects) and has since been removed entirely. What's left of this
// page is the entry point to the admin panels below, none of which has
// any other nav path.
// The catalog editors still live under /dev (their own admin check); this
// page is their only way in.
const PANELS = [
  { href: "/admin/bot", icon: Bot, title: "Sterowanie botem", description: "Ustawienia, userzy, logi, giveaway i tickety Discord bota." },
  { href: "/admin/games", icon: Gamepad2, title: "Wydania gier", description: "Zarządzanie wydaniami gier." },
  { href: "/dev/games", icon: Library, title: "Katalog gier", description: "Dodawanie i edycja gier, opisów, zrzutów i wymagań." },
  { href: "/dev/music", icon: Music, title: "Muzyka", description: "Utwory: dodawanie, pliki audio, okładki, albumy." },
  { href: "/dev/podcasts", icon: Mic, title: "Podcasty", description: "Serie i odcinki podcastów." },
  { href: "/admin/recruitment", icon: UserPlus, title: "Rekrutacja", description: "Przegląd i statusy zgłoszeń rekrutacyjnych." },
  { href: "/admin/submissions", icon: Inbox, title: "Zgłoszenia", description: "Współpraca i rekrutacja w jednej kolejce." },
  { href: "/admin/reports", icon: Bug, title: "Zgłoszenia z gier", description: "Błędy i opinie graczy ze stron gier i z Discorda." },
  { href: "/admin/moderation", icon: Flag, title: "Moderacja", description: "Zgłoszenia wpisów i komentarzy ze Społeczności." },
  { href: "/admin/newsletter", icon: Mail, title: "Newsletter", description: "Wysyłka wpisu z Journala do zapisanych." },
];

export default function AdminPage() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    fetch("/api/admin/auth")
      .then((res) => res.json())
      .then((data) => setIsAdmin(!!data.isAdmin))
      .catch(() => setIsAdmin(false))
      .finally(() => setChecked(true));
  }, []);

  if (!checked) return null;

  if (!isAdmin) {
    return (
      <div className="min-h-screen p-8">
        <Card className="max-w-md mx-auto mt-20 bg-[var(--card-bg)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5" />
              Brak dostępu
            </CardTitle>
            <CardDescription>
              Ta strona jest tylko dla administratorów.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-8">
      <div className="max-w-3xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-[var(--text)] mb-2 flex items-center gap-3">
            <Shield className="w-8 h-8" />
            Admin Panel
          </h1>
          <p className="text-[var(--text-muted)]">Wybierz panel do zarządzania.</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {PANELS.map(({ href, icon: Icon, title, description }) => (
            <Link key={href} href={href}>
              <Card className="bg-[var(--card-bg)] border-[var(--border-color)] hover:bg-[var(--bg)] transition-colors cursor-pointer h-full">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-[var(--text)]">
                    <Icon className="w-5 h-5" /> {title}
                  </CardTitle>
                  <CardDescription>{description}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
