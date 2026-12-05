import { useCallback, useRef, useState } from "react";
import * as api from "./api";
import { rememberDraft, rememberedDraft } from "./store";

/** A note the API accepts on an item that has none yet; the review form treats it as empty. */
export const NO_NOTE = "(no note yet)";

export function noteOf(item: api.Item): string {
  return item.note === NO_NOTE ? "" : item.note;
}

export type DraftState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; batch: api.Batch | null }
  | { status: "error"; message: string; batch: api.Batch | null };

/**
 * The current draft batch, on the server. Loads the draft this browser last
 * used (or the newest one) when feedback mode starts, creates one only when
 * the first item arrives, and keeps the local copy in step after each write.
 */
export function useDraft() {
  const [state, setState] = useState<DraftState>({ status: "idle" });
  const batchRef = useRef<api.Batch | null>(null);

  const set = useCallback((batch: api.Batch | null) => {
    batchRef.current = batch;
    rememberDraft(batch?.status === "draft" ? batch.id : null);
    setState({ status: "ready", batch });
  }, []);

  const fail = useCallback((err: unknown) => {
    const message = api.describeError(err);
    setState({ status: "error", message, batch: batchRef.current });
    return message;
  }, []);

  const load = useCallback(async () => {
    setState({ status: "loading" });
    try {
      // Proposal drafts belong to the proposal form, never to the toolbar.
      const drafts = (await api.listDrafts()).filter((d) => api.kindOf(d) === "feedback");
      const remembered = rememberedDraft();
      const pick =
        drafts.find((d) => d.id === remembered) ??
        [...drafts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      set(pick ? await api.getBatch(pick.id) : null);
    } catch (err) {
      fail(err);
    }
  }, [set, fail]);

  const refresh = useCallback(
    async (id: string) => {
      set(await api.getBatch(id));
    },
    [set],
  );

  /** Adds an item (creating the draft first if needed), then its screenshot. Returns the item, or throws a message. */
  const add = useCallback(
    async (input: api.ItemInput, png?: Blob): Promise<api.Item> => {
      try {
        let batch = batchRef.current;
        if (!batch || batch.status !== "draft") {
          batch = await api.createBatch();
          set(batch);
        }
        let item = await api.addItem(batch.id, input);
        if (png) {
          try {
            item = await api.putScreenshot(batch.id, item.id, png);
          } finally {
            await refresh(batch.id);
          }
        } else {
          await refresh(batch.id);
        }
        return item;
      } catch (err) {
        throw new Error(fail(err));
      }
    },
    [set, refresh, fail],
  );

  const update = useCallback(
    async (itemId: string, patch: Partial<api.ItemInput>) => {
      const batch = batchRef.current;
      if (!batch) return;
      try {
        const item = await api.updateItem(batch.id, itemId, patch);
        const current = batchRef.current;
        if (current?.id === batch.id) {
          set({ ...current, items: current.items.map((i) => (i.id === item.id ? item : i)) });
        }
      } catch (err) {
        throw new Error(fail(err));
      }
    },
    [set, fail],
  );

  const remove = useCallback(
    async (itemId: string) => {
      const batch = batchRef.current;
      if (!batch) return;
      try {
        await api.removeItem(batch.id, itemId);
        await refresh(batch.id);
      } catch (err) {
        throw new Error(fail(err));
      }
    },
    [refresh, fail],
  );

  /** Sends the draft. Afterwards there is no current draft; the next item starts a new one. */
  const submit = useCallback(async (): Promise<api.Batch> => {
    const batch = batchRef.current;
    if (!batch) throw new Error("Add at least one item first.");
    try {
      const sent = await api.submitBatch(batch.id);
      set(null);
      return sent;
    } catch (err) {
      throw new Error(fail(err));
    }
  }, [set, fail]);

  const batch = state.status === "ready" || state.status === "error" ? state.batch : null;
  return { state, batch, load, add, update, remove, submit };
}
