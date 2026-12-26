import { expect, it } from "vitest";
import { monthDays, toDay } from "./calendar";

it("shows whole weeks from Monday to Sunday", () => {
  const days = monthDays(new Date(2027, 1, 14)).map(toDay); // February 2027 starts on a Monday
  expect(days).toHaveLength(28);
  expect([days[0], days.at(-1)]).toEqual(["2027-02-01", "2027-02-28"]);
  const december = monthDays(new Date(2026, 11, 31)).map(toDay);
  expect([december[0], december.at(-1)]).toEqual(["2026-11-30", "2027-01-03"]);
});

it("counts each day once when the clocks change", () => {
  const days = monthDays(new Date(2026, 9, 1)).map(toDay);
  expect(new Set(days).size).toBe(days.length);
});
