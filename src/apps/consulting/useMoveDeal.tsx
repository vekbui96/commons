import { useState } from "react";
import type { ConsultingApi } from "./api";
import { LostReasonDialog } from "./LostReasonDialog";
import { errorText, STAGE_LABEL } from "./model";
import type { Deal, LostReason, Stage } from "./types";

/**
 * Moving a deal: POST /deals/:id/stage. "Lost" first asks for a reason
 * (LostReasonDialog). `dialog` must be rendered by the caller.
 */
export function useMoveDeal(
  api: ConsultingApi,
  onMoved: (deal: Deal) => void,
  say: (message: string, tone?: "ok" | "danger") => void,
) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [losing, setLosing] = useState<Deal | null>(null);

  const send = async (deal: Deal, stage: Stage, lost?: { lostReason: LostReason; lostNote?: string }) => {
    setBusyId(deal.id);
    try {
      const res = await api.moveDeal(deal.id, stage, lost);
      say(`${deal.title}: ${STAGE_LABEL[stage]}`, "ok");
      onMoved(res.deal);
    } catch (err) {
      say(errorText(err), "danger");
    } finally {
      setBusyId(null);
    }
  };

  const move = (deal: Deal, stage: Stage) => {
    if (stage === "lost") setLosing(deal);
    else void send(deal, stage);
  };

  const dialog = (
    <LostReasonDialog
      dealTitle={losing?.title ?? null}
      onCancel={() => setLosing(null)}
      onConfirm={(reason, note) => {
        const deal = losing;
        setLosing(null);
        if (deal)
          void send(deal, "lost", note ? { lostReason: reason, lostNote: note } : { lostReason: reason });
      }}
    />
  );

  return { move, busyId, dialog };
}
