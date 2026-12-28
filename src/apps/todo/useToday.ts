import { useEffect, useState } from "react";
import { localDay, msToMidnight, type Day } from "./dates";

/**
 * The device's local date, kept right while the page stays open: a timer to midnight, and a check
 * whenever the page is shown again (phones stop timers in the background).
 */
export function useToday(clock: () => Date = () => new Date()): Day {
  const [today, setToday] = useState<Day>(() => localDay(clock()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      clearTimeout(timer);
      const now = clock();
      setToday(localDay(now));
      timer = setTimeout(check, msToMidnight(now) + 50);
    };
    check();
    const onShow = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pageshow", onShow);
    window.addEventListener("focus", onShow);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("focus", onShow);
    };
    // The clock is fixed for the page's life (tests pass their own).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return today;
}
