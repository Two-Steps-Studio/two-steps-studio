// Request schema for POST /api/submissions (server only: keeps zod out of
// the Współpraca form's bundle).
import { z } from "zod";
import { SUBMISSION_KINDS } from "./submissions";

const optional = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => v || null);

export const submissionSchema = z.object({
  kind: z.enum(SUBMISSION_KINDS),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  discord: optional(100),
  company: optional(150),
  title: z.string().trim().min(1).max(150),
  message: z.string().trim().min(1).max(5000),
  link: optional(500).refine((v) => v === null || /^https?:\/\//.test(v), "link"),
  project_id: z.string().uuid().optional().nullable().transform((v) => v ?? null),
  // Honeypot: a field people never see. Bots fill it in.
  website: z.string().max(0).optional(),
});
export type SubmissionInput = z.input<typeof submissionSchema>;
