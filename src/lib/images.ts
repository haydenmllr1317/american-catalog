import sharp from "sharp";
import { InputError } from "./validation.ts";
export const IMAGE_SIZES = [640, 1280, 2400] as const;
export function maxImageBytes() {
  const mb = Number(process.env.MAX_IMAGE_MB ?? 20);
  if (!Number.isFinite(mb) || mb <= 0 || mb > 20)
    throw new Error("MAX_IMAGE_MB must be greater than zero and at most 20.");
  return Math.floor(mb * 1024 * 1024);
}
export function uploadMetadata(name: unknown, type: unknown, size: unknown) {
  if (
    typeof name !== "string" ||
    !/\.(jpe?g|png|webp|hei[cf])$/i.test(name) ||
    typeof type !== "string" ||
    ![
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "image/heif",
      "application/octet-stream",
      "",
    ].includes(type)
  )
    throw new InputError(
      "Choose a JPEG, PNG, WebP, or supported HEIC/HEIF photograph.",
    );
  if (
    typeof size !== "number" ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > maxImageBytes()
  )
    throw new InputError("The image exceeds the upload limit.");
  return size;
}
export async function processImage(bytes: Uint8Array, expected: number) {
  if (
    bytes.byteLength !== expected ||
    expected < 1 ||
    expected > maxImageBytes()
  )
    throw new InputError("The uploaded image size is invalid.");
  try {
    const input = sharp(bytes, {
      limitInputPixels: 60_000_000,
      failOn: "warning",
    });
    const metadata = await input.metadata();
    if (
      !["jpeg", "png", "webp", "heif"].includes(metadata.format ?? "") ||
      (metadata.pages ?? 1) > 1
    )
      throw new Error("Unsupported image");
    // Decode, orient, convert to sRGB and encode: metadata is stripped by default.
    const variants = [];
    for (const size of IMAGE_SIZES) {
      const { data, info } = await input
        .clone()
        .rotate()
        .resize({
          width: size,
          height: size,
          fit: "inside",
          withoutEnlargement: true,
        })
        .toColourspace("srgb")
        .webp({ quality: 88, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      variants.push({
        size,
        bytes: data,
        width: info.width,
        height: info.height,
      });
    }
    return { variants, width: variants[2].width, height: variants[2].height };
  } catch {
    throw new InputError(
      "This image could not be decoded safely. For HEIC/HEIF, export a JPEG from Photos and try again. Animated images are not supported.",
    );
  }
}
