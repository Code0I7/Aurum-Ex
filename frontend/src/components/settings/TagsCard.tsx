import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { Input } from "@/components/ui/Input";
import { useArchiveTag, useCreateTag, useDeleteTag, useRenameTag, useTags } from "@/hooks/useTags";
import { useTranslation } from "@/lib/i18n";
import type { Tag } from "@/types";

export function TagsCard() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const tags = useTags();
  const create = useCreateTag();
  const rename = useRenameTag();
  const remove = useDeleteTag();
  const [editing, setEditing] = useState<Tag | null>(null);
  const [name, setName] = useState("");
  const archive = useArchiveTag();
  const busy = archive.isPending || create.isPending || rename.isPending || remove.isPending;

  function edit(tag: Tag | null) {
    create.reset();
    rename.reset();
    remove.reset();
    setEditing(tag);
    setName(tag?.name ?? "");
  }

  return (
    <Card>
      <CardHeader><CardTitle>{t("settings.tags")}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <form className="flex flex-wrap gap-2" onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim() || busy) return;
          const options = { onSuccess: () => edit(null) };
          if (editing) rename.mutate({ id: editing.id, name: name.trim() }, options);
          else create.mutate(name.trim(), options);
        }}>
          <Input className="min-w-0" aria-label={t("settings.tagName")} placeholder={t("settings.tagName")}
            value={name} onChange={(event) => setName(event.target.value)} maxLength={50} required disabled={busy} />
          <Button type="submit" disabled={busy || !name.trim()}>
            {t(editing ? "common.save" : "settings.createTag")}
          </Button>
          {editing && <Button type="button" variant="ghost" disabled={busy} onClick={() => edit(null)}>{t("common.cancel")}</Button>}
        </form>
        <ul className="space-y-2">
          {tags.data?.map((tag) => (
            <li key={tag.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 break-all">{tag.name}</span>
              {tag.is_archived && <span className="text-xs text-text-muted">{t("directories.archivedMark")}</span>}
              <Button variant="ghost" disabled={busy} onClick={() => archive.mutate({ id: tag.id, archived: !tag.is_archived })}>
                {t(tag.is_archived ? "directories.restore" : "directories.archive")}
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => edit(tag)}>{t("common.edit")}</Button>
              <Button variant="ghost" disabled={busy} onClick={async () => {
                if (await confirm({ message: t("settings.deleteTag", { name: tag.name }), tone: "danger" })) {
                  remove.mutate(tag.id, { onSuccess: () => { if (editing?.id === tag.id) edit(null); } });
                }
              }}>{t("common.delete")}</Button>
            </li>
          ))}
        </ul>
        {(tags.isError || archive.isError || create.isError || rename.isError || remove.isError) && (
          <p role="alert" className="text-sm text-danger">{t("settings.tagError")}</p>
        )}
      </CardContent>
    </Card>
  );
}
