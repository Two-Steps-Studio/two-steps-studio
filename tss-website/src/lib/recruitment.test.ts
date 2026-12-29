import { describe, expect, it } from "vitest";
import { applicationMail } from "./recruitment";
import { applicationPatchSchema, applicationSchema } from "./recruitment-schema";

const base = { name: "Ola", email: "ola@example.com", discord: "ola", experience: "2 lata Blendera", motivation: "Lubię gry", area: "games", position: "Grafik 3D" };
const ROLE = "00000000-0000-4000-8000-0000000000c1";

describe("applicationSchema", () => {
  it("takes an open application, or a role without area and position", () => {
    expect(applicationSchema.parse(base)).toMatchObject({ area: "games", role_id: null, locale: "pl", portfolio: null });
    expect(applicationSchema.safeParse({ ...base, area: undefined, position: "", role_id: ROLE }).success).toBe(true);
    expect(applicationSchema.safeParse({ ...base, area: undefined }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...base, position: " " }).success).toBe(false);
  });

  it("completes a bare link and refuses what is not a web address", () => {
    expect(applicationSchema.parse({ ...base, portfolio: "github.com/ola" }).portfolio).toBe("https://github.com/ola");
    expect(applicationSchema.parse({ ...base, portfolio: "https://ola.art/a?b=1" }).portfolio).toBe("https://ola.art/a?b=1");
    for (const portfolio of ["javascript:alert(1)", "data:text/html,x", "nie mam"]) {
      expect(applicationSchema.safeParse({ ...base, portfolio }).success).toBe(false);
    }
  });

  it("refuses a filled honeypot", () => {
    expect(applicationSchema.safeParse({ ...base, website: "spam.example" }).success).toBe(false);
  });
});

describe("applicationPatchSchema", () => {
  it("needs a change, and an empty note clears it", () => {
    expect(applicationPatchSchema.safeParse({ id: ROLE }).success).toBe(false);
    expect(applicationPatchSchema.parse({ id: ROLE, staff_note: " " }).staff_note).toBeNull();
    expect(applicationPatchSchema.safeParse({ id: ROLE, status: "hired" }).success).toBe(false);
  });
});

describe("applicationMail", () => {
  it("writes in the applicant's language, for the step they are at", () => {
    const pl = new URL(applicationMail({ ...base, status: "talk", locale: null }));
    expect(pl.searchParams.get("body")).toContain("Kiedy Ci pasuje?");
    const en = new URL(applicationMail({ ...base, status: "rejected", locale: "en" }));
    expect(en.searchParams.get("subject")).toBe("Two Steps Studio: your application");
    expect(en.searchParams.get("body")).toContain("Grafik 3D");
  });

  it("does not let the address add recipients", () => {
    const url = new URL(applicationMail({ ...base, email: "a@b.pl?bcc=x@y.pl", status: "talk", locale: "pl" }));
    expect(url.searchParams.has("bcc")).toBe(false);
  });
});
