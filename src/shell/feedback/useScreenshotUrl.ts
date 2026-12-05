import { useEffect, useState } from "react";
import * as api from "./api";

/** A blob URL for an item's screenshot, fetched through the API (it needs the owner's identity). */
export function useScreenshotUrl(item: api.Item): string | null {
  const [url, setUrl] = useState<string | null>(null);
  const key = item.screenshot?.sha256 ?? null;
  useEffect(() => {
    if (!key) {
      setUrl(null);
      return;
    }
    let made: string | null = null;
    let cancelled = false;
    api.getScreenshot(item.batchId, item.id).then(
      (blob) => {
        if (cancelled) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      },
      () => {
        if (!cancelled) setUrl(null);
      },
    );
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [item.batchId, item.id, key]);
  return url;
}
