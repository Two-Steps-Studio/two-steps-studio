import { describe, expect, it } from "vitest";
import { messages } from "@/locales";
import { fieldError } from "./field-error";

const t = messages.pl.nativeUi.field;
const field = (type: string, validity: Partial<ValidityState>, more = {}) => fieldError({ type, validity, validationMessage: "", ...more }, t);

describe("fieldError", () => {
  it("names the problem of each kind of field", () => {
    expect(field("text", { valueMissing: true })).toBe(t.required);
    expect(field("checkbox", { valueMissing: true })).toBe(t.checkbox);
    expect(field("select-one", { valueMissing: true })).toBe(t.select);
    expect(field("email", { typeMismatch: true })).toBe(t.email);
    expect(field("password", { tooShort: true }, { minLength: 8 })).toContain("8");
    expect(field("number", { rangeOverflow: true }, { max: "1000" })).toContain("1000");
  });
  it("prefers the page's own text", () => {
    expect(field("text", { customError: true }, { validationMessage: "Zajęta nazwa" })).toBe("Zajęta nazwa");
    expect(field("text", { patternMismatch: true }, { title: "Tylko litery" })).toBe("Tylko litery");
  });
});
