import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { processImage, uploadMetadata } from "../src/lib/images.ts";
test("images are oriented, resized, and stripped of EXIF including GPS", async () => {
  const input = await sharp({
    create: { width: 1600, height: 1000, channels: 3, background: "#b7b1a7" },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .withExifMerge({
      IFD0: { Artist: "Private author" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "40/1 0/1 0/1",
        GPSLongitudeRef: "W",
        GPSLongitude: "105/1 0/1 0/1",
      },
    })
    .toBuffer();
  const before = await sharp(input).metadata();
  assert.ok(before.exif);
  const output = await processImage(input, input.length);
  assert.equal(output.width, 1000);
  assert.equal(output.height, 1600);
  for (const variant of output.variants) {
    const m = await sharp(variant.bytes).metadata();
    assert.equal(m.format, "webp");
    assert.equal(m.exif, undefined);
    assert.equal(m.orientation, undefined);
    assert.equal(m.xmp, undefined);
    assert.ok(Math.max(m.width, m.height) <= variant.size);
    assert.ok(Math.abs(m.width / m.height - 1000 / 1600) < 0.002);
  }
});
test("invalid images, spoofed formats, excessive sizes, and changed upload lengths fail", async () => {
  assert.throws(() => uploadMetadata("a.svg", "image/svg+xml", 100));
  assert.throws(() => uploadMetadata("a.jpg", "image/jpeg", 20971521));
  await assert.rejects(() =>
    processImage(new TextEncoder().encode("not an image"), 12),
  );
  const png = await sharp({
    create: { width: 20, height: 30, channels: 3, background: "#fff" },
  })
    .png()
    .toBuffer();
  await assert.rejects(() => processImage(png, png.length + 1));
  const output = await processImage(png, png.length);
  assert.equal(output.width, 20);
  assert.equal(output.height, 30);
});
