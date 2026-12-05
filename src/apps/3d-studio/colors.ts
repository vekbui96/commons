import type { ViewerColors } from "./viewerTypes";

/** Reads semantic colour tokens as computed colours (three.js needs real colours, never token names). */
export function readColors(el: HTMLElement): ViewerColors {
  const probe = document.createElement("span");
  probe.style.display = "none";
  el.appendChild(probe);
  const read = (token: string, fallback: string) => {
    probe.style.color = `var(${token}, ${fallback})`;
    return getComputedStyle(probe).color || fallback;
  };
  const colors = {
    model: read("--accent", "gray"),
    grid: read("--line-strong", "gray"),
    measure: read("--danger", "red"),
  };
  probe.remove();
  return colors;
}
