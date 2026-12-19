import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { migrateTemplates, templatePath, type StoredTemplate } from "@/api/transactionTemplates";

const queryKey = ["transaction-templates"];

export function useTransactionTemplates<T>(enabled: boolean) {
  const client = useQueryClient();
  const templates = useQuery({
    queryKey,
    enabled,
    queryFn: async () => {
      await migrateTemplates();
      return api.get<StoredTemplate<T>[]>(templatePath);
    },
  });
  const update = useMutation({
    mutationFn: (entry: StoredTemplate<T> | string) =>
      typeof entry === "string"
        ? api.delete<void>(templatePath + "/" + encodeURIComponent(entry))
        : api.post<void>(templatePath, [entry]),
    onSuccess: () => client.invalidateQueries({ queryKey }),
  });
  return { templates, update };
}
