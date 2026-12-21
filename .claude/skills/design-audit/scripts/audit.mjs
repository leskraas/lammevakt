#!/usr/bin/env node
// Measures what a design audit can measure on one page, with the repo's own
// Playwright, at 390 and 1440 pixels wide: text contrast against its real
// background (WCAG 2.2), touch targets on mobile, the type scale and palette
// in use, heading order, horizontal overflow, images without alt text and
// form fields without labels. Writes <out>/<name>.json and a full-page
// screenshot per width.
//
//   node audit.mjs --url <url> --name <name> --out <dir> [--storage <state.json>]
//
// Playwright is resolved from the current directory, so run it from the
// target repo's root with NODE_PATH empty: never an unpinned global copy.

import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => {
    if (arg.startsWith("--")) pairs.push([arg.slice(2), all[i + 1]]);
    return pairs;
  }, []),
);
if (!args.url || !args.name || !args.out) {
  console.error("usage: audit.mjs --url <url> --name <name> --out <dir> [--storage <state.json>]");
  process.exit(2);
}

const require = createRequire(path.join(process.cwd(), "package.json"));
let playwright;
for (const name of ["playwright", "@playwright/test"]) {
  try {
    playwright = require(name);
    break;
  } catch {
    // try the next one
  }
}
if (!playwright) {
  console.error("No Playwright in this repo (playwright or @playwright/test). Install the repo's dependencies first.");
  process.exit(2);
}

const WIDTHS = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };

// Runs in the page. Kept free of closures over this module.
function measure(viewport) {
  // Any CSS colour as sRGB: rgb() directly, everything else (oklch, lab,
  // color(), which Tailwind v4 tokens give) through a 1x1 canvas.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const parse = (value) => {
    if (!value || value === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
    const m = value.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const [r, g, b, a = "1"] = m[1].split(/[ ,/]+/).filter(Boolean);
      return { r: +r, g: +g, b: +b, a: a.endsWith("%") ? parseFloat(a) / 100 : +a };
    }
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "rgba(0, 0, 0, 0)";
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  };
  const over = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const mix = (k) => (top[k] * top.a + bottom[k] * bottom.a * (1 - top.a)) / a;
    return { r: mix("r"), g: mix("g"), b: mix("b"), a };
  };
  const luminance = ({ r, g, b }) => {
    const c = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => {
    const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  };
  const hex = ({ r, g, b }) =>
    "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const visible = (el) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return box.width > 0 && box.height > 0 && style.visibility !== "hidden" && style.display !== "none"
      && +style.opacity > 0;
  };
  const describe = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" && el.className.trim()
      ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };
  // The colour behind an element: its own background over its ancestors',
  // white at the root. A background image or gradient makes it unknown.
  const background = (el) => {
    const layers = [];
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage && style.backgroundImage !== "none") return null;
      const color = parse(style.backgroundColor);
      if (color && color.a > 0) {
        layers.push(color);
        if (color.a >= 1) break;
      }
    }
    return layers.reverse().reduce((acc, layer) => over(layer, acc), { r: 255, g: 255, b: 255, a: 1 });
  };

  const contrast = [];
  const sizes = new Map();
  const textColors = new Map();
  const backgrounds = new Map();
  for (const el of document.querySelectorAll("body *")) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!own || !visible(el)) continue;
    const style = getComputedStyle(el);
    const size = parseFloat(style.fontSize);
    const weight = parseInt(style.fontWeight, 10) || 400;
    sizes.set(size, (sizes.get(size) || 0) + 1);
    const bg = background(el);
    const fg = parse(style.color);
    const text = el.textContent.trim().replace(/\s+/g, " ").slice(0, 60);
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const needed = large ? 3 : 4.5;
    if (!bg) {
      contrast.push({ element: describe(el), text, verdict: "unknown", why: "text over an image or gradient" });
      continue;
    }
    const color = over(fg, bg);
    const value = Math.round(ratio(color, bg) * 100) / 100;
    textColors.set(hex(color), (textColors.get(hex(color)) || 0) + 1);
    backgrounds.set(hex(bg), (backgrounds.get(hex(bg)) || 0) + 1);
    if (value < needed) {
      contrast.push({ element: describe(el), text, ratio: value, needed, fg: hex(color), bg: hex(bg),
        verdict: "fails" });
    }
  }

  const targets = [];
  if (viewport === "mobile") {
    const interactive = "a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=link], [tabindex]:not([tabindex='-1'])";
    for (const el of document.querySelectorAll(interactive)) {
      if (!visible(el)) continue;
      const box = el.getBoundingClientRect();
      const small = Math.min(box.width, box.height);
      if (small < 44) {
        targets.push({ element: describe(el), text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 40),
          width: Math.round(box.width), height: Math.round(box.height), verdict: small < 24 ? "fails" : "below 44" });
      }
    }
  }

  const headings = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter(visible)
    .map((h) => ({ level: +h.tagName[1], text: h.textContent.trim().slice(0, 60) }));
  const skips = headings.filter((h, i) => i > 0 && h.level > headings[i - 1].level + 1)
    .map((h) => `h${h.level} "${h.text}" follows a lower level`);

  const unlabeled = [...document.querySelectorAll("input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea")]
    .filter(visible)
    .filter((el) => !(el.labels && el.labels.length) && !el.getAttribute("aria-label")
      && !el.getAttribute("aria-labelledby") && !el.getAttribute("title"))
    .map(describe);
  const noAlt = [...document.querySelectorAll("img")].filter(visible)
    .filter((img) => !img.hasAttribute("alt")).map((img) => img.getAttribute("src"));

  const sorted = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }));
  const typeSizes = [...sizes.keys()].sort((a, b) => a - b);
  return {
    viewport,
    contrast,
    targets,
    type: {
      sizes: typeSizes,
      distinct: typeSizes.length,
      smallest: typeSizes[0] ?? null,
      bodyTooSmall: viewport === "mobile" && typeSizes.length > 0 && sorted(sizes)[0].value < 16,
    },
    palette: { text: sorted(textColors), backgrounds: sorted(backgrounds) },
    headings: { list: headings, h1: headings.filter((h) => h.level === 1).length, skips },
    overflow: document.scrollingElement.scrollWidth > window.innerWidth + 1,
    alt: noAlt,
    labels: unlabeled,
  };
}

const browser = await playwright.chromium.launch();
const report = { url: args.url, name: args.name, measured: new Date().toISOString(), viewports: {} };
try {
  fs.mkdirSync(args.out, { recursive: true });
  for (const [label, size] of Object.entries(WIDTHS)) {
    const context = await browser.newContext({
      viewport: size,
      ...(args.storage ? { storageState: args.storage } : {}),
    });
    const page = await context.newPage();
    await page.goto(args.url, { waitUntil: "networkidle" });
    const shot = `${args.name}-${label}.png`;
    await page.screenshot({ path: path.join(args.out, shot), fullPage: true });
    report.viewports[label] = { screenshot: shot, ...(await page.evaluate(measure, label)) };
    await context.close();
  }
} finally {
  await browser.close();
}

const summary = Object.entries(report.viewports).map(([label, v]) => ({
  viewport: label,
  contrastFails: v.contrast.filter((c) => c.verdict === "fails").length,
  contrastUnknown: v.contrast.filter((c) => c.verdict === "unknown").length,
  targetsFail: v.targets.filter((t) => t.verdict === "fails").length,
  typeSizes: v.type.distinct,
  h1: v.headings.h1,
  headingSkips: v.headings.skips.length,
  overflow: v.overflow,
  missingAlt: v.alt.length,
  unlabeledFields: v.labels.length,
}));
report.summary = summary;
fs.writeFileSync(path.join(args.out, `${args.name}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(summary, null, 2));
