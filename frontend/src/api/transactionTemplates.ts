import { api } from "@/api/client";

export const templatePath = "/transaction-templates";
const legacyKey = "aurum:transaction-templates";

export interface StoredTemplate<T> {
  id: string;
  name: string;
  draft: T;
}

export async function migrateTemplates() {
  const raw = localStorage.getItem(legacyKey);
  if (!raw) return;
  const legacy: Array<{ id: string; name: string }> = JSON.parse(raw);
  if (legacy.length) {
    await api.post<void>(templatePath, legacy.map(({ id, name, ...draft }) => ({ id, name, draft })));
  }
  // Another tab may have written a new template during the request.
  if (localStorage.getItem(legacyKey) === raw) localStorage.removeItem(legacyKey);
}
