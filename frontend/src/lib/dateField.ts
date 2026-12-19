export function displayDate(iso: string) {
  return iso.split("-").reverse().join(".");
}

export function parseDateInput(text: string): string | null {
  if (!text) return "";
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text);
  if (!match || match[3] === "0000") return null;
  const iso = match[3] + "-" + match[2] + "-" + match[1];
  const date = new Date(iso + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

export function maskDateInput(text: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return displayDate(text);
  if (/^\d+$/.test(text)) {
    return [text.slice(0, 2), text.slice(2, 4), text.slice(4)].filter(Boolean).join(".");
  }
  return text.replace(/[/\-]/g, ".").replace(/^(\d{2}\.\d{2})(\d+)$/, "$1.$2");
}
