import type { ApplicationStatus, Area, PayKind } from "@/lib/recruitment";

export const AREA_LABEL: Record<Area, string> = { games: "Games", records: "Records", films: "Films", dev: "Dev", studio: "Studio", discord: "Discord" };
export const PAY_LABEL: Record<PayKind, string> = { volunteer: "Bez wynagrodzenia", share: "Udział w zyskach", paid: "Płatne" };
export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  pending: "Nowe", talk: "Rozmowa", trial: "Okres próbny", accepted: "Przyjęte", rejected: "Odrzucone",
};
export const selectClass = "h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";
