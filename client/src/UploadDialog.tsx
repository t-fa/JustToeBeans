import { useEffect, useRef, useState, type FormEvent } from "react";
import { uploadImage } from "./api";
import { useModal } from "./useModal";

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const DESCRIPTION_MAX = 200;

type Phase =
  | { step: "choose" }
  | { step: "uploading"; progress: number }
  | { step: "done" };

interface Props {
  onClose: () => void;
}

export function UploadDialog({ onClose }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ step: "choose" });
  const fileInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useModal(onClose, heading);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(chosen: File | undefined) {
    setError(null);
    if (!chosen) return;
    // Quick checks to save a pointless upload; the server checks properly.
    if (!ACCEPTED.includes(chosen.type)) {
      setError("Please choose a JPEG, PNG or WebP photo.");
    } else if (chosen.size > MAX_BYTES) {
      setError("That photo is over 10 MB. Please choose a smaller one.");
    } else {
      setFile(chosen);
      return;
    }
    setFile(null);
    setPreview(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file || phase.step === "uploading") return;
    setError(null);
    setPhase({ step: "uploading", progress: 0 });
    try {
      await uploadImage(file, description.trim(), (progress) => setPhase({ step: "uploading", progress }));
      setPhase({ step: "done" });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase({ step: "choose" });
    }
  }

  function reset() {
    setFile(null);
    setPreview(null);
    setDescription("");
    setError(null);
    setPhase({ step: "choose" });
  }

  return (
    <div className="viewer-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="upload-title">
        <button type="button" className="viewer-close" onClick={onClose} aria-label="Close">
          ✕
        </button>
        <h2 id="upload-title" ref={heading} tabIndex={-1}>
          Share some toe beans
        </h2>

        {phase.step === "done" ? (
          <div className="upload-done" role="status">
            <p>
              <strong>Thanks!</strong> Your photo will appear once it's been approved.
            </p>
            <div className="dialog-actions">
              <button type="button" className="secondary" onClick={reset}>
                Upload another
              </button>
              <button type="button" className="primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="upload-form">
            <p className="hint">
              Toe beans only, please. Every photo is checked before it goes up, and location data is removed from
              your photo.
            </p>

            <label className={`drop-zone${preview ? " has-preview" : ""}`}>
              {preview ? (
                <img src={preview} alt="Your chosen photo" />
              ) : (
                <span>
                  <strong>Choose a photo</strong>
                  <br />
                  JPEG, PNG or WebP, up to 10 MB
                </span>
              )}
              <input
                ref={fileInput}
                type="file"
                accept={ACCEPTED.join(",")}
                className="visually-hidden"
                onChange={(e) => choose(e.target.files?.[0])}
                disabled={phase.step === "uploading"}
              />
            </label>
            {preview && phase.step === "choose" && (
              <button type="button" className="link-button" onClick={() => fileInput.current?.click()}>
                Choose a different photo
              </button>
            )}

            <label htmlFor="upload-description">
              Description <span className="optional">(optional, helps people using screen readers)</span>
            </label>
            <input
              id="upload-description"
              type="text"
              value={description}
              maxLength={DESCRIPTION_MAX}
              placeholder="e.g. Grey tabby's pink and black toe beans"
              onChange={(e) => setDescription(e.target.value)}
              disabled={phase.step === "uploading"}
            />

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="dialog-actions">
              {phase.step === "uploading" && (
                <progress max={1} value={phase.progress} aria-label="Upload progress" />
              )}
              <button type="submit" className="primary" disabled={!file || phase.step === "uploading"}>
                {phase.step === "uploading" ? "Uploading…" : "Upload"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
