import { test } from "node:test";
import assert from "node:assert/strict";
import { adjustCrop, cropPixels, FULL_CROP } from "../src/lib/crop.ts";

test("freeform corners stay inside the image and cannot cross", () => {
  assert.deepEqual(adjustCrop(FULL_CROP, "top-left", -1, -1), FULL_CROP);
  assert.deepEqual(adjustCrop(FULL_CROP, "bottom-right", 1, 1), FULL_CROP);
  const crop = adjustCrop(FULL_CROP, "top-left", 0.25, 0.1);
  assert.deepEqual(cropPixels(crop, 1600, 1000), { left: 400, top: 100, width: 1200, height: 900 });
  const crossed = adjustCrop(crop, "bottom-right", -2, -2);
  assert.ok(crossed.right > crossed.left && crossed.bottom > crossed.top);
});

test("moving a crop preserves its size at each image boundary", () => {
  const crop = { left: 0.25, top: 0.25, right: 0.75, bottom: 0.75 };
  assert.deepEqual(adjustCrop(crop, "move", -2, -2), { left: 0, top: 0, right: 0.5, bottom: 0.5 });
  assert.deepEqual(adjustCrop(crop, "move", 2, 2), { left: 0.5, top: 0.5, right: 1, bottom: 1 });
});

test("pixel rounding preserves full images and tiny crops", () => {
  assert.deepEqual(cropPixels(FULL_CROP, 1001, 667), { left: 0, top: 0, width: 1001, height: 667 });
  assert.deepEqual(cropPixels({ left: 0.95, top: 0.95, right: 1, bottom: 1 }, 2, 2), { left: 1, top: 1, width: 1, height: 1 });
});
