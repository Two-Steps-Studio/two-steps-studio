// Współpraca submissions (add-submissions.sql): kinds, statuses and the
// request schema the API checks. Pure, shared by the form and the routes.
import { z } from "zod";

export const SUBMISSION_KINDS = ["collaboration", "idea", "business"] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];

export const SUBMISSION_STATUSES = ["new", "in_review", "accepted", "rejected", "closed"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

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

export interface QueueEntry {
  source: "submission" | "recruitment";
  id: string;
  kind: string;
  name: string;
  email: string;
  discord: string | null;
  title: string;
  message: string;
  link: string | null;
  status: string;
  created_at: string;
}

/** Recruitment statuses mapped onto the shared queue's ones and back. */
export const RECRUITMENT_STATUS = {
  toQueue: { pending: "new", accepted: "accepted", rejected: "rejected" } as Record<string, SubmissionStatus>,
  fromQueue: { new: "pending", in_review: "pending", accepted: "accepted", rejected: "rejected", closed: "rejected" } as Record<
    SubmissionStatus,
    string
  >,
};
