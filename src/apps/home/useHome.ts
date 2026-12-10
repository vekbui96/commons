/**
 * The home app's live state: GET /devices first, then the SSE stream (with its
 * own reconnect when the browser gives up), and actions with an optimistic guess
 * that is rolled back on error. Every failure ends up in `loadError`, `stream`
 * or `errors`, never dropped.
 */
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ApiError } from "@/api/client";
import type { HomeApi } from "./api";
import { errorText, homeReducer, optimistic, parseStreamEvent, type HomeEvent } from "./model";
import type { ActionName, Device, DevicesBody } from "./types";

export type Phase = "loading" | "ready" | "not_configured" | "error";
/** live: the stream is open; connecting: first try or a retry is under way; down: waiting to retry. */
export type StreamState = "connecting" | "live" | "down";

const STREAM_EVENTS = ["snapshot", "device", "removed", "hub"] as const;
/** EventSource.CLOSED (the constant isn't on the fake). */
const CLOSED = 2;
const RETRY_MIN_MS = 2000;
const RETRY_MAX_MS = 30_000;

function reducer(state: DevicesBody | null, event: HomeEvent): DevicesBody | null {
  if (event.type === "snapshot") return event.body;
  return state === null ? null : homeReducer(state, event);
}

export function useHome(api: HomeApi) {
  const [data, dispatch] = useReducer(reducer, null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [loadError, setLoadError] = useState<unknown>(null);
  const [stream, setStream] = useState<StreamState>("connecting");
  const [streamNote, setStreamNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Record<string, number>>({});
  const [tick, setTick] = useState(0);
  const dataRef = useRef(data);
  dataRef.current = data;

  /** GET /devices; returns whether the stream should (keep) run(ning). */
  const load = useCallback(async (): Promise<boolean> => {
    try {
      const body = await api.devices();
      dispatch({ type: "snapshot", body });
      setLoadError(null);
      setPhase(body.hub.configured ? "ready" : "not_configured");
      return body.hub.configured;
    } catch (err) {
      if (err instanceof ApiError && err.code === "hub_not_configured") {
        setPhase("not_configured");
        return false;
      }
      setLoadError(err);
      // Keep showing what we had (marked by the stream state) when there was something.
      setPhase(dataRef.current === null ? "error" : "ready");
      return dataRef.current !== null;
    }
  }, [api]);

  useEffect(() => {
    let alive = true;
    let source: ReturnType<HomeApi["events"]> | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = RETRY_MIN_MS;

    const open = () => {
      if (!alive) return;
      setStream("connecting");
      const es = api.events();
      source = es;
      es.onopen = () => {
        if (!alive) return;
        delay = RETRY_MIN_MS;
        setStream("live");
        setStreamNote(null);
      };
      for (const type of STREAM_EVENTS) {
        es.addEventListener(type, (ev) => {
          if (!alive) return;
          const event = parseStreamEvent(type, ev.data);
          if (event) {
            dispatch(event);
            if (event.type === "snapshot") setLoadError(null);
          } else {
            // A message we can't read: say so and reload the whole state.
            setStreamNote("A live update couldn't be read, so the page reloaded the devices.");
            void load();
          }
        });
      }
      es.onerror = () => {
        if (!alive) return;
        if (es.readyState !== CLOSED) {
          // The browser retries by itself.
          setStream("connecting");
          return;
        }
        // The browser gave up (a non-200 answer such as too_many_streams): find out why, then retry.
        es.close();
        setStream("down");
        void load().then((keep) => {
          if (!alive) return;
          if (!keep) {
            setStreamNote(null);
            return;
          }
          setStreamNote(`Live updates stopped. Trying again in ${Math.round(delay / 1000)} s.`);
          timer = setTimeout(open, delay);
          delay = Math.min(delay * 2, RETRY_MAX_MS);
        });
      };
    };

    void load().then((keep) => {
      if (alive && keep) open();
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      source?.close();
    };
  }, [api, load, tick]);

  const act = useCallback(
    async (device: Device, action: ActionName, params?: Record<string, number | string>) => {
      const guess = optimistic(device, action, params);
      if (guess) dispatch({ type: "optimistic", device: guess });
      setErrors(({ [device.id]: _dropped, ...rest }) => rest);
      setPending((p) => ({ ...p, [device.id]: (p[device.id] ?? 0) + 1 }));
      try {
        const res = await api.action(device.id, params ? { action, params } : { action });
        dispatch({ type: "confirmed", hub: res.hub, device: res.device });
      } catch (err) {
        if (guess) dispatch({ type: "rollback", optimistic: guess, previous: device });
        setErrors((e) => ({ ...e, [device.id]: errorText(err) }));
      } finally {
        setPending(({ [device.id]: count = 1, ...rest }) =>
          count > 1 ? { ...rest, [device.id]: count - 1 } : rest,
        );
      }
    },
    [api],
  );

  const dismissError = useCallback((id: string) => setErrors(({ [id]: _dropped, ...rest }) => rest), []);
  const retry = useCallback(() => {
    setPhase((p) => (p === "error" ? "loading" : p));
    setTick((t) => t + 1);
  }, []);

  return { data, phase, loadError, stream, streamNote, errors, pending, act, dismissError, retry };
}

export type HomeState = ReturnType<typeof useHome>;
