import { describe, expect, it } from "vitest";
import { submissionSchema } from "./submission-schema";

const base = { kind: "idea", name: "Ala", email: "ala@example.com", title: "Pomysł", message: "Treść" };

describe("submissionSchema", () => {
  it("accepts a minimal submission and empties optional fields", () => {
    const v = submissionSchema.parse({ ...base, discord: "  ", link: "" });
    expect(v.discord).toBeNull();
    expect(v.link).toBeNull();
    expect(v.project_id).toBeNull();
  });

  it("refuses bad links, bad kinds and a filled honeypot", () => {
    expect(submissionSchema.safeParse({ ...base, link: "javascript:alert(1)" }).success).toBe(false);
    expect(submissionSchema.safeParse({ ...base, kind: "role" }).success).toBe(false);
    expect(submissionSchema.safeParse({ ...base, website: "spam.example" }).success).toBe(false);
  });
});
