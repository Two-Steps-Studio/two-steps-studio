import { Bot, Briefcase, Bug, CalendarDays, Coins, FileText, Flag, Gamepad2, Inbox, KanbanSquare, LayoutDashboard, Library, Mail, Mic, Music, Rocket, UserPlus, Users, Workflow, type LucideIcon } from "lucide-react";
import type { AdminPanelIcon } from "@/lib/admin-panels";

export const ADMIN_ICONS: Record<AdminPanelIcon, LucideIcon> = {
  home: LayoutDashboard,
  bot: Bot,
  releases: Gamepad2,
  games: Library,
  music: Music,
  podcasts: Mic,
  inbox: Inbox,
  recruitment: UserPlus,
  moderation: Flag,
  newsletter: Mail,
  gameReports: Bug,
  teams: Briefcase,
  members: Users,
  tasks: KanbanSquare,
  apps: Rocket,
  events: CalendarDays,
  economy: Coins,
  pipelines: Workflow,
  pages: FileText,
};
