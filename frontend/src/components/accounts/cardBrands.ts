export const brands = [
  { id: "sber", names: /сбер|sber/i, bins: ["427683", "427901", "427644", "427601"], color: "#16864b", path: "M20 9a9 9 0 1 1-4-5M4 8l7 5 10-8" },
  { id: "vtb", names: /втб|vtb/i, bins: ["427229"], color: "#0756ca", path: "M7 6h15M5 12h15M3 18h15" },
  { id: "alfa", names: /альфа|alfa.bank/i, bins: ["415428"], color: "#d92d20", path: "M6 16l5-13h2l5 13M8 12h8M4 21h16" },
  { id: "tbank", names: /тинько|tinkoff|(?:^|\s)[тt][ -]?(банк|bank)/i, bins: ["521324"], color: "#ffdc31", path: "M4 8V5h16v3M12 5v15" },
] as const;

export function detectBrand(name: string, bin = "") {
  return brands.find(b => b.bins.some(prefix => bin.startsWith(prefix))) ?? brands.find(b => b.names.test(name));
}
