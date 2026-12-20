import type { CardScheme } from "@/types";

export const brands = [
  { id: "sber", names: /сбер|sber/i, bins: ["427683", "427901", "427644", "427601"], color: "#16864b", path: "M20 9a9 9 0 1 1-4-5M4 8l7 5 10-8" },
  { id: "vtb", names: /втб|vtb/i, bins: ["427229"], color: "#0756ca", path: "M7 6h15M5 12h15M3 18h15" },
  { id: "alfa", names: /альфа|alfa.bank/i, bins: ["415428"], color: "#d92d20", path: "M6 16l5-13h2l5 13M8 12h8M4 21h16" },
  { id: "tbank", names: /тинько|tinkoff|(?:^|\s)[тt][ -]?(банк|bank)/i, bins: ["521324"], color: "#ffdc31", path: "M4 8V5h16v3M12 5v15" },
] as const;

export function detectBrand(name: string, bin = "") {
  return brands.find(b => b.bins.some(prefix => bin.startsWith(prefix))) ?? brands.find(b => b.names.test(name));
}

// Prefixes are hints only. Co-branded and ambiguous ranges need manual selection.
// Reference: https://github.com/braintree/credit-card-type/blob/main/src/lib/card-types.ts
export function detectScheme(bin: string): CardScheme | null {
  if (!/^[0-9]{6}(?:[0-9]{2})?$/.test(bin)) return null;
  const prefix = Number(bin.slice(0, 4));
  if (prefix >= 2200 && prefix <= 2204) return "mir";
  if (/^5[1-5]/.test(bin) || (prefix >= 2221 && prefix <= 2720)) return "mastercard";
  if (bin.startsWith("4")) return "visa";
  if (/^3[47]/.test(bin)) return "amex";
  if (prefix >= 3528 && prefix <= 3589) return "jcb";
  if (/^(6011|64[4-9]|65)/.test(bin)) return "discover";
  if (/^(620|62[3-6]|627[026]|628[2-9]|629[12])/.test(bin) ||
      (prefix >= 8100 && prefix <= 8171) ||
      (bin.startsWith("621") && !/^621(83|9[89])/.test(bin))) return "unionpay";
  return null;
}
