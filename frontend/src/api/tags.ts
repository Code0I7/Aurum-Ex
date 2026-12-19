import { api } from "@/api/client";
import type { Tag } from "@/types";

export function fetchTags() {
  return api.get<Tag[]>("/tags");
}

export function createTag(name: string) {
  return api.post<Tag>("/tags", { name });
}

export function renameTag(id: number, name: string) {
  return api.patch<Tag>(`/tags/${id}`, { name });
}

export function archiveTag(id: number, archived: boolean) {
  return api.put<Tag>(`/tags/${id}/archive`, { is_archived: archived });
}

export function deleteTag(id: number) {
  return api.delete<void>(`/tags/${id}`);
}
