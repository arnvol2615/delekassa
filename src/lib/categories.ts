export const CATEGORIES = [
  { name: "Mat", emoji: "🛒" },
  { name: "Bolig", emoji: "🏠" },
  { name: "Strøm", emoji: "⚡" },
  { name: "Transport", emoji: "🚗" },
  { name: "Restaurant", emoji: "🍽️" },
  { name: "Abonnement", emoji: "📺" },
  { name: "Husholdning", emoji: "🧴" },
  { name: "Ferie", emoji: "✈️" },
  { name: "Gaver", emoji: "🎁" },
  { name: "Annet", emoji: "📦" },
] as const;

export function categoryEmoji(name: string): string {
  return CATEGORIES.find((c) => c.name === name)?.emoji ?? "📦";
}

const KEYWORDS: [RegExp, string][] = [
  [/rema|kiwi|coop|meny|spar|joker|bunnpris|extra|obs|matbutikk|dagligvar|oda|bakeri/i, "Mat"],
  [/husleie|felleskost|lån|forsikring|kommunal/i, "Bolig"],
  [/strøm|tibber|fjordkraft|elvia|nettleie/i, "Strøm"],
  [/bensin|diesel|lading|parkering|bom|ruter|vy|buss|tog|taxi|circle k|esso|uno-x/i, "Transport"],
  [/restaurant|pizza|sushi|kafé|cafe|kaffe|middag ute|takeaway|foodora|wolt|burger/i, "Restaurant"],
  [/netflix|spotify|hbo|max|viaplay|disney|tv 2|internett|bredbånd|telia|telenor|ice/i, "Abonnement"],
  [/clas ohlson|jula|ikea|europris|normal|vaskemiddel|toalettpapir/i, "Husholdning"],
  [/fly|hotell|airbnb|ferie|hytte/i, "Ferie"],
  [/gave|bursdag|jul/i, "Gaver"],
];

/** Gjetter kategori fra beskrivelsen. Tidligere bruk av samme tekst vinner. */
export function guessCategory(description: string, history: Map<string, string>): string | null {
  const key = description.trim().toLowerCase();
  if (!key) return null;
  const fromHistory = history.get(key);
  if (fromHistory) return fromHistory;
  for (const [re, cat] of KEYWORDS) if (re.test(key)) return cat;
  return null;
}
