const COUNT_PATTERN = /(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s*(?:万|亿|千|k|m)?)/gi;

export function parseCount(text: string): number | null {
  const match = text.match(COUNT_PATTERN)?.at(-1)?.replace(/\s/g, "");
  if (match === undefined) return null;
  const normalized = match.toLowerCase().replace(/,/g, "");
  const amount = Number.parseFloat(normalized);
  if (!Number.isFinite(amount)) return null;
  if (normalized.endsWith("亿")) return Math.round(amount * 100_000_000);
  if (normalized.endsWith("万")) return Math.round(amount * 10_000);
  if (normalized.endsWith("千") || normalized.endsWith("k")) return Math.round(amount * 1_000);
  if (normalized.endsWith("m")) return Math.round(amount * 1_000_000);
  return amount;
}

/** Douyin's compact count style: no separators, and 万/亿 with one decimal. */
export function formatCount(count: number): string {
  const value = Math.max(0, Math.round(count));
  const compact = (unitValue: number, unit: string): string => {
    const rounded = (unitValue + Number.EPSILON).toFixed(1).replace(/\.0$/, "");
    return `${rounded}${unit}`;
  };
  if (value >= 100_000_000) return compact(value / 100_000_000, "亿");
  if (value >= 10_000) return compact(value / 10_000, "万");
  return String(value);
}
