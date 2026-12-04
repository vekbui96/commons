/**
 * AI privacy: which non-Claude AI providers may receive private resume data
 * (docs/api-contract.md, "AI privacy"). Off by default; turning one on asks
 * first, turning one off doesn't. Unknown (loading, failed, not installed)
 * always shows off and disabled.
 */
import { useCallback, useEffect, useState } from "react";
import type { AiPrivacy, AiPrivacyProvider } from "@/api/client";
import { Button } from "@/ui";
import { errorMessage, useAiApi } from "./api";
import { when } from "./labels";

/** What Ve calls each provider here; anything new falls back to the API's label. */
const NAMES: Record<string, string> = {
  codex: "ChatGPT (OpenAI)",
  ollama: "Local model (Ollama)",
};

/** Shown while the real list is loading or unavailable. */
const FALLBACK: AiPrivacyProvider[] = [
  { id: "codex", label: "codex", privateData: false, fixed: false, enabled: false },
  { id: "ollama", label: "ollama", privateData: false, fixed: false, enabled: false },
];

const providerName = (p: Pick<AiPrivacyProvider, "id" | "label">) => NAMES[p.id] ?? p.label;

function ConfirmOn({
  provider,
  busy,
  onAllow,
  onCancel,
}: {
  provider: AiPrivacyProvider;
  busy: boolean;
  onAllow: () => void;
  onCancel: () => void;
}) {
  const name = providerName(provider);
  const where =
    provider.id === "ollama"
      ? "the local Ollama model on the server"
      : provider.id === "codex"
        ? "OpenAI's servers"
        : `${name}'s servers`;
  return (
    <div className="rta-confirm" role="group" aria-label={`Allow ${name}?`}>
      <p>
        Turn on {name}? Your resume text, answers and saved facts will be sent to {where} whenever a resume
        step uses it.
      </p>
      {provider.id === "codex" && (
        <p>
          First, in ChatGPT, open Settings, then Data controls, and turn off “Improve the model for everyone”.
        </p>
      )}
      <div className="rta-actions">
        <Button variant="danger" disabled={busy} onClick={onAllow}>
          Yes, allow {name}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel} autoFocus>
          Keep it off
        </Button>
      </div>
    </div>
  );
}

export function AiPrivacySection({ onToast }: { onToast: (m: string) => void }) {
  const api = useAiApi();
  const [data, setData] = useState<AiPrivacy | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api.aiPrivacy().then(
      (d) => {
        setData(d);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, [api]);

  useEffect(load, [load]);

  const set = async (p: AiPrivacyProvider, allowed: boolean) => {
    setBusy(true);
    setError("");
    try {
      setData(await api.setAiPrivacy(p.id, allowed));
      setConfirming(null);
      onToast(allowed ? `${providerName(p)} may now get resume data.` : `${providerName(p)} switched off.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const usable = data !== null && data.installed && !failed;
  const switches = data && !failed ? data.providers.filter((p) => !p.fixed) : FALLBACK;
  // Claude is always allowed (the contract's fixed provider), so it can be named before the list loads.
  const fixed =
    data && !failed && data.providers.some((p) => p.fixed)
      ? data.providers.filter((p) => p.fixed)
      : [{ id: "claude", label: "Claude (Anthropic)" }];

  return (
    <section className="rta-context rta-privacy" aria-labelledby="rta-privacy-title">
      <h2 id="rta-privacy-title" className="rta-h2">
        AI privacy
      </h2>
      <p className="rta-muted">
        Which AI services may get your private resume data.
        {` ${fixed.map(providerName).join(", ")} always does.`} The others are off until you turn them on.
      </p>
      <p className="rta-muted">
        Resume steps use Claude only for now, so these switches change nothing until a step lists another
        provider.
      </p>

      {failed && (
        <p className="rta-note" role="status">
          This setting isn't available yet. The switches stay off and can't be changed until the server has
          it.
        </p>
      )}
      {!failed && !data && (
        <p className="rta-muted" role="status">
          Checking the switches…
        </p>
      )}
      {!failed && data && !data.installed && (
        <p className="rta-note" role="status">
          Run the runner install on the server to enable these switches.
        </p>
      )}

      <ul className="rta-switches">
        {switches.map((p) => {
          const name = providerName(p);
          const on = usable && p.privateData;
          const last = usable ? data.history.find((h) => h.provider === p.id) : undefined;
          return (
            <li key={p.id} className="rta-switch-row">
              <label className="rta-check rta-switch">
                <input
                  type="checkbox"
                  role="switch"
                  checked={on}
                  disabled={!usable || busy}
                  onChange={(e) => {
                    setError("");
                    if (e.target.checked) setConfirming(p.id);
                    else void set(p, false);
                  }}
                />
                <span>{name}</span>
                <span className="rta-badge" data-tone={on ? "ok" : undefined}>
                  {on ? "On" : "Off"}
                </span>
              </label>
              {usable && !p.enabled && <p className="rta-muted">Not in use on the server.</p>}
              {last && when(last.at) && (
                <p className="rta-muted">
                  Turned {last.allowed ? "on" : "off"} {when(last.at)}.
                </p>
              )}
              {confirming === p.id && usable && (
                <ConfirmOn
                  provider={p}
                  busy={busy}
                  onAllow={() => void set(p, true)}
                  onCancel={() => setConfirming(null)}
                />
              )}
            </li>
          );
        })}
      </ul>

      {error && (
        <p className="rta-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
