/** How a screen reports a result (the app's toast). */
export type Say = (message: string, tone?: "ok" | "danger") => void;
