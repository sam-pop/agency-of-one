#!/usr/bin/env node
// snapshot.mjs: save a live page (or a local HTML file) as one editable static HTML file, plus a
// screenshot of what the live page looked like. For polishing or upgrading a site whose code you don't have.
//
//   node snapshot.mjs <url | file.html> <out.html> [--dark | --light] [--width 1440]
//
// Writes <out.html> (stylesheets inlined, every link and image made absolute, lazy images made eager,
// scripts removed so the page holds still) and <out>.live.png (full-page capture of the live page).
// Scrolls the whole page first so lazy sections and images load. Things drawn by scripts (canvas,
// WebGL, video players) don't survive: describe them from the .live.png. Fonts served without CORS
// may fall back; compare the two before editing.
// Needs Playwright:  npm i -D playwright && npx playwright install chromium

import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const a = process.argv.slice(2);
const pos = a.filter((x, i) => !x.startsWith("--") && !(a[i - 1] === "--width"));
const [target, outArg] = pos;
if (!target || !outArg) { console.error("usage: node snapshot.mjs <url | file.html> <out.html> [--dark | --light] [--width 1440]"); process.exit(1); }
const width = Number(a.includes("--width") ? a[a.indexOf("--width") + 1] : 1440);
if (!Number.isInteger(width) || width < 320) { console.error("--width must be a whole number of at least 320"); process.exit(1); }
const scheme = a.includes("--dark") ? "dark" : a.includes("--light") ? "light" : "no-preference";
const url = /^https?:\/\//i.test(target) ? target : existsSync(target) ? pathToFileURL(resolve(target)).href : null;
if (!url) { console.error(`not a URL or an existing file: ${target}`); process.exit(1); }
const out = resolve(outArg), shot = out.replace(/\.html?$/i, "") + ".live.png";
mkdirSync(dirname(out), { recursive: true });

let chromium;
for (const base of [join(process.cwd(), "package.json"), import.meta.url]) {
  try { const mod = createRequire(base)("playwright"); chromium = mod.chromium || mod.default?.chromium; if (chromium) break; } catch {}
}
if (!chromium) { console.error("Playwright not found in this project. Run: npm i -D playwright && npx playwright install chromium"); process.exit(2); }

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
const page = await ctx.newPage();
try { await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }); }
catch { await page.goto(url, { waitUntil: "load", timeout: 60000 }); } // sites that never go idle (analytics, chat widgets)
// scroll through so lazy sections, images and reveal animations all fire, then settle at the top
await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 150)); } scrollTo(0, 0); await document.fonts?.ready; });
await page.waitForTimeout(800);
await page.screenshot({ path: shot, fullPage: true });

// stylesheets: fetch from Node (no CORS), make their url()s absolute, inline them in order
const sheets = await page.evaluate(() => [...document.querySelectorAll('link[rel~="stylesheet"][href]')].map((l) => l.href));
const css = {};
for (const href of sheets) {
  try { const r = await ctx.request.get(href, { timeout: 20000 }); if (!r.ok()) continue; const t = await r.text();
    css[href] = t.replace(/url\(\s*(['"]?)(?!data:|https?:|\/\/|#)([^'")]+)\1\s*\)/g, (_, q, p) => `url("${new URL(p, href).href}")`)
                 .replace(/@import\s+(['"])(?!https?:)([^'"]+)\1/g, (_, q, p) => `@import "${new URL(p, href).href}"`);
  } catch {}
}
// fonts: embed them, since a copy opened elsewhere can't load fonts the site serves without CORS (cap 8 MB)
let fontBytes = 0; const fontCache = {};
for (const href of Object.keys(css)) {
  // one file per @font-face: the woff2 if offered, else the first source (browsers never need the rest)
  const urls = [...new Set([...css[href].matchAll(/@font-face\s*\{[^}]*\}/g)].map((m) => { const us = [...m[0].matchAll(/url\("([^"]+\.(?:woff2?|ttf|otf)(?:\?[^"]*)?)"\)/g)].map((u) => u[1]); return us.find((u) => /\.woff2(\?|$)/.test(u)) || us[0]; }).filter(Boolean))];
  for (const u of urls) {
    if (!fontCache[u] && fontBytes < 8e6) { try { const r = await ctx.request.get(u, { timeout: 20000 }); if (r.ok()) { const b = await r.body(); fontBytes += b.length; const ext = u.split("?")[0].split(".").pop(); fontCache[u] = `data:font/${ext};base64,${b.toString("base64")}`; } } catch {} }
    if (fontCache[u]) css[href] = css[href].split(`url("${u}")`).join(`url("${fontCache[u]}")`);
  }
}
const html = await page.evaluate(({ css, source }) => {
  const abs = (v) => { try { return new URL(v, document.baseURI).href; } catch { return v; } };
  for (const l of document.querySelectorAll('link[rel~="stylesheet"][href]')) { if (css[l.href] === undefined) { l.setAttribute("href", l.href); continue; } const s = document.createElement("style"); s.setAttribute("data-from", l.href); if (l.media) s.media = l.media; s.textContent = css[l.href]; l.replaceWith(s); }
  for (const s of document.querySelectorAll("style:not([data-from])")) s.textContent = s.textContent.replace(/url\(\s*(['"]?)(?!data:|https?:|\/\/|#)([^'")]+)\1\s*\)/g, (_, q, p) => `url("${abs(p)}")`);
  for (const im of document.querySelectorAll("img")) {
    const lazy = im.getAttribute("data-src") || im.getAttribute("data-lazy-src"); if (lazy && (!im.getAttribute("src") || /^data:/.test(im.getAttribute("src")))) im.setAttribute("src", lazy);
    if (im.currentSrc && !/^data:/.test(im.currentSrc)) im.setAttribute("src", im.currentSrc);
    im.removeAttribute("loading"); im.removeAttribute("srcset"); im.removeAttribute("sizes"); // the chosen source is kept; srcset would point at relative files
  }
  for (const s of document.querySelectorAll("picture source")) s.remove();
  for (const [sel, attr] of [["a[href]", "href"], ["[src]", "src"], ["video[poster]", "poster"], ["form[action]", "action"], ["link[href]", "href"]]) for (const el of document.querySelectorAll(sel)) { const v = el.getAttribute(attr); if (v && !/^(#|data:|mailto:|tel:|javascript:)/.test(v)) el.setAttribute(attr, abs(v)); }
  for (const el of document.querySelectorAll("[style*='url(']")) el.setAttribute("style", el.getAttribute("style").replace(/url\(\s*(['"]?)(?!data:|https?:|\/\/)([^'")]+)\1\s*\)/g, (_, q, p) => `url("${abs(p)}")`));
  for (const s of document.querySelectorAll('script, noscript, link[rel="preload"], link[rel="modulepreload"], link[rel="prefetch"], iframe[src*="googletagmanager"]')) s.remove();
  for (const el of document.querySelectorAll("*")) for (const at of [...el.attributes]) if (/^on/i.test(at.name)) el.removeAttribute(at.name);
  document.querySelector("base")?.remove();
  // cookie and consent overlays aren't part of the design
  let banners = 0; for (const el of document.querySelectorAll("[id],[class]")) { const k = (el.id + " " + el.className).toLowerCase(); if (/cookie|consent|gdpr|onetrust|cookiebot|cmp-|cc-window|privacy-banner/.test(k) && /fixed|sticky/.test(getComputedStyle(el).position) && el.isConnected) { el.remove(); banners++; } }
  document.documentElement.dataset.snapshotBannersRemoved = banners;
  return `<!doctype html>\n<!-- snapshot of ${source} taken ${new Date().toISOString()} by agency-of-one snapshot.mjs: an editable copy, not the live site -->\n` + document.documentElement.outerHTML;
}, { css, source: url });
writeFileSync(out, html);
const missed = sheets.filter((h) => css[h] === undefined);
await browser.close();
const banners = +(html.match(/data-snapshot-banners-removed="(\d+)"/) || [0, 0])[1];
console.log(`✓ ${out}  (${Math.round(html.length / 1024)} KB, ${Object.keys(css).length}/${sheets.length} stylesheets inlined, ${Object.keys(fontCache).length} fonts embedded${banners ? `, ${banners} cookie banner(s) removed` : ""}${missed.length ? `; kept as links: ${missed.slice(0, 3).join(", ")}` : ""})`);
console.log(`✓ ${shot}  (the live page, for comparison)`);
console.log("Render the copy (screenshot.mjs --file) and compare it with the .live.png before editing; describe anything that didn't survive.");
