import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { archiveTag, createTag, deleteTag, fetchTags, renameTag } from "@/api/tags";

export function useTags() {
  return useQuery({ queryKey: ["tags"], queryFn: fetchTags });
}

export function useCreateTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createTag(name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tags"] }),
  });
}

export function useRenameTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) => renameTag(id, name),
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["tags"] }),
      queryClient.invalidateQueries({ queryKey: ["transactions"] }),
    ]),
  });
}

export function useArchiveTag() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) => archiveTag(id, archived),
    onSuccess: () => client.invalidateQueries({ queryKey: ["tags"] }),
  });
}

export function useDeleteTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteTag(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tags"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
  });
}
