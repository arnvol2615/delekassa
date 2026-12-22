export function todayISO(): string {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

export function formatDate(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  const today = todayISO();
  if (iso === today) return "I dag";
  const y = new Date(today + "T12:00:00");
  y.setDate(y.getDate() - 1);
  if (iso === y.toISOString().slice(0, 10)) return "I går";
  return d.toLocaleDateString("nb-NO", {
    day: "numeric",
    month: "short",
    year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

export function monthLabel(iso: string): string {
  const d = new Date(iso.slice(0, 7) + "-15T12:00:00");
  const s = d.toLocaleDateString("nb-NO", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Kort dato til datokolonnen, f.eks. "Des" og "16". Året er med bare når det ikke er i år. */
export function shortDate(iso: string): { month: string; day: string; year: string | null } {
  const d = new Date(iso.slice(0, 10) + "T12:00:00");
  const m = d.toLocaleDateString("nb-NO", { month: "short" }).replace(".", "").slice(0, 3);
  return {
    month: m.charAt(0).toUpperCase() + m.slice(1),
    day: String(d.getDate()),
    year: d.getFullYear() === new Date().getFullYear() ? null : String(d.getFullYear()),
  };
}
