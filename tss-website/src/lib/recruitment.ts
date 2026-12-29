// Recruitment (add-recruitment-roles.sql): areas, steps, open roles and the
// ready mails. Shared by /recruitment, /admin/recruitment and the routes; no
// server imports. The request schemas are in recruitment-schema.ts (zod).
import type { Island } from "@/lib/navigation";
import type { Locale } from "@/lib/i18n";

/** The departments, plus running the Discord server. */
export const AREAS = ["games", "records", "films", "dev", "studio", "discord"] as const satisfies readonly (Island | "discord")[];
export type Area = (typeof AREAS)[number];

export const PAY_KINDS = ["volunteer", "share", "paid"] as const;
export type PayKind = (typeof PAY_KINDS)[number];

/** recruitment_applications.status, in the order an application moves. */
export const APPLICATION_STATUSES = ["pending", "talk", "trial", "accepted", "rejected"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
/** Decided ones are deleted 12 months after reviewed_at. */
export const isDecided = (s: ApplicationStatus) => s === "accepted" || s === "rejected";

export interface RecruitmentRole {
  id: string;
  area: Area;
  title_pl: string;
  title_en: string | null;
  description_pl: string;
  description_en: string | null;
  project: string | null;
  pay: PayKind;
  open: boolean;
}
export const ROLE_COLUMNS = "id, area, title_pl, title_en, description_pl, description_en, project, pay, open";

/** An application as /admin/recruitment shows it. */
export interface Application {
  id: string;
  type: "dev" | "discord_admin";
  name: string;
  email: string;
  discord: string;
  position: string;
  experience: string;
  motivation: string;
  portfolio: string | null;
  status: ApplicationStatus;
  created_at: string;
  reviewed_at: string | null;
  /** Who moved it last. */
  reviewer: string | null;
  // Missing until add-recruitment-roles.sql has run.
  area?: Area | null;
  profile_id?: string | null;
  locale?: Locale | null;
  staff_note?: string | null;
}

const MAILS: Record<Locale, Record<ApplicationStatus, (position: string) => string>> = {
  pl: {
    pending: () => "Dziękujemy za zgłoszenie. Mamy jeszcze pytanie:\n\n",
    talk: () => "Dziękujemy za zgłoszenie. Chcemy porozmawiać, najlepiej na naszym Discordzie. Kiedy Ci pasuje?",
    trial: (p) => `Dziękujemy za rozmowę. Chcemy zacząć od okresu próbnego (${p}). Na początek:\n\n`,
    accepted: (p) => `Witamy w Two Steps Studio (${p})! Wejdź na nasz Discord i napisz do nas, damy Ci role i dostęp do zadań.`,
    rejected: (p) => `Dziękujemy za zgłoszenie (${p}) i Twój czas. Tym razem wybraliśmy kogoś innego. Powodzenia w dalszych projektach!`,
  },
  en: {
    pending: () => "Thank you for applying. We have one more question:\n\n",
    talk: () => "Thank you for applying. We would like to talk, preferably on our Discord. When would suit you?",
    trial: (p) => `Thank you for the talk. We would like to start with a trial period (${p}). To begin with:\n\n`,
    accepted: (p) => `Welcome to Two Steps Studio (${p})! Join our Discord and write to us, and we will give you your roles and access to tasks.`,
    rejected: (p) => `Thank you for applying (${p}) and for your time. We chose someone else this time. Good luck with your next projects!`,
  },
};

/** mailto: with a ready text for the application's step, in the language the person applied in. */
export function applicationMail(a: Pick<Application, "name" | "email" | "position" | "status" | "locale">): string {
  const lang = a.locale ?? "pl";
  const hello = lang === "pl" ? `Cześć ${a.name},` : `Hi ${a.name},`;
  const subject = lang === "pl" ? "Two Steps Studio: Twoje zgłoszenie" : "Two Steps Studio: your application";
  const body = `${hello}\n\n${MAILS[lang][a.status](a.position)}\n\nTwo Steps Studio`;
  // encodeURIComponent on the address too: "?bcc=..." in it must stay an address.
  return `mailto:${encodeURIComponent(a.email).replace("%40", "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, "\r\n"))}`;
}

/** Discord: the administration. Everything else keeps the old "dev" type (its Discord channel). */
export const typeOfArea = (area: Area): Application["type"] => (area === "discord" ? "discord_admin" : "dev");

/** The database has not had add-recruitment-roles.sql yet (table or column unknown). */
export const isMissingRecruitmentSql = (error: { code?: string } | null) =>
  !!error && ["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code ?? "");
