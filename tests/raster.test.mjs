import test from "node:test";
import assert from "node:assert/strict";
import { inspectRaster, scaledSize } from "../src/raster.mjs";
import { MAX_IMAGE_BYTES } from "../src/color.mjs";
const arr = (b) => new Uint8Array(b),
  cat = (...parts) => Buffer.concat(parts.map((p) => Buffer.from(p)));
function chunk(name, payload) {
  const size = Buffer.alloc(4);
  size.writeUInt32BE(payload.length);
  return cat(size, name, payload, [0, 0, 0, 0]);
}
function png(w, h, extra = []) {
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(w);
  ih.writeUInt32BE(h, 4);
  return arr(
    cat(
      [137, 80, 78, 71, 13, 10, 26, 10],
      chunk("IHDR", ih),
      ...extra,
      chunk("IEND", []),
    ),
  );
}
function jpeg(w, h, marker = 0xc0) {
  return arr([
    255,
    216,
    255,
    224,
    0,
    4,
    0,
    0,
    255,
    marker,
    0,
    8,
    8,
    h >> 8,
    h & 255,
    w >> 8,
    w & 255,
    1,
    255,
    217,
  ]);
}
function riff(parts) {
  const payload = cat("WEBP", ...parts),
    head = Buffer.alloc(4);
  head.writeUInt32LE(payload.length);
  return arr(cat("RIFF", head, payload));
}
function webchunk(n, p) {
  const ln = Buffer.alloc(4);
  ln.writeUInt32LE(p.length);
  return cat(n, ln, p, p.length % 2 ? [0] : []);
}
function vp8(w, h) {
  return webchunk("VP8 ", [
    0,
    0,
    0,
    157,
    1,
    42,
    w & 255,
    w >> 8,
    h & 255,
    h >> 8,
  ]);
}
function vp8l(w, h) {
  const cs = Buffer.alloc(5);
  cs[0] = 47;
  cs.writeUInt32LE((w - 1) | ((h - 1) << 14), 1);
  return webchunk("VP8L", cs);
}
test("header inspection returns synthetic PNG dimensions", () =>
  assert.deepEqual(inspectRaster(png(12, 18)), {
    mime: "image/png",
    width: 12,
    height: 18,
  }));
test("baseline and progressive JPEG SOF sizing", () => {
  for (const marker of [192, 194])
    assert.deepEqual(inspectRaster(jpeg(1025, 513, marker)), {
      mime: "image/jpeg",
      width: 1025,
      height: 513,
    });
});
test("lossy, lossless and static extended WebP", () => {
  for (const raster of [
    riff([vp8(111, 222)]),
    riff([vp8l(111, 222)]),
    riff([webchunk("VP8X", [0, 0, 0, 0, 110, 0, 0, 221, 0, 0]), vp8(111, 222)]),
  ])
    assert.deepEqual(inspectRaster(raster), {
      mime: "image/webp",
      width: 111,
      height: 222,
    });
});
test("transparent RGB demo fake file or wrong type is not accepted as a bitmap", () => {
  for (const s of ['<svg width="20"></svg>', "GIF89aTESTTEST", "not an image"])
    assert.throws(() => inspectRaster(arr(Buffer.from(s))), /image-format/);
  assert.throws(() => inspectRaster({}), /image-format/);
});
test("input limits applied before decode (side, area and byte size)", () => {
  for (const r of [
    png(8000, 4000),
    png(8193, 1),
    jpeg(6000, 6000),
    riff([vp8l(8193, 1)]),
  ])
    assert.throws(() => inspectRaster(r), /image-dimensions/);
  assert.throws(
    () => inspectRaster(new Uint8Array(MAX_IMAGE_BYTES + 1)),
    /image-size/,
  );
});
test("zero-sized and truncated PNG are rejected", () => {
  assert.throws(() => inspectRaster(png(0, 20)), /image-format/);
  assert.throws(
    () => inspectRaster(png(10, 11).subarray(0, 35)),
    /image-format/,
  );
});
test("rejects truncated JPEG, bad segment length, missing header", () => {
  for (const r of [
    jpeg(5, 11).slice(0, 14),
    arr([255, 216, 255, 224, 0, 1, 0, 0, 255, 255, 255, 255]),
    arr([255, 216, 255, 218, 0, 0, 0, 0, 0, 0, 0, 0]),
  ])
    assert.throws(() => inspectRaster(r), /image-format/);
});
test("rejects static WebP containers lacking an image or with truncated extent", () => {
  assert.throws(
    () =>
      inspectRaster(riff([webchunk("VP8X", [0, 0, 0, 0, 1, 0, 0, 1, 0, 0])])),
    /image-format/,
  );
  assert.throws(
    () => inspectRaster(riff([vp8(3, 3)]).subarray(0, 26)),
    /image-format/,
  );
});
test("rejects animated PNG and WebP", () => {
  for (const r of [
    png(2, 2, [chunk("acTL", [0, 0, 0, 2, 0, 0, 0, 0])]),
    riff([webchunk("VP8X", [2, 0, 0, 0, 1, 0, 0, 1, 0, 0]), vp8(2, 2)]),
    riff([webchunk("ANIM", [0, 0]), vp8(2, 2)]),
  ])
    assert.throws(() => inspectRaster(r), /animated/);
});
test("scaled bounds preserve aspect, enforce at least one pixel and never upscale", () => {
  assert.deepEqual(scaledSize(4000, 3000, 216), { width: 216, height: 162 });
  assert.deepEqual(scaledSize(17, 12, 216), { width: 17, height: 12 });
  assert.deepEqual(scaledSize(1, 8192, 216), { width: 1, height: 216 });
});
