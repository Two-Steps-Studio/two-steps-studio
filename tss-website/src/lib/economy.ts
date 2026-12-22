// Economy corrections from /admin/economy (add-economy-adjustments.sql):
// every change of coins, bank, PLN balance or a VIP flag carries a reason,
// lands in economy_adjustments and can be undone once.

export const ECONOMY_FIELDS = {
  money: { label: "Monety", kind: "coins" },
  bank: { label: "Bank", kind: "coins" },
  pln_balance: { label: "Saldo PLN", kind: "pln" },
  vip_status: { label: "VIP", kind: "flag" },
  svip_status: { label: "SVIP", kind: "flag" },
  mvip_status: { label: "MVIP", kind: "flag" },
} as const;
export type EconomyField = keyof typeof ECONOMY_FIELDS;

export interface EconomyAdjustment {
  id: number;
  user_id: string;
  username?: string | null;
  field: EconomyField;
  delta: number | null;
  before_value: string | null;
  after_value: string | null;
  reason: string;
  actor_id: string;
  actor_name?: string | null;
  reverts: number | null;
  reverted: boolean;
  created_at: string;
}

export type AdjustmentInput = { field: EconomyField; delta: number | null; flag: boolean | null; reason: string };

const MAX_COINS = 1_000_000_000;
const MAX_PLN = 10_000;

export function parseAdjustment(body: unknown): AdjustmentInput | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const field = b.field as EconomyField;
  if (!(typeof field === "string" && field in ECONOMY_FIELDS)) return { error: "Nieznane pole" };
  const reason = typeof b.reason === "string" ? b.reason.trim() : "";
  if (reason.length < 3 || reason.length > 300) return { error: "Podaj powód (3-300 znaków)" };
  const kind = ECONOMY_FIELDS[field].kind;
  if (kind === "flag") {
    if (typeof b.flag !== "boolean") return { error: "Wybierz: włącz albo wyłącz" };
    return { field, delta: null, flag: b.flag, reason };
  }
  const delta = Number(b.delta);
  if (!Number.isFinite(delta) || delta === 0) return { error: "Podaj kwotę inną niż 0 (minus odejmuje)" };
  if (kind === "coins" && (!Number.isInteger(delta) || Math.abs(delta) > MAX_COINS)) return { error: "Monety: liczba całkowita, najwyżej miliard" };
  if (kind === "pln" && (Math.abs(delta * 100 - Math.round(delta * 100)) > 1e-6 || Math.abs(delta) > MAX_PLN)) return { error: "PLN: do 2 miejsc po przecinku, najwyżej 10 000" };
  return { field, delta: kind === "pln" ? Math.round(delta * 100) / 100 : delta, flag: null, reason };
}

/** Real money: only the Owner corrects the PLN balance. */
export const ownerOnly = (field: EconomyField) => field === "pln_balance";

const DB_ERRORS: Record<string, string> = {
  insufficient_funds: "Saldo nie może zejść poniżej zera",
  user_not_found: "Nie ma takiego użytkownika",
  already_reverted: "Ta zmiana jest już cofnięta",
  is_revert: "Cofnięcia nie da się cofnąć, zrób nową korektę",
  not_found: "Nie ma takiej zmiany",
  bad_amount: "Nieprawidłowa kwota",
};

/** The Polish message for an exception raised by the SQL functions, or null. */
export function economyErrorMessage(message: string | undefined): string | null {
  const code = Object.keys(DB_ERRORS).find((key) => message?.includes(key));
  return code ? DB_ERRORS[code] : null;
}
