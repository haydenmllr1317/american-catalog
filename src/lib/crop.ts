export type Crop = { left: number; top: number; right: number; bottom: number };
export type CropHandle = "move" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
export const FULL_CROP: Crop = { left: 0, top: 0, right: 1, bottom: 1 };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// Fractions refer to the browser-oriented image, independent of preview size.
export function adjustCrop(crop: Crop, handle: CropHandle, dx: number, dy: number): Crop {
  if (handle === "move") {
    dx = clamp(dx, -crop.left, 1 - crop.right);
    dy = clamp(dy, -crop.top, 1 - crop.bottom);
    return { left: crop.left + dx, right: crop.right + dx, top: crop.top + dy, bottom: crop.bottom + dy };
  }
  const next = { ...crop };
  const minimum = 0.05;
  if (handle.endsWith("left")) next.left = clamp(crop.left + dx, 0, crop.right - minimum);
  else next.right = clamp(crop.right + dx, crop.left + minimum, 1);
  if (handle.startsWith("top")) next.top = clamp(crop.top + dy, 0, crop.bottom - minimum);
  else next.bottom = clamp(crop.bottom + dy, crop.top + minimum, 1);
  return next;
}

export function cropPixels(crop: Crop, width: number, height: number) {
  const left = Math.min(width - 1, Math.round(crop.left * width));
  const top = Math.min(height - 1, Math.round(crop.top * height));
  return {
    left, top,
    width: Math.max(1, Math.round(crop.right * width) - left),
    height: Math.max(1, Math.round(crop.bottom * height) - top),
  };
}

export async function cropFile(image: HTMLImageElement, crop: Crop): Promise<File> {
  const region = cropPixels(crop, image.naturalWidth, image.naturalHeight);
  const scale = Math.min(1, 2400 / Math.max(region.width, region.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(region.width * scale));
  canvas.height = Math.max(1, Math.round(region.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cropping is unavailable in this browser.");
  context.drawImage(image, region.left, region.top, region.width, region.height, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.95));
  if (!blob) throw new Error("Could not crop this photograph. Please try again.");
  // Browsers without WebP encoding return PNG.
  const extension = blob.type === "image/webp" ? "webp" : "png";
  return new File([blob], `cropped-photograph.${extension}`, { type: blob.type });
}
