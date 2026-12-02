/** Saves text as a file in the browser. */
export function download(name: string, data: string | Blob, type: string): void {
  try {
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  } catch {
    // Some browsers (and test environments) cannot make files.
  }
}
