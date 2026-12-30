"use client";
/* eslint-disable @next/next/no-img-element -- Local object URL previews. */
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { publicUrl, publicKey } from "../lib/public-config";
import { DESCRIPTION_LIMIT, photoDescription } from "../lib/validation";
import type { Submission } from "../lib/types";
export default function PhotoForm({
  existing,
  latest,
  maxBytes,
}: {
  existing?: Submission;
  latest: string;
  maxBytes: number;
}) {
  const router = useRouter();
  const [date, setDate] = useState(existing?.photo_date ?? latest),
    [description, setDescription] = useState(existing?.description ?? ""),
    [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState(""),
    [remaining, setRemaining] = useState<number | null>(null),
    [pending, setPending] = useState(false),
    [confirming, setConfirming] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const year = date.slice(0, 4);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    let cancelled = false;
    if (!/^\d{4}$/.test(year)) return;
    fetch("/api/allowance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ year: Number(year) }),
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        if (!cancelled) setRemaining(data.remaining);
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "Could not load the annual allowance. Reload before publishing.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [year]);
  async function api(path: string, body: object, method = "POST") {
    const r = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error ?? "Please try again.");
    return data;
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      photoDescription(description);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Shorten the description.",
      );
      return;
    }
    if (!existing && !confirming) {
      setConfirming(true);
      return;
    }
    setPending(true);
    setMessage("Preparing photograph…");
    try {
      let uploadId: string | undefined;
      if (file) {
        if (file.size > maxBytes || !file.size)
          throw new Error("The image exceeds the upload limit.");
        const upload = await api("/api/uploads", {
          name: file.name,
          type: file.type,
          size: file.size,
        });
        const client = createBrowserClient(publicUrl, publicKey);
        setMessage("Uploading photograph…");
        const { error } = await client.storage
          .from("catalog-pending-images")
          .uploadToSignedUrl(upload.path, upload.token, file, {
            contentType: file.type || "application/octet-stream",
          });
        if (error)
          throw new Error("The image upload failed. Please try again.");
        uploadId = upload.id;
      }
      setMessage("Processing and saving…");
      const result = await api(
        existing ? `/api/submissions/${existing.id}` : "/api/submissions",
        {
          photoDate: date,
          description,
          uploadId,
          confirmed: true,
          updatedAt: existing?.updated_at,
        },
        existing ? "PATCH" : "POST",
      );
      router.push(result.redirect);
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save the photograph.",
      );
      setMessage("");
      setPending(false);
      setConfirming(false);
    }
  }
  function changed() {
    setConfirming(false);
  }
  return (
    <form onSubmit={save}>
      <p>
        Each contributor may publish ten photographs per calendar year.
        Published photographs are visible only to invited, signed-in members.
        Deleting an entry does not restore its allowance.
      </p>
      <label htmlFor="photo-file" className="photo-field-label">
        Photograph{existing ? " (optional replacement)" : ""}
      </label>
      <input
        id="photo-file"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
        required={!existing}
        disabled={pending}
        onChange={(e) => {
          const selected = e.target.files?.[0] ?? null;
          setFile(selected);
          setPreview(selected ? URL.createObjectURL(selected) : "");
          changed();
        }}
      />
      {file && <p className="file-selection" aria-hidden="true">{file.name}</p>}
      <p className="field-help">
        Up to {maxBytes / 1024 / 1024} MB. JPEG, PNG, WebP; HEIC/HEIF where
        decoding is supported. If a HEIC file cannot be decoded, export it as
        JPEG.
      </p>
      {preview && (
        <img
          className="image-preview"
          src={preview}
          alt="Selected photograph preview"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      )}
      <label htmlFor="photo-date" className="photo-field-label">Photograph Date</label>
      <input
        id="photo-date"
        type="date"
        required
        max={
          existing
            ? `${existing.photo_date.slice(0, 4)}-12-31` < latest
              ? `${existing.photo_date.slice(0, 4)}-12-31`
              : latest
            : latest
        }
        min={
          existing ? `${existing.photo_date.slice(0, 4)}-01-01` : "0001-01-01"
        }
        value={date}
        disabled={pending}
        onChange={(e) => {
          if (e.target.value.slice(0, 4) !== year) setRemaining(null);
          setDate(e.target.value);
          changed();
        }}
      />
      <p role="status" className="field-help">
        {remaining === null
          ? "Loading allowance…"
          : `${year} — ${remaining} of 10 photographs remaining.`}
        {existing ? " Editing this entry does not use another slot." : ""}
      </p>
      <label htmlFor="photo-description">
        Description{" "}
        <span className="secondary">({DESCRIPTION_LIMIT} characters max)</span>
      </label>
      <textarea
        id="photo-description"
        required
        maxLength={DESCRIPTION_LIMIT}
        rows={2}
        value={description}
        disabled={pending}
        onChange={(e) => {
          setDescription(e.target.value);
          changed();
        }}
      />
      {!existing && remaining === 0 && (
        <p>You have used all ten publication slots for this year.</p>
      )}
      <button
        type="submit"
        disabled={
          pending || (!existing && (remaining === null || remaining === 0))
        }
      >
        {pending
          ? "Saving…"
          : existing
            ? "Save changes"
            : confirming
              ? "Publish photograph"
              : "Review publication"}
      </button>
      {message && (
        <p role="status" className="form-message">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="form-message">
          {error}
        </p>
      )}
    </form>
  );
}
