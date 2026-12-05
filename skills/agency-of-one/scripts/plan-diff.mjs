#!/usr/bin/env node
// plan-diff.mjs: did the build implement what DESIGN.md says?
// Research ("Design Theater", 2026) found >25% of an agent's stated design decisions
// never reach the output. This compares DESIGN.md tokens against what actually rendered.
//
//   node plan-diff.mjs [--design DESIGN.md] [--report .design-review/render-report.json]
//
// Checks: every typeface named in DESIGN.md §4 Type is actually loaded/rendered;
// every hex in §4 Colour appears in the rendered colours (ΔRGB < 18); rendered
// background/text colours with real area that are NOT in the plan; and the
// rendered font-size steps vs the plan's scale ratio.
import { readFileSync, existsSync } from "node:fs";

const a = process.argv.slice(2);
const opt = (n, d) => { const i = a.indexOf(`--${n}`); return i >= 0 ? a[i + 1] : d; };
const designPath = opt("design", "DESIGN.md"), reportPath = opt("report", ".design-review/render-report.json");
if (!existsSync(designPath) || !existsSync(reportPath)) { console.error(`Need ${designPath} and ${reportPath} (run screenshot.mjs first).`); process.exit(2); }
const design = readFileSync(designPath, "utf8");
const report = JSON.parse(readFileSync(reportPath, "utf8"));

// Preferred: the ```tokens JSON block in DESIGN.md. Fallback: the markdown tables.
let planFonts = [], planHex = [], ratio = null, base = null, fluid = [];
const tok = design.match(/```tokens\s*([\s\S]*?)```/);
if (tok) {
  try {
    const t = JSON.parse(tok[1]);
    planFonts = Object.values(t.fonts || {}).filter((f) => f && !/^</.test(f));
    planHex = Object.values(t.colors || {}).filter((c) => /^#[0-9a-f]{6}$/i.test(c) && c !== "#000000").map((c) => c.toLowerCase());
    ratio = t.scale?.ratio || null; base = t.scale?.base || null; fluid = t.scale?.fluid || [];
  } catch (e) { console.error(`tokens block is not valid JSON: ${e.message}`); process.exit(2); }
} else {
  const section = (title) => { const m = design.match(new RegExp(`###?\\s*${title}[\\s\\S]*?(?=\\n###? |$)`, "i")); return m ? m[0] : ""; };
  const typeSec = section("Type"), colourSec = section("Colou?r");
  planFonts = [...typeSec.matchAll(/^\|\s*(?:Display|Text|Body|Utility|Mono|Heading)[^|]*\|\s*([^|(]+)/gim)].map((m) => m[1].trim()).filter((f) => f && !/^<|^face/i.test(f));
  planHex = [...new Set([...colourSec.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toLowerCase()))];
  ratio = Number((typeSec.match(/ratio\s*<?\s*([\d.]+)/i) || [])[1]) || null;
  base = Number((typeSec.match(/base\s*<?\s*([\d.]+)/i) || [])[1]) || null;
  console.error("(note) No ```tokens block in DESIGN.md; parsed tables instead (less reliable).");
}
const steps = base && ratio ? Array.from({ length: 14 }, (_, i) => base * ratio ** (i - 4)) : [];
function okl(h) { const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16)));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s2 = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s2, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s2, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s2;
  return { L, C: Math.hypot(A, B), H: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360 }; }
const rgbToHex = (s) => { const m = s.match(/(\d+),\s*(\d+),\s*(\d+)/); return m ? "#" + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, "0")).join("") : null; };
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const near = (h1, h2, t = 18) => { const [a1, b1, c1] = hexRgb(h1), [a2, b2, c2] = hexRgb(h2); return Math.hypot(a1 - a2, b1 - b2, c1 - c2) < t; };

let fails = 0; const out = [];
// ---- brand check: the palette must contain the logo's colour (brand.json from brand-extract) ----
const brandFile = opt("brand", ".design-review/brand.json");
if (existsSync(brandFile)) { try { const bj = JSON.parse(readFileSync(brandFile, "utf8")); const prim = bj.brandHues?.[0]?.hex;
  if (prim && !bj.monochrome) { const P = okl(prim); const nearest = planHex.map((h) => ({ h, c: okl(h) })).filter((x) => x.c.C >= 0.04).map((x) => ({ ...x, d: Math.min(Math.abs(x.c.H - P.H), 360 - Math.abs(x.c.H - P.H)) })).sort((a, b) => a.d - b.d)[0];
    if (!nearest || nearest.d > 25) { fails++; out.push(`\n✖ BRAND: the planned palette doesn't contain the logo colour ${prim} (OKLCH hue ${Math.round(P.H)}°; nearest planned ${nearest ? `${nearest.h} at ${Math.round(nearest.c.H)}°` : "none"}). Build the palette from brand.json.`); }
    else out.push(`\n✓ BRAND: palette contains the logo hue (${prim} ≈ ${nearest.h})`); } } catch {} }
for (const page of report.pages) {
  const m = page.metrics; if (!m) continue;
  out.push(`\n## ${page.route}`);
  const loaded = (m.fontFacesLoaded || []).join(" ").toLowerCase();
  const rendered = (m.fontsRenderedByTextShare || []).map(([f]) => f.toLowerCase()).join(" ");
  for (const f of planFonts) {
    const key = f.toLowerCase().split(/\s+/)[0];
    const ok = loaded.includes(key) || rendered.includes(key);
    if (!ok) fails++;
    out.push(`${ok ? "✓" : "✖"} font  ${f}${ok ? "" : ": NOT loaded/rendered (fallback in use?)"}`);
  }
  if ((m.fontFacesFailed || []).length) { fails++; out.push(`✖ font faces failed to load: ${m.fontFacesFailed.join(", ")}`); }
  const renderedHex = [...(m.textColours || []), ...(m.backgroundsByArea || [])].map(([c]) => rgbToHex(c)).filter(Boolean).concat(rgbToHex(m.bodyBackground || "") || []);
  for (const h of planHex) { const ok = renderedHex.some((r) => near(r, h)); out.push(`${ok ? "✓" : "·"} colour ${h}${ok ? "" : " (not seen in top rendered colours; fine if it's a rare accent)"}`); }
  const stray = (m.backgroundsByArea || []).slice(0, 5).map(([c, area]) => [rgbToHex(c), area]).filter(([h]) => h && !planHex.some((p) => near(p, h, 24)));
  for (const [h, area] of stray) { if (area > 200000) { fails++; out.push(`✖ off-plan background ${h} covering ~${Math.round(area / 1000)}k px²`); } }
  const sizes = (m.fontSizeSteps || []).map(([s]) => parseFloat(s)).filter(Boolean).sort((x, y) => x - y);
  const tw = new Set([12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72, 96, 128]);
  if (sizes.length >= 4 && sizes.every((s) => tw.has(Math.round(s)))) { fails++; out.push(`✖ every rendered size is a Tailwind default step (${sizes.join("/")}); the plan's scale wasn't applied`); }
  else if (steps.length) {
    const maxStep = Math.max(...steps.filter((x) => x < 200));
    const off = sizes.filter((sz) => !steps.some((st) => Math.abs(st - sz) <= Math.max(1, st * 0.03)) && !(fluid.length && sz > base * ratio ** 2));
    out.push(`${off.length > 2 ? "▲" : "✓"} type scale: rendered ${sizes.join("/")} vs planned ${steps.filter((x) => x >= 10 && x <= maxStep).map((x) => x.toFixed(1)).join("/")}${off.length ? `; off-scale: ${off.join("/")}` : ""}`);
  } else out.push(`· rendered size steps: ${sizes.join("/")}`);
  if (m.centredTextShare > 0.7) { fails++; out.push(`✖ ${Math.round(m.centredTextShare * 100)}% of text blocks centred`); }
  if (m.upperTrackedLabels > 3) out.push(`▲ ${m.upperTrackedLabels} tracked uppercase labels rendered (eyebrow tell?)`);
  if (page.mobileHorizontalOverflow) { fails++; out.push("✖ horizontal overflow on mobile"); }
  // ---- beauty checks (desktop + mobile + no-JS merged) ----
  const D = page.beauty || {}, M = page.mobileBeauty || {};
  if (page.beauty) {
    const uniq = (a) => [...new Set(a.filter(Boolean))];
    const inv = uniq([...(D.invisibleContent || []), ...(M.invisibleContent || [])]);
    if (inv.length) { fails++; out.push(`✖ content left invisible after scrolling (a reveal animation never fired): ${inv.slice(0, 4).join(" | ")}`); }
    if ((page.noJsInvisible || []).length) { fails++; out.push(`✖ content hidden until JavaScript runs (no-JS render): ${page.noJsInvisible.slice(0, 3).join(" | ")}. Hide only from JS, after adding a class to <html>.`); }
    const ini = uniq([...(D.initialsAvatars || []), ...(M.initialsAvatars || [])]);
    if (ini.length) { fails++; out.push(`✖ initials placeholders in a people grid (${ini.join(", ")}) read as missing photos: same frame for everyone, with a designed no-photo state`); }
    const groups = [...(D.inconsistentImageGroups || []), ...(M.inconsistentImageGroups || [])].filter((g, k, a) => a.findIndex((x) => x.group === g.group) === k);
    for (const g of groups) { fails++; out.push(`✖ inconsistent photos in "${g.group}" (${g.n} images: aspect ×${g.arSpread}, height ×${g.heightSpread}, backdrop spread ${g.backdropSpread}${g.off?.length ? `; odd ones out: ${g.off.join(", ")}` : ""}): one crop, size and backdrop for all`); }
    const cen = Math.max(D.centredParagraphs || 0, M.centredParagraphs || 0);
    if (cen > 2) { fails++; out.push(`✖ ${cen} centred multi-line text blocks (hard to read; every page looks the same): left-align body copy`); }
    const caps = Math.max(D.capsHeadings || 0, M.capsHeadings || 0);
    if (caps > 3) { fails++; out.push(`✖ ${caps} uppercase-transformed labels/headings (${(D.capsSamples || M.capsSamples || []).slice(0, 3).join(" | ")}): sentence case`); }
    const bars = Math.max(D.dividerBars || 0, M.dividerBars || 0);
    if (bars > 1) { fails++; out.push(`✖ ${bars} short decorative divider bars (incl. ::before/::after): let space, scale or a ground change separate sections`); }
    const hdr = page.header || D.header;
    if (hdr && hdr.h1Size && hdr.h1Size < 40 && !hdr.foldImage) { fails++; out.push(`✖ no designed page header: h1 is ${Math.round(hdr.h1Size)}px and the fold has no image. Give each page a real header (scale, photo or a strong typographic moment)`); }
    else if (hdr && !hdr.h1Size) out.push("▲ no h1 on this page");
    if ((D.softCount || 0) > 0) out.push(`▲ ${D.softCount} image(s) shown larger than their pixels allow on 2x screens: ${D.softImages.slice(0, 3).join(", ")}. Show smaller or ask the client for originals.`);
    const hueOf = (h) => { const c = okl(h); return c.C < 0.04 ? null : c.H; };
    const palHues = planHex.map(hueOf).filter((h) => h !== null);
    const dist = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
    const clashes = (D.imageHues || []).filter((im) => im.coverage >= 0.25 && palHues.length && palHues.every((ph) => dist(ph, im.hue) > 45));
    if (clashes.length) out.push(`▲ people photos lean away from the palette: ${clashes.slice(0, 4).map((c) => `${c.img} (hue ${c.hue}°)`).join(", ")} vs palette hues ${palHues.map(Math.round).join("/")}°. Harmonise the photo treatment or check the palette against brand.json.`);
  }
  // ---- finish checks (lib/quality.mjs): desktop + 390px + the real pixels behind text in both folds ----
  const Q = page.quality || {};
  if (Object.keys(Q).length) {
    const all = (k) => Object.values(Q).flatMap((q) => q[k] || []);
    const uniqBy = (arr, f) => arr.filter((x, i, a) => a.findIndex((y) => f(y) === f(x)) === i);
    const show = (arr, f = (x) => (typeof x === "string" ? x : x.text), n = 3) => arr.slice(0, n).map((x) => `"${f(x)}"`).join(", ") + (arr.length > n ? ` +${arr.length - n} more` : "");
    const bad = (cond, msg) => { if (cond) { fails++; out.push(`✖ ${msg}`); } };
    const warn = (cond, msg) => { if (cond) out.push(`▲ ${msg}`); };
    if (page.pageErrors?.length) bad(true, `JavaScript error on load (reveals and interactions may silently fail): ${page.pageErrors[0]}`);
    const lc = uniqBy(all("lowContrast"), (x) => x.text);
    bad(lc.length, `${lc.length} text block(s) below WCAG contrast: ${lc.slice(0, 3).map((x) => `"${x.text}" ${x.ratio}:1 (needs ${x.need}${x.onImage ? ", over an image" : ""})`).join(", ")}. Darken the text, lighten or scrim the ground, or move text off the photo.`);
    const br = [...new Set(all("brokenImages"))]; bad(br.length, `broken or placeholder images: ${br.slice(0, 4).join(", ")}`);
    const oc = [...new Set(all("occluded"))]; bad(oc.length, `text covered by another element: ${show(oc)}`);
    const ov = [...new Set(all("overflowText"))]; bad(ov.length, `text clipped by its container: ${show(ov)} (wrap it, or use text-overflow: ellipsis on purpose)`);
    const tt = uniqBy(all("tinyText"), (x) => x.text); bad(tt.length, `text too small to read: ${tt.slice(0, 3).map((x) => `"${x.text}" ${x.px}px`).join(", ")} (body ≥ 14px, UI labels ≥ 12px)`);
    const ll = uniqBy(all("longLines"), (x) => x.text); bad(ll.length, `lines too long to read comfortably: ${ll.slice(0, 2).map((x) => `"${x.text}" ~${x.chars} characters`).join(", ")} (aim for 60–75; set a max-width in ch)`);
    const tl = uniqBy(all("tightLeading"), (x) => x.text); bad(tl.length >= 2, `${tl.length} multi-line text blocks with tight line height (${tl.slice(0, 2).map((x) => x.ratio).join(", ")}×): body text wants 1.45–1.7`);
    const ed = [...new Set(all("edgeText"))]; bad(ed.length, `body text touching the screen edge: ${show(ed)} (keep ≥ 16px of side margin, 20–24px on phones)`);
    const sk = [...new Set((Q.desktop?.skippedHeadings || []))]; bad(sk.length, `heading levels skip or are missing: ${sk.slice(0, 3).join(", ")} (screen readers navigate by them; style with classes, not levels)`);
    const nc = [...new Set(all("nestedCards"))]; bad(nc.length, `cards nested inside cards: ${show(nc)}. Flatten: one container, then spacing and type`);
    const cr = uniqBy(all("cramped"), (x) => x.text); bad(cr.length >= 2, `text crammed against the edge of its box: ${cr.slice(0, 3).map((x) => `"${x.text}" (${x.inset}px)`).join(", ")}: controls want ≥ 12px side padding, cards ≥ 20px`); warn(cr.length === 1, `text close to the edge of its box: "${cr[0]?.text}" (${cr[0]?.inset}px)`);
    const mf = Q.mobilefold?.foldAction; bad(mf && !mf.visible, `on a 390px phone the main action ("${mf?.label}") starts ${mf?.top}px down, below the first screen: shorten or resize the headline, or move the action up`);
    warn((Q.mobilefold?.h1Lines || 0) > 5, `the h1 wraps to ${Q.mobilefold?.h1Lines} lines on a phone: shorten it or set it smaller below 600px`);
    const go = [...new Set(all("grayOnColor"))]; warn(go.length, `grey text on a coloured ground looks washed out: ${show(go)}. Tint it from the ground's hue, or use white/ink`);
    const ch = Math.max(Q.desktop?.crowdedHeadings || 0, Q.mobile?.crowdedHeadings || 0), hc = Math.max(Q.desktop?.headingCount || 0, 1);
    warn(ch >= 2 && ch / hc >= 0.3, `${ch} of ${hc} headings sit as close to the content above as to their own: give headings more space above than below`);
    const st = [...new Set(all("stragglers"))]; warn(st.length >= 2, `${st.length} paragraphs end on a lone word: add \`text-wrap: pretty\` to body copy`);
    const ub = [...new Set(all("unbalancedHeadings"))]; warn(ub.length, `headings wrap unevenly (${show(ub, undefined, 2)}): add \`text-wrap: balance\` to headings`);
    const fh = Q.desktop?.flatHierarchy; warn(fh?.flat, `flat type hierarchy: h1 ${fh?.h1}px, h2 ${fh?.h2}px, body ${fh?.body}px. Make at least one step ≥ 1.25×`);
    warn(Q.desktop?.italicHero, `italic serif hero headline ("${Q.desktop?.italicHero}") is a common generated look; keep it only if the brief asks for it`);
    warn(Q.fold?.tallColumn, `in the opening section one column runs ${Q.fold?.tallColumn?.tall}px while its neighbour stops at ${Q.fold?.tallColumn?.short}px, leaving dead space beside it`);
    const us = uniqBy([...(Q.desktop?.unequalSiblings || []), ...(Q.mobile?.unequalSiblings || [])], (x) => x.list);
    const usMsg = us.slice(0, 3).map((x) => `"${x.list}" (${[x.heights && `heights ${x.heights}`, x.gaps && `gaps ${x.gaps}`, x.padding && `padding ${x.padding}`].filter(Boolean).join(", ")})`).join("; ");
    bad(us.length >= 2, `${us.length} groups of the same component with different sizes: ${usMsg}. Equal things share one height, gap and padding`); warn(us.length === 1, `same component, different sizes: ${usMsg}`);
    const nr = uniqBy([...(Q.desktop?.nestedRadius || [])], (x) => x.box); warn(nr.length, `inner corners rounder than their container allows: ${nr.slice(0, 3).map((x) => `"${x.box}" ${x.inner}px inside ${x.outer}px with a ${x.gap}px gap (want ~${x.want}px)`).join("; ")}`);
    const mn = Q.desktop?.mixedNumbers || []; warn(mn.length, `mixed number formats on one page (${mn.join(" vs ")}): pick one (with or without cents) and use tabular figures`);
    const bc = [...new Set(Q.desktop?.bareChanges || [])]; warn(bc.length, `changes without a baseline (${bc.slice(0, 3).join(", ")}): say what they compare to, e.g. "+12% vs last month"`);
    const sf = [...new Set(Q.desktop?.surfaces || [])]; if (sf.length) out.push(`· finish details still using browser defaults: ${sf.join("; ")}`);
  }
}
console.log(`plan-diff: ${planFonts.length} planned faces, ${planHex.length} planned colours${steps.length ? `, scale ${base}px × ${ratio}` : ""}${out.join("\n")}\n\n${fails ? `${fails} plan/implementation gap(s). Fix them, or amend DESIGN.md on purpose.` : "Plan and render agree."}`);
process.exit(fails ? 1 : 0);
