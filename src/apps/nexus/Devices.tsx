import { useCallback, useRef, useState } from "react";
import { Button, Field, Input, Toast, useToast } from "@/ui";
import type { NexusApi } from "./api";
import { Badge, ErrorLine, Loaded, SectionHead } from "./bits";
import { ago, provisionCommand, stamp } from "./model";
import type { CreatedDevice, Device } from "./types";
import { useLoad } from "./useLoad";

/** The one-time secret panel: copy it now, it never comes back. */
function NewSecret({ created, onDone }: { created: CreatedDevice; onDone: () => void }) {
  const { show, toast } = useToast();
  const field = useRef<HTMLInputElement>(null);
  const line = provisionCommand(created.device.id, created.secret);
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      show(`${what} copied`, "ok");
    } catch {
      field.current?.select();
      show("Couldn't copy. The secret is selected: copy it by hand.", "warn");
    }
  };
  return (
    <div className="ui-notice ui-notice--warn nx-secret" role="alert" aria-labelledby="nx-secret-title">
      <p className="ui-notice__title" id="nx-secret-title">
        Save the secret for {created.device.name} now
      </p>
      <p className="ui-notice__text">
        This secret won't be shown again. If it's lost, revoke the device and make a new one.
      </p>
      <Field label={`Device secret for ${created.device.id}`}>
        <Input
          ref={field}
          className="num"
          readOnly
          value={created.secret}
          onFocus={(e) => e.currentTarget.select()}
        />
      </Field>
      <div className="nx-actions">
        <Button onClick={() => void copy(created.secret, "Secret")}>Copy secret</Button>
        <Button variant="secondary" onClick={() => void copy(line, "Command")}>
          Copy provisioning command
        </Button>
      </div>
      <p className="ui-notice__text">
        On the device, with it plugged in over USB, send this over the serial console:
      </p>
      <pre className="nx-code">
        <code>{`provision ${created.device.id} <secret>`}</code>
      </pre>
      <p className="ui-notice__text nx-muted">
        Placeholder: the firmware's provisioning command isn't final yet, so check the Nexus firmware notes
        before relying on it.
      </p>
      <Button variant="secondary" onClick={onDone}>
        I've saved it
      </Button>
      <Toast {...toast} />
    </div>
  );
}

function DeviceRow({
  device,
  now,
  onRevoke,
}: {
  device: Device;
  now: number;
  onRevoke: (d: Device) => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const revoke = async () => {
    setBusy(true);
    setError(null);
    try {
      await onRevoke(device);
      setConfirming(false);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="nx-row" aria-label={device.name}>
      <div className="nx-row__main">
        <p className="nx-row__title">
          {device.name}{" "}
          {device.revokedAt ? <Badge tone="danger">Revoked</Badge> : <Badge tone="ok">Active</Badge>}
        </p>
        <p className="nx-row__meta">
          <span className="num">{device.id}</span> · last seen{" "}
          <span title={device.lastSeenAt ? stamp(device.lastSeenAt) : undefined}>
            {ago(device.lastSeenAt, now)}
          </span>
          {device.revokedAt && <> · revoked {ago(device.revokedAt, now)}</>}
        </p>
      </div>
      {!device.revokedAt && !confirming && (
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          Revoke
        </Button>
      )}
      {confirming && (
        <div className="nx-confirm" role="group" aria-label={`Revoke ${device.name}?`}>
          <p className="nx-confirm__text">
            Revoke {device.name}? It can't sign in again and its undelivered messages are dropped.
          </p>
          <div className="nx-actions">
            <Button variant="danger" onClick={() => void revoke()} disabled={busy}>
              {busy ? "Revoking…" : "Revoke device"}
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      <ErrorLine error={error} />
    </li>
  );
}

export function Devices({ api, now, disabled }: { api: NexusApi; now: number; disabled: boolean }) {
  const fetcher = useCallback(() => api.devices(), [api]);
  const { load, reload } = useLoad(fetcher);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<unknown>(null);
  const [created, setCreated] = useState<CreatedDevice | null>(null);

  const create = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setCreating(true);
    setCreateError(null);
    try {
      setCreated(await api.createDevice(trimmed));
      setName("");
      reload();
    } catch (err) {
      setCreateError(err);
    } finally {
      setCreating(false);
    }
  };
  const revoke = async (d: Device) => {
    await api.revokeDevice(d.id);
    reload();
  };

  return (
    <section className="nx-section" aria-labelledby="nx-devices">
      <SectionHead id="nx-devices" title="Devices" onRefresh={reload} />
      {created && <NewSecret created={created} onDone={() => setCreated(null)} />}
      <Loaded load={load} what="devices" retry={reload}>
        {({ devices }) =>
          devices.length === 0 ? (
            <p className="nx-muted">No devices yet. Add one below to get its secret.</p>
          ) : (
            <ul className="nx-rows" aria-label="Devices">
              {devices.map((d) => (
                <DeviceRow key={d.id} device={d} now={now} onRevoke={revoke} />
              ))}
            </ul>
          )
        }
      </Loaded>
      <form
        className="nx-form nx-form--inline"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <Field label="New device name">
          <Input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder="Desk unit"
          />
        </Field>
        <Button type="submit" disabled={creating || !name.trim()}>
          {creating ? "Adding…" : "Add device"}
        </Button>
      </form>
      {disabled && (
        <p className="nx-muted">Nexus is disabled on the server, so new devices can't get a secret yet.</p>
      )}
      <ErrorLine error={createError} />
    </section>
  );
}
