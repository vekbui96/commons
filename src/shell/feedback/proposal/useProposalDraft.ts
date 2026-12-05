import { useCallback, useRef, useState } from "react";
import * as api from "../api";
import { rememberProposal, rememberedProposal, sameProposal } from "./form";

export type ProposalDraftState =
  { status: "loading" } | { status: "ready" } | { status: "error"; message: string };

/**
 * The proposal draft for one visibility, on the server (a feedback batch with
 * kind "app-proposal"). Loads the draft this browser last used (or the newest
 * one), creates one on the first save, and keeps the local copy in step.
 */
export function useProposalDraft(visibility: api.ProposalVisibility) {
  const [state, setState] = useState<ProposalDraftState>({ status: "loading" });
  const [batch, setBatchState] = useState<api.Batch | null>(null);
  const batchRef = useRef<api.Batch | null>(null);

  const set = useCallback(
    (next: api.Batch | null) => {
      batchRef.current = next;
      rememberProposal(visibility, next?.status === "draft" ? next.id : null);
      setBatchState(next);
    },
    [visibility],
  );

  /** Turns an API error into a plain sentence (shown, and thrown to the caller). */
  const fail = useCallback((err: unknown): Error => {
    const message = api.describeError(err);
    setState({ status: "error", message });
    return new Error(message);
  }, []);

  const load = useCallback(async (): Promise<api.Batch | null> => {
    setState({ status: "loading" });
    try {
      const drafts = (await api.listDrafts()).filter(
        (d) => api.kindOf(d) === "app-proposal" && d.proposal?.visibility === visibility,
      );
      const remembered = rememberedProposal(visibility);
      const pick =
        drafts.find((d) => d.id === remembered) ??
        [...drafts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      const loaded = pick ? await api.getBatch(pick.id) : null;
      set(loaded);
      setState({ status: "ready" });
      return loaded;
    } catch (err) {
      fail(err);
      return null;
    }
  }, [visibility, set, fail]);

  // Saves run one after another, so two quick saves (a blur, then a click) never create two drafts.
  const saving = useRef<Promise<unknown>>(Promise.resolve());

  /** Creates the draft, or saves its proposal if it changed. Returns the draft. */
  const save = useCallback(
    (proposal: api.Proposal): Promise<api.Batch> => {
      const run = async (): Promise<api.Batch> => {
        try {
          const current = batchRef.current;
          let next: api.Batch;
          if (!current || current.status !== "draft") next = await api.createProposal(proposal);
          else if (sameProposal(current.proposal, proposal)) return current;
          else next = { ...(await api.updateProposal(current.id, proposal)), items: current.items };
          set(next);
          setState({ status: "ready" });
          return next;
        } catch (err) {
          throw fail(err);
        }
      };
      const result = saving.current.then(run, run);
      saving.current = result.catch(() => undefined);
      return result;
    },
    [set, fail],
  );

  const refresh = useCallback(async (id: string) => set(await api.getBatch(id)), [set]);

  /** Adds a sketch (a screenshot with a placeholder note) to the saved draft. */
  const addSketch = useCallback(
    async (draft: api.Batch, input: api.ItemInput, png: Blob): Promise<api.Item> => {
      try {
        let item = await api.addItem(draft.id, input);
        try {
          item = await api.putScreenshot(draft.id, item.id, png);
        } finally {
          await refresh(draft.id);
        }
        return item;
      } catch (err) {
        throw fail(err);
      }
    },
    [refresh, fail],
  );

  const updateNote = useCallback(
    async (itemId: string, note: string) => {
      const current = batchRef.current;
      if (!current) return;
      try {
        const item = await api.updateItem(current.id, itemId, { note });
        const latest = batchRef.current;
        if (latest?.id === current.id) {
          set({ ...latest, items: latest.items.map((i) => (i.id === item.id ? item : i)) });
        }
      } catch (err) {
        throw fail(err);
      }
    },
    [set, fail],
  );

  const removeSketch = useCallback(
    async (itemId: string) => {
      const current = batchRef.current;
      if (!current) return;
      try {
        await api.removeItem(current.id, itemId);
        await refresh(current.id);
      } catch (err) {
        throw fail(err);
      }
    },
    [refresh, fail],
  );

  /** Sends the draft to the Commons loop. Afterwards there is no current draft. */
  const submit = useCallback(
    async (id: string): Promise<api.Batch> => {
      try {
        const sent = await api.submitBatch(id);
        set(null);
        return sent;
      } catch (err) {
        throw fail(err);
      }
    },
    [set, fail],
  );

  return { state, batch, load, save, addSketch, updateNote, removeSketch, submit };
}
