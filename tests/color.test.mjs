import test from "node:test";
import assert from "node:assert/strict";
import {
  parseHex,
  formatHex,
  normalHex,
  luminance,
  contrast,
  grades,
  ratioLabel,
  oklab,
  extractColors,
  defaultRole,
  pairOptions,
  bestPair,
  validatePalette,
  toCSS,
  parsePalette,
} from "../src/color.mjs";
import { strings } from "../src/strings.mjs";
const rgba = (...rows) => new Uint8ClampedArray(rows.flat());
const six = () =>
  rgba(
    [255, 0, 0, 255],
    [255, 0, 0, 255],
    [255, 0, 0, 255],
    [0, 255, 0, 255],
    [0, 255, 0, 255],
    [0, 0, 255, 255],
  );
const doc = () => ({
  format: "colorforge",
  version: 1,
  name: "Study",
  swatches: extractColors(six(), 3),
  ink: "#000000",
  paper: "#ffffff",
});
const near = (a, b, tol = 1e-7) =>
  assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
test("normalize opaque short/long sRGB", () => {
  assert.equal(normalHex(" #aBc "), "#AABBCC");
  assert.equal(normalHex("af1140"), "#AF1140");
  assert.deepEqual(parseHex("#FD0001"), [253, 0, 1]);
  assert.equal(formatHex([0.2, 254.8, 25.9]), "#00FF1A");
});
for (const v of [
  null,
  "",
  "abcd",
  "#12345678",
  "red",
  "var(--x)",
  "rgba(1,2,3,1)",
  "##fff",
])
  test("rejects invalid opaque color " + String(v), () =>
    assert.throws(() => parseHex(v), /hex/),
  );
test("WCAG sRGB luminance uses both transfer-function branches", () => {
  near(luminance("#000000"), 0);
  near(luminance("#FFFFFF"), 1);
  near(luminance("#FF0000"), 0.2126);
  near(luminance("#00FF00"), 0.7152);
  near(luminance("#0000FF"), 0.0722);
  near(luminance("#0A0A0A"), 10 / 255 / 12.92);
  near(luminance("#0B0B0B"), ((11 / 255 + 0.055) / 1.055) ** 2.4);
});
test("contrast is symmetric, 21:1 for black on white, 1:1 for equal", () => {
  assert.equal(contrast("#fff", "#000"), 21);
  assert.equal(contrast("#abc", "#abc"), 1);
  assert.equal(contrast("#123", "#cde"), contrast("#cde", "#123"));
});
test("normal vs large AA/AAA use unrounded inclusive thresholds", () => {
  assert.deepEqual(grades(3), {
    aa: false,
    aaLarge: true,
    aaa: false,
    aaaLarge: false,
  });
  assert.deepEqual(grades(4.5), {
    aa: true,
    aaLarge: true,
    aaa: false,
    aaaLarge: true,
  });
  assert.ok(grades(7).aaa);
  assert.ok(!grades(4.499999).aa);
  assert.equal(ratioLabel(4.499999), "4.49:1");
  assert.equal(ratioLabel(7), "7.00:1");
});
test("near-threshold known greys straddle AA", () => {
  near(contrast("#777", "#fff"), 4.478089453577214, 0.000001);
  assert.ok(!grades(contrast("#777", "#fff")).aa);
  assert.ok(grades(contrast("#767676", "#fff")).aa);
});
test("Oklab reference points and semantically neutral colours", () => {
  const out = oklab([255, 0, 0]);
  near(out[0], 0.62795536, 1e-5);
  near(out[1], 0.22486306, 1e-5);
  near(out[2], 0.1258463, 1e-5);
  assert.equal(defaultRole("#777"), "neutral");
  assert.equal(defaultRole("#ff0000"), "accent");
});
test("all seeds preserve solid primaries and their true coverage", () => {
  const s = extractColors(six(), 8);
  assert.equal(s.length, 3);
  assert.deepEqual(
    s.map((x) => x.hex),
    ["#FF0000", "#00FF00", "#0000FF"],
  );
  near(s[0].weight, 0.5);
  near(s[1].weight, 1 / 3);
  near(s[2].weight, 1 / 6);
});
test("alpha weighting ignores transparent samples and downweights partial ones", () => {
  const a = extractColors(
    rgba([255, 0, 0, 255], [0, 255, 0, 128], [0, 0, 255, 0]),
    4,
  );
  assert.deepEqual(
    a.map((s) => s.hex),
    ["#FF0000", "#00FF00"],
  );
  near(a[0].weight, 255 / 383);
  near(a[1].weight, 128 / 383);
});
test("uniform source yields one actual sample, not fabricated swatches", () => {
  const a = extractColors(rgba([123, 45, 67, 255]), 10);
  assert.equal(a.length, 1);
  assert.equal(a[0].hex, "#7B2D43");
  assert.equal(a[0].weight, 1);
});
test("entirely transparent, empty, wrong channel layouts/counts fail explicitly", () => {
  for (const r of [new Uint8Array(), rgba([10, 20, 30, 0])])
    assert.throws(() => extractColors(r, 4), /transparent/);
  for (const r of [
    [],
    new Int8Array(4),
    new Float32Array(4),
    new Uint8Array(7),
    new Uint8Array(4 * 1024 * 1024 + 4),
  ])
    assert.throws(() => extractColors(r, 4), /pixels/);
  for (const n of [1, 11, 3.2, "6"])
    assert.throws(() => extractColors(six(), n), /count/);
  assert.throws(() => extractColors(six(), 6, "other"), /mode/);
});
test("clustering is deterministic and label/weight bounds hold in both modes", () => {
  const pixels = [];
  for (let i = 0; i < 1000; i++)
    pixels.push(i % 255, (i * 71) % 251, (i * 47) % 249, (i % 127) + 128);
  for (const mode of ["balanced", "area"]) {
    const a = extractColors(new Uint8Array(pixels), 8, mode),
      b = extractColors(new Uint8Array(pixels), 8, mode);
    assert.deepEqual(a, b);
    assert.equal(a.length, 8);
    near(
      a.reduce((n, v) => n + v.weight, 0),
      1,
    );
    assert.equal(new Set(a.map((t) => t.token)).size, 8);
    assert.ok(a.every((x) => /^#[A-F0-9]{6}$/.test(x.hex)));
  }
});
test("quantized bins can produce fewer colors than requested", () => {
  const a = extractColors(rgba([16, 32, 48, 255], [17, 33, 49, 255]), 4);
  assert.equal(a.length, 1);
});
test("best pair compares all extracted colors rather than just extremes of pixel share", () => {
  const s = [{ hex: "#777" }, { hex: "#fff" }, { hex: "#000" }];
  const p = bestPair(s);
  assert.deepEqual(p, { ink: "#000", paper: "#fff" });
  const opts = pairOptions(s, 2);
  assert.equal(opts.length, 2);
  assert.equal(opts[0].ratio, 21);
  assert.ok(opts[0].ratio >= opts[1].ratio);
});
test("one-color palette gets a visible contrasting neutral fallback", () => {
  const s = [{ hex: "#111111" }];
  assert.deepEqual(bestPair(s), { ink: "#FFFFFF", paper: "#111111" });
  assert.equal(pairOptions(s)[0].ink, "#FFFFFF");
});
test("CSS groups safe opaque custom properties; title never interpolates", () => {
  const p = doc();
  p.name = "<b>literal</b>";
  p.swatches[0].role = "base";
  p.swatches[0].token = "brand-red";
  const css = toCSS(p);
  assert.ok(css.includes("/* base */\n  --cf-brand-red: #FF0000;"));
  assert.ok(!css.includes("literal"));
  assert.ok(css.includes("--cf-ink: #000000;"));
  assert.ok(css.includes("--cf-paper: #FFFFFF;"));
});
test("backup strips unrelated properties, normalizes hex and keeps weights", () => {
  const p = doc();
  p.privateNote = "irrelevant";
  p.swatches[0].extra = "ignored";
  const q = parsePalette(JSON.stringify(p));
  assert.ok(!Object.hasOwn(q, "privateNote"));
  assert.ok(!Object.hasOwn(q.swatches[0], "extra"));
  assert.equal(q.paper, "#FFFFFF");
});
for (const [name, mutate, code] of [
  ["future version", (d) => (d.version = 2), "format"],
  ["foreign format", (d) => (d.format = "other"), "format"],
  ["empty palette", (d) => (d.swatches = []), "palette"],
  ["empty title", (d) => (d.name = ""), "title"],
  ["title with control", (d) => (d.name = "A\nB"), "title"],
  ["overlong title", (d) => (d.name = "a".repeat(57)), "title"],
  ["invalid color", (d) => (d.swatches[0].hex = "rgb(1 2 3)"), "hex"],
  [
    "duplicate tokens",
    (d) => (d.swatches[1].token = d.swatches[0].token),
    "duplicate",
  ],
  ["reserved ink", (d) => (d.swatches[0].token = "ink"), "token"],
  ["unsafe token", (d) => (d.swatches[0].token = "brand name"), "token"],
  ["unknown role", (d) => (d.swatches[0].role = "test"), "role"],
  ["zero weight", (d) => (d.swatches[0].weight = 0), "weight"],
  ["weight totals", (d) => (d.swatches[0].weight = 0.09), "weight"],
  ["raw alpha color", (d) => (d.ink = "#FFFFFF88"), "hex"],
])
  test("palette validation: " + name, () => {
    const p = doc();
    mutate(p);
    assert.throws(() => validatePalette(p), new RegExp(code));
  });
test("JSON import enforces byte size before parsing and rejects invalid text", () => {
  assert.throws(() => parsePalette(null), /backup-size/);
  assert.throws(() => parsePalette("ю".repeat(32769)), /backup-size/);
  assert.throws(() => parsePalette("{"), /json/);
});
test("RU and EN UI dictionaries expose the same keys", () =>
  assert.deepEqual(
    Object.keys(strings.en).sort(),
    Object.keys(strings.ru).sort(),
  ));
