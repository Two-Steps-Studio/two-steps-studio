// Współpraca submissions (add-submissions.sql): kinds, statuses and the
// statuses shared by the form, the admin queue and the routes. The request
// schema is in submission-schema.ts, so zod stays out of the browser bundle.

export const SUBMISSION_KINDS = ["collaboration", "idea", "business"] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];

export const SUBMISSION_STATUSES = ["new", "in_review", "accepted", "rejected", "closed"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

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
