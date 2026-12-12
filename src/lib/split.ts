import { allocate, parseKr } from "./money";
import type { SplitMode } from "./types";

export type SplitState = {
  mode: SplitMode;
  /** Deltakere ved lik fordeling */
  participants: Set<string>;
  /** Tekstfelt per person for eksakt beløp / prosent / andeler */
  values: Record<string, string>;
};

export type ShareRow = { user_id: string; amount_cents: number; weight: number | null };

export type SplitResult = { shares: ShareRow[]; error: string | null; hint: string | null };

const parseNum = (s: string | undefined) => {
  const n = parseFloat((s ?? "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export function computeSplit(amount: number | null, memberIds: string[], st: SplitState): SplitResult {
  if (!amount || amount <= 0) return { shares: [], error: "Skriv inn et beløp", hint: null };

  if (st.mode === "equal") {
    const ids = memberIds.filter((id) => st.participants.has(id));
    if (ids.length === 0) return { shares: [], error: "Velg minst én person", hint: null };
    const parts = allocate(amount, ids.map(() => 1));
    return { shares: ids.map((id, i) => ({ user_id: id, amount_cents: parts[i], weight: null })), error: null, hint: null };
  }

  if (st.mode === "exact") {
    const shares = memberIds.map((id) => ({
      user_id: id,
      amount_cents: parseKr(st.values[id] || "0") ?? NaN,
      weight: null,
    }));
    if (shares.some((s) => Number.isNaN(s.amount_cents))) return { shares: [], error: "Ugyldig beløp", hint: null };
    const sum = shares.reduce((a, s) => a + s.amount_cents, 0);
    const diff = amount - sum;
    if (diff !== 0) {
      const kr = (Math.abs(diff) / 100).toFixed(2).replace(".", ",");
      return { shares: [], error: diff > 0 ? `${kr} kr gjenstår å fordele` : `${kr} kr for mye`, hint: null };
    }
    return { shares: shares.filter((s) => s.amount_cents > 0), error: null, hint: null };
  }

  const weights = memberIds.map((id) => parseNum(st.values[id]));
  const total = weights.reduce((a, b) => a + b, 0);
  if (st.mode === "percent" && Math.abs(total - 100) > 0.001) {
    return { shares: [], error: `Prosentene summerer til ${+total.toFixed(2)} %, må være 100 %`, hint: null };
  }
  if (total <= 0) return { shares: [], error: "Fyll inn andeler", hint: null };
  const parts = allocate(amount, weights);
  return {
    shares: memberIds
      .map((id, i) => ({ user_id: id, amount_cents: parts[i], weight: weights[i] }))
      .filter((s) => s.weight > 0),
    error: null,
    hint: null,
  };
}
