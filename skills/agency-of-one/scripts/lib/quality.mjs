// quality.mjs: rendered "does this look finished?" checks, run inside the page by screenshot.mjs.
// One self-contained function (Playwright serialises it), so no imports or outer variables.
//
// arg: { shot: base64 PNG of the current viewport or null, dpr, viewport: true when the capture is the
// visible viewport only (fold / mobile fold), mobile: true at 390px }
// Returns plain data; plan-diff.mjs turns it into verdicts.
export async function quality(arg) {
  const { shot, dpr = 1, viewport = false, mobile = false } = arg || {};
  const W = innerWidth, H = innerHeight;
  const cut = (s, n = 48) => (s || "").replace(/\s+/g, " ").trim().slice(0, n);

  // ---- colour helpers: let the browser parse any CSS colour (rgb, hex, oklch, color-mix…) ----
  const cvs = document.createElement("canvas"); cvs.width = cvs.height = 1; const cx = cvs.getContext("2d", { willReadFrequently: true });
  const cache = new Map();
  const rgba = (str) => {
    if (!str || str === "transparent") return [0, 0, 0, 0];
    if (cache.has(str)) return cache.get(str);
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = str; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data; const v = [d[0], d[1], d[2], d[3] / 255]; cache.set(str, v); return v;
  };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const over = (top, bot) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + bot[i] * (1 - a)).concat(1); };
  const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
  const L = ([r, g, b]) => (Math.max(r, g, b) + Math.min(r, g, b)) / 510;

  function* up(e) { for (let n = e; n && n.nodeType === 1; n = n.parentElement) yield n; }
  const vis = (e) => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; for (const n of up(e)) { const cs = getComputedStyle(n); if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) < 0.1) return false; } return true; };
  const hiddenAT = (e) => !!e.closest("[aria-hidden=true],[hidden],.sr-only,.visually-hidden,[data-device],noscript,template");
  const ownText = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\s+/g, " ").trim();
  const textRects = (e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].filter((x) => x.width > 0.5 && x.height > 0.5); };
  const lines = (e) => { const rs = textRects(e); const rows = []; for (const r of rs) { const row = rows.find((w) => Math.abs(w.top - r.top) < r.height * 0.5); if (row) { row.left = Math.min(row.left, r.left); row.right = Math.max(row.right, r.right); } else rows.push({ top: r.top, left: r.left, right: r.right, h: r.height }); } return rows.sort((a, b) => a.top - b.top); };

  // effective background: composite ancestor backgrounds; "image" when a picture or gradient is behind
  function background(e) {
    let col = [0, 0, 0, 0], image = false;
    const stack = [];
    for (const n of up(e)) { const cs = getComputedStyle(n); if (cs.backgroundImage && cs.backgroundImage !== "none") { image = true; break; } const c = rgba(cs.backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 0.99) break; } }
    if (!image) { const r = e.getBoundingClientRect(); const x = r.left + Math.min(r.width / 2, 40), y = r.top + r.height / 2;
      if (x >= 0 && y >= 0 && x < W && y < H) for (const el of document.elementsFromPoint(x, y)) { if (el === e || e.contains(el)) continue; if (el.contains(e)) break; if (/^(IMG|VIDEO|CANVAS|PICTURE)$/.test(el.tagName) || (el.tagName === "svg" && el.getBoundingClientRect().width > 200)) { image = true; break; } } }
    let base = [255, 255, 255, 1]; for (let i = stack.length - 1; i >= 0; i--) base = over(stack[i], base);
    return { col: base, image };
  }
  // sample the real pixels behind text from the viewport screenshot (for text over photos / gradients)
  let pix = null;
  if (shot) { try { const img = new Image(); img.src = "data:image/png;base64," + shot; await img.decode(); const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0); pix = { g, w: c.width, h: c.height }; } catch {} }
  function worstBehind(rect, fg) {
    // sample a ring just outside the text box (line-height gaps and margins are background, glyphs are not)
    if (!pix) return null; const rs = [], pad = 5;
    const get = (x, y) => { const X = Math.round(x * dpr), Y = Math.round(y * dpr); if (X < 0 || Y < 0 || X >= pix.w || Y >= pix.h) return null; const d = pix.g.getImageData(X, Y, 1, 1).data; return [d[0], d[1], d[2]]; };
    const n = 24;
    for (let i = 0; i <= n; i++) { const x = rect.left + ((rect.right - rect.left) * i) / n; for (const y of [rect.top - pad, rect.bottom + pad]) { const p = get(x, y); if (p) rs.push(ratio(fg, p)); } }
    for (let i = 0; i <= 8; i++) { const y = rect.top + ((rect.bottom - rect.top) * i) / 8; for (const x of [rect.left - pad, rect.right + pad]) { const p = get(x, y); if (p) rs.push(ratio(fg, p)); } }
    if (rs.length < 8) return null;
    rs.sort((a, b) => a - b); return rs[Math.floor(rs.length * 0.2)]; // 20th percentile: most of the ground must clear it
  }

  const all = [...document.querySelectorAll("body *")];
  const texts = all.filter((e) => ownText(e).length >= 2 && !hiddenAT(e) && !/^(SCRIPT|STYLE|NOSCRIPT|OPTION|TITLE)$/.test(e.tagName) && vis(e));
  const inView = (r) => r.bottom > 0 && r.top < H && r.right > 0 && r.left < W;
  const res = { lowContrast: [], grayOnColor: [], longLines: [], tightLeading: [], tinyText: [], skippedHeadings: [], crowdedHeadings: 0, headingCount: 0, stragglers: [], unbalancedHeadings: [], cramped: [], edgeText: [], overflowText: [], occluded: [], brokenImages: [], nestedCards: [], flatHierarchy: null, italicHero: null, foldAction: null, surfaces: [], tallColumn: null, unequalSiblings: [], nestedRadius: [], mixedNumbers: [], bareChanges: [] };

  for (const e of texts) {
    const cs = getComputedStyle(e), fs = parseFloat(cs.fontSize), fw = parseInt(cs.fontWeight) || 400, t = ownText(e);
    const rects = textRects(e); if (!rects.length) continue;
    const box = rects.reduce((a, r) => ({ left: Math.min(a.left, r.left), top: Math.min(a.top, r.top), right: Math.max(a.right, r.right), bottom: Math.max(a.bottom, r.bottom) }), { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 });
    const fg = rgba(cs.color); if (fg[3] < 0.05) continue;
    const large = fs >= 24 || (fs >= 18.6 && fw >= 700), need = large ? 3 : 4.5;
    // contrast
    if (!viewport || inView(box)) {
      const bg = background(e); let r = null, onImage = false;
      if (bg.image) { if (pix && inView(box)) { r = worstBehind(box, fg); onImage = true; } }
      else r = ratio(over(fg, bg.col), bg.col);
      if (r !== null && r < need - 0.05 && t.length >= 2) res.lowContrast.push({ text: cut(t), ratio: +r.toFixed(2), need, onImage });
      // grey text on a coloured ground
      if (!bg.image && sat(bg.col) > 0.3 && L(bg.col) < 0.85 && sat(fg) < 0.14 && L(fg) > 0.25 && L(fg) < 0.82 && t.length > 12) res.grayOnColor.push(cut(t));
    }
    if (viewport) continue; // layout checks run on the full page capture only
    const blockKids = [...e.children].some((c) => !/^inline/.test(getComputedStyle(c).display) && getComputedStyle(c).display !== "contents");
    const lh = parseFloat(cs.lineHeight) || fs * 1.2, ls = blockKids ? [] : lines(e), isBody = /^(P|LI|DD|BLOCKQUOTE|FIGCAPTION|TD)$/.test(e.tagName) || (e.tagName === "DIV" && t.length > 80);
    if (isBody && ls.length >= 3 && t.length >= 160) { const cpl = Math.round(e.textContent.replace(/\s+/g, " ").trim().length / ls.length); if (cpl > 90) res.longLines.push({ text: cut(t, 36), chars: cpl }); }
    if (isBody && ls.length >= 2 && fs <= 22 && lh / fs < 1.28) res.tightLeading.push({ text: cut(t, 36), ratio: +(lh / fs).toFixed(2) });
    const ui = e.closest("a,button,label,nav,th,td,[role=button],input,select");
    if (fs < (ui ? 11 : 12) && t.length >= (ui ? 2 : 20) && !e.closest("sup,sub")) res.tinyText.push({ text: cut(t, 30), px: +fs.toFixed(1) });
    // stragglers and unbalanced headings
    const wrap = (cs.textWrap || "") + " " + (cs.textWrapStyle || "");
    if (/^(P|LI|BLOCKQUOTE|DD)$/.test(e.tagName) && ls.length >= 2 && t.length >= 60 && !/pretty|balance/.test(wrap)) { const max = Math.max(...ls.map((l) => l.right - l.left)), last = ls[ls.length - 1]; if (last.right - last.left < Math.max(fs * 3.2, max * 0.12)) res.stragglers.push(cut(t, 36)); }
    if (/^H[1-3]$/.test(e.tagName) && ls.length >= 2 && !/balance|pretty/.test(wrap)) { const first = ls[0].right - ls[0].left, last = ls[ls.length - 1].right - ls[ls.length - 1].left; if (last < first * 0.42) res.unbalancedHeadings.push(cut(t, 40)); }
    // text against the viewport edge
    if (isBody && t.length > 40 && (box.left < 12 || W - box.right < 12) && box.right - box.left > 120) res.edgeText.push(cut(t, 36));
    // cramped: text close to the edge of the nearest visible box (card, button, badge)
    for (const n of [...up(e)].slice(0, 4)) {
      if (n === document.body || n === document.documentElement) break; const ns = getComputedStyle(n), nr = n.getBoundingClientRect();
      if (nr.width >= W * 0.9) break; // full-bleed bands are not boxes
      const parentBg = n.parentElement ? background(n.parentElement).col : [255, 255, 255, 1], own = rgba(ns.backgroundColor);
      const hasBox = (own[3] > 0.5 && Math.hypot(own[0] - parentBg[0], own[1] - parentBg[1], own[2] - parentBg[2]) > 12) || (parseFloat(ns.borderLeftWidth) >= 1 && rgba(ns.borderLeftColor)[3] > 0.3 && parseFloat(ns.borderTopWidth) >= 1);
      if (!hasBox) continue;
      const inset = Math.min(box.left - nr.left, nr.right - box.right), insetY = Math.min(box.top - nr.top, nr.bottom - box.bottom);
      const isControl = /^(A|BUTTON)$/.test(n.tagName) || n.getAttribute("role") === "button";
      if (inset < (isControl ? 10 : 12) || insetY < (isControl ? 4 : 8)) res.cramped.push({ text: cut(t, 30), inset: Math.round(Math.min(inset, insetY)) });
      break;
    }
    // clipped text
    for (const n of [...up(e)].slice(0, 3)) { const ns = getComputedStyle(n); if (/hidden|clip/.test(ns.overflowX + ns.overflow) && n.scrollWidth > n.clientWidth + 2 && ns.textOverflow !== "ellipsis" && !n.closest("[class*=carousel],[class*=scroll],[class*=marquee],[class*=line],[role=region]")) { res.overflowText.push(cut(t, 36)); break; } }
  }
  // occluded text: elementFromPoint only sees what's on screen, so full captures scroll through the page
  const occl = (e) => {
    if (!/^(H[1-6]|P|A|BUTTON|LI|LABEL|SPAN|DIV)$/.test(e.tagName)) return; const rs = textRects(e); if (!rs.length) return;
    const r = rs[0]; if (r.top < 0 || r.bottom > H || r.left < 0 || r.right > W) return;
    let hit = 0; for (const fx of [0.25, 0.5, 0.75]) { const x = r.left + r.width * fx, y = r.top + r.height / 2; const top = document.elementFromPoint(x, y); if (!top || top === e || top.contains(e)) continue; const ts = getComputedStyle(top); if (e.contains(top) && (ownText(top).length || !/absolute|fixed/.test(ts.position))) continue; if (/^(IMG|VIDEO|CANVAS)$/.test(top.tagName) || rgba(ts.backgroundColor)[3] > 0.6 || ownText(top).length > 1) hit++; }
    if (hit >= 2) res.occluded.push(cut(ownText(e), 36));
  };
  if (viewport) texts.forEach(occl);
  else { const y0 = scrollY, maxY = document.documentElement.scrollHeight; for (let y = 0; y < maxY; y += Math.round(H * 0.8)) { scrollTo(0, y); texts.forEach(occl); } scrollTo(0, y0); }
  if (!viewport) {
    // headings: levels and rhythm
    const hs = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter((h) => vis(h) && !hiddenAT(h));
    let prev = 0; for (const h of hs) { const lv = +h.tagName[1]; if (prev && lv > prev + 1) res.skippedHeadings.push(`h${prev} → h${lv} "${cut(h.textContent, 30)}"`); prev = lv; }
    if (!hs.some((h) => h.tagName === "H1")) res.skippedHeadings.push("no h1");
    for (const h of hs.filter((h) => /^H[2-4]$/.test(h.tagName))) {
      const p = h.previousElementSibling, n = h.nextElementSibling; if (!p || !n || !vis(p) || !vis(n)) continue; res.headingCount++;
      const r = h.getBoundingClientRect(), above = r.top - p.getBoundingClientRect().bottom, below = n.getBoundingClientRect().top - r.bottom;
      if (above >= 0 && below > 0 && above <= below * 1.05) res.crowdedHeadings++;
    }
    // broken images
    for (const im of document.querySelectorAll("img")) { const src = im.getAttribute("src"); if (!src || !src.trim() || /placeholder|placehold\.|dummyimage|via\.placeholder/i.test(src) || (im.complete && im.naturalWidth === 0 && vis(im))) res.brokenImages.push(cut(im.alt || src || "(no src)", 40)); }
    // nested cards: a bordered/shadowed rounded box inside another
    const card = (n) => { if (/^(IMG|INPUT|BUTTON|A|SELECT|TEXTAREA|svg|VIDEO|LI)$/.test(n.tagName)) return false; const s = getComputedStyle(n), r = n.getBoundingClientRect(); if (r.width < 120 || r.height < 70 || parseFloat(s.borderTopLeftRadius) < 6) return false; return s.boxShadow !== "none" || (parseFloat(s.borderTopWidth) >= 1 && rgba(s.borderTopColor)[3] > 0.2) || (rgba(s.backgroundColor)[3] > 0.5 && n.parentElement && Math.hypot(...rgba(s.backgroundColor).slice(0, 3).map((v, i) => v - background(n.parentElement).col[i])) > 10); };
    for (const n of all) { if (!vis(n) || !card(n)) continue; const inner = [...n.querySelectorAll("*")].find((c) => vis(c) && card(c)); if (inner) res.nestedCards.push(cut(n.textContent, 30)); }
    res.nestedCards = res.nestedCards.filter((t, i, a) => a.indexOf(t) === i);
    // hierarchy: h1 / h2 / body size steps
    const size = (sel) => { const el = [...document.querySelectorAll(sel)].find((x) => vis(x) && !hiddenAT(x)); return el ? parseFloat(getComputedStyle(el).fontSize) : null; };
    const pSizes = [...document.querySelectorAll("p")].filter((p) => vis(p) && p.textContent.trim().length > 60).map((p) => Math.round(parseFloat(getComputedStyle(p).fontSize)));
    const body = pSizes.length ? pSizes.sort((a, b) => pSizes.filter((v) => v === b).length - pSizes.filter((v) => v === a).length)[0] : null;
    const h1 = size("h1"), h2 = size("h2");
    if (h1 && body) { const steps = [h1, h2, body].filter(Boolean); const flat = steps.every((v, i) => i === 0 || steps[i - 1] / v < 1.25); res.flatHierarchy = { h1, h2, body, flat }; }
    const h1el = [...document.querySelectorAll("h1")].find(vis); if (h1el) { const s = getComputedStyle(h1el); if (s.fontStyle === "italic" && parseFloat(s.fontSize) >= 40) res.italicHero = cut(h1el.textContent, 40); }
    // equal things, equal sizes: lists of the same component share row height and gap; rows of cards share padding
    const sig = (n) => n.tagName + "." + [...n.classList].filter((c) => !/active|current|selected|open|is-|aria|hover|focus|tall|wide|first|last|featured/.test(c)).sort().join(".");
    for (const box of all) {
      const kids = [...box.children].filter((c) => vis(c) && !hiddenAT(c)); if (kids.length < 3) continue;
      // runs of consecutive siblings that are the same component (a class, or list items / links / rows)
      const runs = []; for (const k of kids) { const g = sig(k), last = runs[runs.length - 1]; if (last && last.g === g) last.ks.push(k); else runs.push({ g, ks: [k] }); }
      for (const { g, ks } of runs) {
        const [tag, ...cls] = g.split("."); if (ks.length < 3 || (!cls.join("") && !/^(LI|A|TR|BUTTON)$/.test(tag))) continue;
        const rs = ks.map((k) => k.getBoundingClientRect());
        const stacked = rs.every((r, i) => i === 0 || (r.top >= rs[i - 1].bottom - 1 && Math.abs(r.left - rs[0].left) < 2));
        const inRow = rs.every((r) => Math.abs(r.top - rs[0].top) < 2);
        const label = cut(ks[0].textContent, 24) || g;
        if (stacked) {
          const hs = rs.filter((r, i) => (ks[i].innerText || "").split("\n").length <= 1 && r.height < 80).map((r) => r.height);
          const gaps = rs.slice(1).map((r, i) => r.top - rs[i].bottom);
          const hSpread = hs.length >= 3 ? Math.max(...hs) - Math.min(...hs) : 0, gSpread = gaps.length >= 2 ? Math.max(...gaps) - Math.min(...gaps) : 0;
          if (hSpread > 4 || gSpread > 4) res.unequalSiblings.push({ list: label, rows: ks.length, heights: hSpread > 4 ? `${Math.round(Math.min(...hs))}–${Math.round(Math.max(...hs))}px` : null, gaps: gSpread > 4 ? `${Math.round(Math.min(...gaps))}–${Math.round(Math.max(...gaps))}px` : null });
        } else if (inRow) {
          const pads = ks.map((k) => { const c = getComputedStyle(k); return `${c.paddingTop} ${c.paddingLeft}`; });
          if (new Set(pads).size > 1 && ks.every((k) => parseFloat(getComputedStyle(k).paddingLeft) > 0)) res.unequalSiblings.push({ list: label, rows: ks.length, padding: [...new Set(pads)].slice(0, 3).join(" / ") });
        }
      }
    }
    // nested radius: an inner box's corner should be the outer radius minus the gap between them
    const boxy = (n) => { const c = getComputedStyle(n); return n.tagName === "IMG" || rgba(c.backgroundColor)[3] > 0.3 || (parseFloat(c.borderTopWidth) >= 1 && rgba(c.borderTopColor)[3] > 0.2) || c.boxShadow !== "none"; };
    for (const outer of all) {
      const oc = getComputedStyle(outer), R = parseFloat(oc.borderTopLeftRadius); if (!(R >= 8) || !vis(outer) || !boxy(outer)) continue;
      const or = outer.getBoundingClientRect();
      for (const inner of outer.children) {
        if (!vis(inner) || !boxy(inner)) continue; const ir = inner.getBoundingClientRect(), r = parseFloat(getComputedStyle(inner).borderTopLeftRadius) || 0;
        const gx = ir.left - or.left, gy = ir.top - or.top; if (gx < 2 || gx > 40 || Math.abs(gx - gy) > 4 || r < 1) continue;
        const want = Math.max(R - gx, 4); if (r > want + 4) res.nestedRadius.push({ box: cut(outer.textContent, 24) || outer.tagName.toLowerCase(), outer: Math.round(R), gap: Math.round(gx), inner: Math.round(r), want: Math.round(want) });
      }
    }
    // one number format per screen; changes say what they compare to
    const money = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) { const el = n.parentElement; if (!el || hiddenAT(el) || /^(SCRIPT|STYLE)$/.test(el.tagName) || !vis(el)) continue; for (const m of n.textContent.matchAll(/[$€£¥₪]\s?(\d{1,3}(?:,\d{3})+|\d{4,})(\.\d+)?/g)) money.push(m[0] + (m[2] ? "" : "")); }
    const withDec = money.filter((x) => /\.\d/.test(x)), noDec = money.filter((x) => !/\.\d/.test(x));
    if (withDec.length && noDec.length && money.length >= 3) res.mixedNumbers = [noDec[0], withDec[0]];
    for (const e of texts) { const t = ownText(e); if (!/^[+−\-–]\s?\d[\d,.]*\s?%?$|^[+−\-–]?\d+(?:\.\d+)?\s?%$/.test(t)) continue; const ctx = (e.parentElement?.parentElement || e.parentElement || e).textContent; if (!/\b(?:vs\.?|versus|from|than|since|compared|last|prev|previous|prior|week|month|quarter|year|yoy|mom|qoq|today|yesterday)\b/i.test(ctx)) res.bareChanges.push(t); }

    // finish details the browser otherwise decides
    const sel = getComputedStyle(document.body, "::selection").backgroundColor; if (!sel || rgba(sel)[3] === 0) res.surfaces.push("text selection colour (::selection)");
    const ctl = document.querySelector("input[type=checkbox],input[type=radio],input[type=range],progress"); if (ctl && getComputedStyle(ctl).accentColor === "auto") res.surfaces.push("form control colour (accent-color)");
    const link = [...document.querySelectorAll("main a, article a, p a")].find((x) => vis(x) && getComputedStyle(x).textDecorationLine.includes("underline")); if (link && getComputedStyle(link).textUnderlineOffset === "auto") res.surfaces.push("link underline offset (text-underline-offset)");
    const num = [...document.querySelectorAll("td,[class*=stat] ,[class*=price],[class*=figure]")].find((x) => /\d{2,}/.test(x.textContent) && vis(x)); if (num && !/tabular/.test(getComputedStyle(num).fontVariantNumeric)) res.surfaces.push("numbers in tables/figures (font-variant-numeric: tabular-nums)");
  }
  // fold: is the primary action visible? (mobile) · does one opening column run far past the fold? (desktop)
  if (viewport) {
    const h1x = [...document.querySelectorAll("h1")].find(vis); const hero = h1x ? (h1x.closest("section,header,[class*=hero],[class*=masthead],[class*=intro]") || h1x.parentElement) : null;
    const actions = [...document.querySelectorAll("a,button,[role=button]")].filter((b) => vis(b) && (!hero || hero.contains(b)) && !b.closest("nav,header nav,footer,[role=navigation],form") && (b.tagName === "BUTTON" || /\b(btn|button|cta|primary)\b/i.test(b.className + " " + (b.getAttribute("role") || ""))) && cut(b.textContent).length > 1 && cut(b.textContent).length < 40);
    const first = actions.map((b) => ({ b, r: b.getBoundingClientRect() })).filter((x) => x.r.top < H * 2.2).sort((a, b) => a.r.top - b.r.top)[0];
    if (first) res.foldAction = { label: cut(first.b.textContent, 30), visible: first.r.bottom <= H && first.r.top >= 0, top: Math.round(first.r.top) };
    const h1el = [...document.querySelectorAll("h1")].find(vis); if (h1el && mobile) res.h1Lines = lines(h1el).length;
    if (!mobile) { const sec = document.querySelector("main section, main > *, section"); if (sec) { const grid = [...sec.querySelectorAll("*")].find((n) => { const s = getComputedStyle(n); return /grid|flex/.test(s.display) && [...n.children].filter((c) => c.getBoundingClientRect().width > W * 0.25).length >= 2; }); if (grid) { const hs = [...grid.children].map((c) => c.getBoundingClientRect().height).filter((h) => h > 40); if (hs.length >= 2) { const mx = Math.max(...hs), mn = Math.min(...hs); if (mx > H * 1.3 && mn < mx * 0.5) res.tallColumn = { tall: Math.round(mx), short: Math.round(mn) }; } } } }
  }
  for (const k of Object.keys(res)) if (Array.isArray(res[k])) res[k] = res[k].filter((v, i, a) => a.findIndex((x) => JSON.stringify(x) === JSON.stringify(v)) === i);
  return res;
}
