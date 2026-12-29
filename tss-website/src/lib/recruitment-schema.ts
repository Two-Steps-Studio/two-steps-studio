// Request schemas of the recruitment routes (server only: keeps zod out of
// the browser). Limits match the CHECKs in add-recruitment-roles.sql.
import { z } from "zod";
import { APPLICATION_STATUSES, AREAS, PAY_KINDS } from "./recruitment";

const text = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);

export const applicationSchema = z.object({
  /** An open role, or null for an open application with area and position. */
  role_id: z.string().uuid().nullish().transform((v) => v ?? null),
  area: z.enum(AREAS).nullish().transform((v) => v ?? null),
  position: optional(200),
  name: text(200),
  email: z.string().trim().email().max(200),
  discord: text(200),
  experience: text(1000),
  motivation: text(1000),
  // People type "github.com/me"; anything that is not a web address is refused.
  portfolio: optional(200)
    .transform((v) => (v && !/^[a-z][a-z0-9+.-]*:/i.test(v) ? `https://${v}` : v))
    .refine((v) => v === null || (/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v)), "link"),
  locale: z.enum(["pl", "en"]).catch("pl"),
  // Honeypot: a field people never see. Bots fill it in.
  website: z.string().max(0).optional(),
}).refine((a) => a.role_id !== null || (a.area !== null && a.position !== null), "role");

export const roleSchema = z.object({
  area: z.enum(AREAS),
  title_pl: text(100).min(2),
  title_en: optional(100),
  description_pl: text(3000),
  description_en: optional(3000),
  project: optional(100),
  pay: z.enum(PAY_KINDS),
  open: z.boolean(),
});

/** What staff change on an application: any of these, at least one. */
export const applicationPatchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(APPLICATION_STATUSES).optional(),
  area: z.enum(AREAS).optional(),
  staff_note: z.string().trim().max(2000).transform((v) => v || null).optional(),
}).refine((p) => p.status !== undefined || p.area !== undefined || p.staff_note !== undefined);
