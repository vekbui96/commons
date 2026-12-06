import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { API_BASE } from "@/api/client";
import { NeedsApi, Toast, useToast } from "@/ui";
import { makeApi, type ConsultingApi } from "./api";
import { ClientPage } from "./ClientPage";
import { DealPage } from "./DealPage";
import { localDate } from "./model";
import { Overview } from "./Overview";
import "./consulting.css";

export interface ConsultingProps {
  api: ConsultingApi;
  /** The local date (tests pin it); default: the browser's today. */
  today?: string;
}

/** The tab's screens, picked by `?deal=<id>`, `?client=<id>` or `?view=clients` after `#/apps/consulting`. */
export function Consulting({ api, today: pinned }: ConsultingProps) {
  const [params, setParams] = useSearchParams();
  const { show, toast } = useToast();
  const today = pinned ?? localDate();
  const say = (message: string, tone?: "ok" | "danger") => show(message, tone);
  const go = (next: Record<string, string>) => {
    setParams(next);
    window.scrollTo?.({ top: 0 });
  };
  const deal = params.get("deal");
  const client = params.get("client");
  const view = params.get("view") === "clients" ? "clients" : "pipeline";
  const home = () => go(view === "clients" ? { view } : {});

  return (
    <div className="cs">
      {deal ? (
        <DealPage
          key={deal}
          api={api}
          id={deal}
          today={today}
          say={say}
          onBack={home}
          onOpenClient={(id) => go({ client: id })}
        />
      ) : client ? (
        <ClientPage
          key={client}
          api={api}
          id={client}
          today={today}
          say={say}
          onBack={home}
          onOpenDeal={(id) => go({ deal: id })}
        />
      ) : (
        <Overview
          api={api}
          today={today}
          view={view}
          say={say}
          onView={(v) => setParams(v === "clients" ? { view: v } : {})}
          onOpenDeal={(id) => go({ deal: id })}
          onOpenClient={(id) => go({ client: id })}
        />
      )}
      <Toast {...toast} />
    </div>
  );
}

export default function ConsultingApp() {
  const api = useMemo(() => makeApi(API_BASE), []);
  return (
    <NeedsApi base={API_BASE}>
      <Consulting api={api} />
    </NeedsApi>
  );
}
