"use client";
/* eslint-disable @next/next/no-img-element -- Private media and local image previews. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { adjustCrop, cropFile, cropPixels, FULL_CROP, type Crop, type CropHandle } from "../lib/crop";

const corners = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;

export default function PhotoCropper({ source, disabled, maxBytes, onChange, onEditingChange }: {
  source: string;
  disabled: boolean;
  maxBytes: number;
  onChange: (file: File | null) => void;
  onEditingChange: (editing: boolean) => void;
}) {
  const helpId = useId();
  const image = useRef<HTMLImageElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cropButton = useRef<HTMLButtonElement>(null);
  const moveButton = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; width: number; height: number; crop: Crop; handle: CropHandle } | null>(null);
  const [ready, setReady] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [crop, setCrop] = useState(FULL_CROP);
  const [applied, setApplied] = useState<Crop | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const sourceImage = image.current;
    if (!sourceImage) return;
    let cancelled = false;
    // decode also handles an existing photo that loaded before hydration.
    sourceImage.decode().then(() => {
      if (cancelled) return;
      setDimensions({ width: sourceImage.naturalWidth, height: sourceImage.naturalHeight });
      setReady(sourceImage.naturalWidth * sourceImage.naturalHeight <= 60_000_000);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => { if (editing) moveButton.current?.focus(); }, [editing]);

  function close() {
    drag.current = null;
    setEditing(false);
    onEditingChange(false);
    requestAnimationFrame(() => cropButton.current?.focus());
  }
  async function apply() {
    if (!image.current) return;
    setBusy(true);
    setError("");
    try {
      if (Object.keys(FULL_CROP).every((key) => crop[key as keyof Crop] === FULL_CROP[key as keyof Crop])) {
        setApplied(null);
        setPreview("");
        onChange(null);
      } else {
        const file = await cropFile(image.current, crop);
        if (file.size > maxBytes) throw new Error("The cropped image exceeds the upload limit. Choose a smaller photograph.");
        setPreview(URL.createObjectURL(file));
        setApplied(crop);
        onChange(file);
      }
      close();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not crop this photograph.");
    } finally {
      setBusy(false);
    }
  }
  function start(event: PointerEvent<HTMLButtonElement>, handle: CropHandle) {
    if (busy || event.button !== 0 || !stage.current) return;
    const bounds = stage.current.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, width: bounds.width, height: bounds.height, crop, handle };
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    setCrop(adjustCrop(current.crop, current.handle, (event.clientX - current.x) / current.width, (event.clientY - current.y) / current.height));
  }
  function key(event: KeyboardEvent<HTMLButtonElement>, handle: CropHandle) {
    const step = event.shiftKey ? 0.05 : 0.01;
    const directions: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const delta = directions[event.key];
    if (!delta || busy) return;
    event.preventDefault();
    setCrop((value) => adjustCrop(value, handle, ...delta));
  }
  const pixels = ready ? cropPixels(crop, dimensions.width, dimensions.height) : null;
  return (
    <div className="photo-cropper" onKeyDown={(event) => {
      if (event.key === "Escape" && editing && !busy) { event.preventDefault(); close(); }
    }}>
      <div className="crop-stage" ref={stage} hidden={failed || (!!preview && !editing)}>
        <img ref={image} src={source} alt="Photograph to crop" draggable={false} />
        {editing && <div className="crop-frame" style={{ left: `${crop.left * 100}%`, top: `${crop.top * 100}%`, width: `${(crop.right - crop.left) * 100}%`, height: `${(crop.bottom - crop.top) * 100}%` }}>
          <button ref={moveButton} type="button" className="crop-move" aria-label="Move crop" 
            onPointerDown={(event) => start(event, "move")}
            onPointerMove={move}
            onPointerUp={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
            onLostPointerCapture={() => { drag.current = null; }}
            onKeyDown={(event) => key(event, "move")}
            aria-describedby={helpId}
            disabled={busy} />
          {corners.map((corner) => <button key={corner} type="button" className={`crop-handle ${corner}`} aria-label={`Resize ${corner.replace("-", " ")} corner`} 
            onPointerDown={(event) => start(event, corner)}
            onPointerMove={move}
            onPointerUp={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
            onLostPointerCapture={() => { drag.current = null; }}
            onKeyDown={(event) => key(event, corner)}
            aria-describedby={helpId}
            disabled={busy} />)}
        </div>}
      </div>
      {preview && !editing && <img className="image-preview" src={preview} alt="Cropped photograph preview" />}
      {!ready && <p className="field-help" role="status">{failed ? "Preview unavailable. To crop this photograph, choose a JPEG, PNG or WebP your browser can display." : "Crop becomes available when a supported photograph loads (up to 60 megapixels)."}</p>}
      {editing ? <>
        <p className="field-help" id={helpId}>Drag the corners to crop; drag inside to move. With a corner or frame focused, use arrow keys; hold Shift for larger steps.</p>
        {pixels && <p className="field-help" role="status">Selection: {pixels.width} × {pixels.height} pixels.</p>}
        <div className="crop-actions">
          <button type="button" onClick={apply} disabled={busy}>{busy ? "Applying…" : "Apply crop"}</button>
          <button type="button" className="text-button" disabled={busy} onClick={close}>Cancel</button>
        </div>
      </> : <div className="crop-actions">
        <button ref={cropButton} type="button" className="text-button" disabled={disabled || !ready} onClick={() => {
          setCrop(applied ?? FULL_CROP);
          setError("");
          setEditing(true);
          onEditingChange(true);
        }}>{applied ? "Adjust crop" : "Crop"}</button>
        {applied && <button type="button" className="text-button" disabled={disabled} onClick={() => {
          setApplied(null); setPreview(""); setCrop(FULL_CROP); onChange(null); cropButton.current?.focus();
        }}>Reset crop</button>}
      </div>}
      {editing || applied ? <p className="field-help">Cropping takes effect when you save. Keep your original to restore areas removed after saving.</p> : null}
      {error && <p role="alert" className="form-message">{error}</p>}
    </div>
  );
}
