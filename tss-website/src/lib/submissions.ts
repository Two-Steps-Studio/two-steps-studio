// Współpraca submissions (add-submissions.sql): kinds, statuses and the
// statuses shared by the form, the admin queue and the routes. The request
// schema is in submission-schema.ts, so zod stays out of the browser bundle.

export const SUBMISSION_KINDS = ["collaboration", "idea", "business"] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];

export const SUBMISSION_STATUSES = ["new", "in_review", "accepted", "rejected", "closed"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export interface QueueEntry {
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
