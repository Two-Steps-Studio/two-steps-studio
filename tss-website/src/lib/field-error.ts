import type { LocaleMessages } from "@/locales";

type Texts = LocaleMessages["nativeUi"]["field"];
type Field = {
  type: string;
  validity: Partial<ValidityState>;
  validationMessage: string;
  title?: string;
  min?: string;
  max?: string;
  minLength?: number;
};

/** What is wrong with a form field, in the site's language: the browser's own text follows the system's. */
export function fieldError({ type, validity, validationMessage, title, min, max, minLength }: Field, t: Texts): string {
  if (validity.customError) return validationMessage;
  if (validity.valueMissing) return type === "checkbox" ? t.checkbox : type.startsWith("select") ? t.select : type === "file" ? t.file : t.required;
  if (validity.typeMismatch) return type === "email" ? t.email : t.url;
  if (validity.tooShort) return t.tooShort.replace("{n}", String(minLength));
  if (validity.rangeUnderflow) return t.min.replace("{n}", String(min));
  if (validity.rangeOverflow) return t.max.replace("{n}", String(max));
  if (validity.patternMismatch && title) return title;
  return t.invalid;
}
