import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { Button } from "@/ui";
import { DEFAULT_LIMITS, PICTURE_TYPES, pictureProblem } from "./model";

export interface PictureItem {
  /** Stable key. */
  key: string;
  /** An object URL or a server URL. */
  src: string;
  name: string;
}

export interface PictureInputProps {
  pictures: PictureItem[];
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
  disabled?: boolean;
  /** From the API's `limits`. */
  limits?: { uploads: number; uploadBytes: number };
}

export const PICTURE_HINT =
  "A photo of a sketch with measurements written on it works best. Add a ruler or coin for scale. No people or personal items: pictures are read by Gemini's free tier.";

/**
 * Pictures for a new project: drop them, paste them (anywhere on the page),
 * pick files, or take a photo with the phone's camera.
 */
export function PictureInput({
  pictures,
  onAdd,
  onRemove,
  disabled = false,
  limits = DEFAULT_LIMITS,
}: PictureInputProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const take = (list: Iterable<File>) => {
    const ok: File[] = [];
    let count = pictures.length;
    let first: string | null = null;
    for (const file of list) {
      const why = pictureProblem(file, count, limits);
      if (why) {
        first ??= why;
        continue;
      }
      ok.push(file);
      count += 1;
    }
    setProblem(first);
    if (ok.length > 0) onAdd(ok);
  };
  const takeRef = useRef(take);
  takeRef.current = take;

  // Paste works anywhere on the page while this is on screen.
  useEffect(() => {
    if (disabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (files.length === 0) return;
      e.preventDefault();
      takeRef.current(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [disabled]);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (!disabled) take([...e.dataTransfer.files]);
  };

  const full = pictures.length >= limits.uploads;

  return (
    <div className="s3d-pictures">
      <div
        className="s3d-drop"
        data-over={over || undefined}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        aria-describedby={hintId}
      >
        <p className="s3d-drop__lead">
          Drop pictures here, paste one, or
          <span className="s3d-drop__actions">
            <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={disabled || full}>
              Choose files
            </Button>
            <Button
              variant="secondary"
              className="s3d-camera"
              onClick={() => cameraRef.current?.click()}
              disabled={disabled || full}
            >
              Take a photo
            </Button>
          </span>
        </p>
        <p className="s3d-hint" id={hintId}>
          {PICTURE_HINT}
        </p>
        <input
          ref={fileRef}
          type="file"
          accept={PICTURE_TYPES.join(",")}
          multiple
          hidden
          data-testid="picture-files"
          onChange={(e) => {
            take([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            take([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </div>
      {problem && (
        <p className="s3d-error" role="alert">
          {problem}
        </p>
      )}
      {pictures.length > 0 && (
        <ul className="s3d-thumbs" aria-label="Pictures">
          {pictures.map((p) => (
            <li key={p.key} className="s3d-thumbs__item">
              <img src={p.src} alt={p.name} />
              <Button
                variant="secondary"
                className="s3d-thumbs__remove"
                aria-label={`Remove ${p.name}`}
                onClick={() => onRemove(p.key)}
                disabled={disabled}
              >
                ×
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
