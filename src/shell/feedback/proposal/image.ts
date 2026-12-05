import { LIMITS } from "../api";

const MAX_SIDE = 8192;

/**
 * A pasted or uploaded image as a PNG the API accepts (at most 8192 px a side
 * and 4 MB): drawn on a canvas, scaled down until it fits.
 */
export async function toPng(image: Blob): Promise<Blob> {
  if (!image.type.startsWith("image/")) throw new Error("That file isn't an image.");
  const bitmap = await createImageBitmap(image);
  try {
    let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height, 1));
    for (let tries = 0; tries < 5; tries++) {
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser can't draw the image.");
      context.drawImage(bitmap, 0, 0, width, height);
      const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!png) throw new Error("This browser can't make a PNG of the image.");
      if (png.size <= LIMITS.screenshotBytes) return png;
      scale *= 0.7;
    }
    throw new Error("That image is too large, even scaled down.");
  } finally {
    bitmap.close();
  }
}

/** The first image on a paste, if any. */
export function imageFromClipboard(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const item of data.items) {
    if (item.kind === "file" && item.type.startsWith("image/")) return item.getAsFile();
  }
  return null;
}
