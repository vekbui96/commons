import { useEffect, useRef, useState } from "react";
import { Button, Field, Input } from "@/ui";
import type { StudioApi } from "./api";
import { DEFAULT_LIMITS } from "./model";
import type { Limits } from "./types";
import { PictureInput, type PictureItem } from "./PictureInput";

export interface NewProjectProps {
  api: StudioApi;
  onCreated: (id: string) => void;
  onCancel: () => void;
  limits?: Pick<Limits, "name" | "description" | "uploads" | "uploadBytes">;
}

interface Pending extends PictureItem {
  file: File;
}

/** The first line of the description, as a default name. */
const firstLine = (text: string) => text.trim().split(/\s*\n/)[0]?.slice(0, 60).trim() ?? "";

/** The new-project form: a description, pictures, or both. */
export function NewProject({ api, onCreated, onCancel, limits = DEFAULT_LIMITS }: NewProjectProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [pictures, setPictures] = useState<Pending[]>([]);
  const [phase, setPhase] = useState<"idle" | "creating" | "uploading" | "starting">("idle");
  const [error, setError] = useState<string | null>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const own = urls.current;
    return () => own.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const canStart = description.trim().length > 0 || pictures.length > 0;
  const busy = phase !== "idle";

  const submit = async () => {
    if (!canStart || busy) return;
    setError(null);
    let id: string | null = null;
    try {
      setPhase("creating");
      const created = await api.create(
        title.trim() || firstLine(description) || "Untitled part",
        description.trim(),
      );
      id = created.id;
      setPhase("uploading");
      for (const p of pictures) await api.upload(id, p.file);
      setPhase("starting");
      await api.read(id);
      onCreated(id);
    } catch {
      setPhase("idle");
      setError(
        id
          ? "The project was saved but didn't start. Open it from the list to try again."
          : "Couldn't create the project. Try again.",
      );
    }
  };

  return (
    <form
      className="s3d-new"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      aria-label="New project"
    >
      <Field label="Name" hint="Optional. A few words.">
        <Input value={title} maxLength={limits.name} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="ui-field">
        <label className="ui-field__label" htmlFor="s3d-desc">
          What should it be?
        </label>
        <textarea
          id="s3d-desc"
          className="ui-input s3d-textarea"
          rows={5}
          maxLength={limits.description}
          value={description}
          placeholder="A phone stand that leans back about 65°, 80 mm wide, with a slot for the cable."
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <div className="ui-field">
        <span className="ui-field__label">Pictures</span>
        <PictureInput
          pictures={pictures}
          limits={limits}
          disabled={busy}
          onAdd={(files) => {
            const added = files.map((file, i) => {
              const src = URL.createObjectURL(file);
              urls.current.add(src);
              return {
                key: `${Date.now()}-${i}-${file.name}`,
                src,
                name: file.name || "Pasted picture",
                file,
              };
            });
            setPictures((prev) => [...prev, ...added]);
          }}
          onRemove={(key) => {
            const gone = pictures.find((p) => p.key === key);
            if (gone) {
              URL.revokeObjectURL(gone.src);
              urls.current.delete(gone.src);
            }
            setPictures((prev) => prev.filter((p) => p.key !== key));
          }}
        />
      </div>
      {error && (
        <p className="s3d-error" role="alert">
          {error}
        </p>
      )}
      <div className="s3d-actions">
        <Button type="submit" disabled={!canStart || busy}>
          {phase === "creating"
            ? "Saving…"
            : phase === "uploading"
              ? "Uploading pictures…"
              : phase === "starting"
                ? "Starting…"
                : pictures.length > 0
                  ? "Read the pictures"
                  : "Start"}
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
      {!canStart && <p className="s3d-muted">Add a description, a picture, or both.</p>}
    </form>
  );
}
