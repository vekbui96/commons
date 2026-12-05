import type { Item, ItemInput } from "./api";
import { noteOf } from "./useDraft";

/** What the review form holds for one item while it is being edited. */
export interface Edit {
  note: string;
  app: string;
  part: string;
}

export const editOf = (item: Item): Edit => ({
  note: noteOf(item),
  app: item.area?.app ?? "other",
  part: item.area?.part ?? "",
});

/** The fields of an edit that differ from the saved item, as a PATCH body (an empty note is never sent). */
export function changesOf(item: Item, edit: Edit): Partial<ItemInput> {
  const patch: Partial<ItemInput> = {};
  const note = edit.note.trim();
  if (note && note !== item.note) patch.note = note;
  const part = edit.part.trim() || null;
  if (edit.app !== item.area?.app || part !== (item.area?.part ?? null)) patch.area = { app: edit.app, part };
  return patch;
}
