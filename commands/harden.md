---
description: Make one page or flow hold up with real content and real failures (states, long text, small screens, no JS)
argument-hint: "<target: page, form or flow>  [dev-server-url | file.html]"
---

Run the Agency of One hardening pass on: $ARGUMENTS

A design that only works with the sample content isn't finished. Hardening proves the target survives real content and real failures, without changing its look.

1. Find `$S` as in `/agency-of-one:polish`. Read `DESIGN.md` and `$S/references/craft.md` §7, §8, §10.
2. List every state the target can be in, then make sure each one is **designed** (in the page's own type and colour, not browser defaults) and **reachable** for capture:
   - empty (no items, no results, first visit), loading, error (network, validation, server), success, disabled;
   - forms: inline validation that names the problem and the fix; the success message only after a real send. With no endpoint, say how to apply or contact instead (never fake success);
   - missing data: a person without a photo (the same frame with the no-photo tile), a missing price or date, a missing logo.
3. Stress the content: a 40-character name, a three-line title, +30% text (translation), a 9-digit number, a very long word or URL. Nothing clips, overlaps or pushes the primary action off a 390px screen.
4. Stress the frame: 320px wide, 1920px wide, 200% zoom, keyboard only (visible focus, logical order, no traps), `prefers-reduced-motion`, and JavaScript off (content still visible; reveals only hide content after JS adds a class).
5. Capture states with `screenshot.mjs --state name=click:<selector>` (or `hash:` / `scroll:` / `hover:`), plus `--widths 320,1920`. Run plan-diff and lint.
6. Fix what fails inside the target, re-capture, and report: each state with its capture path, what you fixed, and anything that needs the client (an endpoint, copy for an error message, a no-photo policy).
