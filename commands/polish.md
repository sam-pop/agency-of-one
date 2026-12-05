---
description: Finish pass on one page or section of an existing site; decides first whether it needs polish, a rework, or nothing
argument-hint: "<target: page, route or section>  [dev-server-url | file.html | live URL]"
---

Run the Agency of One polish pass on: $ARGUMENTS

Polish finishes what's there. It keeps the content, the sections and their order, the brand, and DESIGN.md's tokens. Every change has to make the target clearly better; nothing changes just to look different.

## 1. Look and measure
1. Find the skill folder `$S` (the absolute path the session hook printed; otherwise `${CLAUDE_PLUGIN_ROOT}/skills/agency-of-one`, `.claude/skills/agency-of-one` or `~/.claude/skills/agency-of-one`). Read `DESIGN.md` if it exists, then `$S/references/craft.md`. If the target is an app or dashboard, read `$S/references/apps.md` too; if it is right-to-left or Chinese, Japanese or Korean, read `$S/references/i18n.md` first (its rules win).
2. **Only a live URL, no code?** Run `node $S/scripts/snapshot.mjs <url> polish/original.html` to save an editable copy plus a screenshot of the live page, compare the two, and work on the copy. Say in the report that the result is a redesigned page for whoever owns the real site.
3. Render the target (`node $S/scripts/screenshot.mjs --url <url> --routes <route>` or `--file <page>.html`), run `node $S/scripts/plan-diff.mjs` and `node $S/scripts/slop-lint.mjs`, and look at the fold, the mobile fold and the full page. Copy `.design-review/` to `.design-review/before-polish/`.

## 2. Decide how much to change (and say which, with the counts)
- **Rework:** the target fights its brand (palette against the logo), or it shows AI tells across three or more of colour, type, icons and copy, or plan-diff has more than about eight ✖. Polish won't fix that. Say so, recommend `/agency-of-one:design-review` and a new direction through the skill, and stop unless the user says to carry on.
- **Polish:** a designed screen with some findings. Run the passes below, keeping the palette, type, layout and imagery. Bigger ideas (a missing moment, a better hero image) go in the report as suggestions, not changes.
- **Leave it:** lint and plan-diff clean, nothing wrong to the eye. Say so plainly and suggest at most three refinements with exact values. Apply them only if the user agrees.

## 3. The passes, in this order, each across the whole target before the next
Order matters: spacing first because everything reads differently once the rhythm is right; copy before type and layout because a headline's length decides its size and where it sits; imagery and motion last because they should suit a screen that already works without them.
1. **Spacing and alignment:** every value on the 4px grid (lint `off-scale-spacing`); equal things the same size (plan-diff's sibling check: one row height and one gap per list, one padding per row of cards); less space inside a group than between groups; more space above a heading than below it; edges that almost line up made to line up exactly.
2. **Colour:** tokens only; grey on colour fixed; contrast fixed, including text over photos; the accent used for meaning, not decoration.
3. **Icons:** one set, one size, one stroke, coloured like their text; emoji and decorative icons removed.
4. **Copy:** typographic quotes and apostrophes, en dashes in ranges, non-breaking spaces in prices and times; no exclamation marks or greeting headlines in the interface; changes say what they compare to (`+12% vs last month`); one number format per screen; short, plain labels.
5. **Type:** hierarchy, measure, leading, `text-wrap: balance` on headings and `pretty` on body, tracking (see `/agency-of-one:typeset` for the full pass).
6. **Layout:** fix only what reads wrong (a dead band in the first screen, a column running far past the fold, the main action below a phone's first screen). Keep sections and their order.
7. **Details:** nested radii add up (inner = outer − the gap between them, plan-diff checks); focus rings, selection colour, accent-color, underline offset, tabular numbers; hover and pressed states inside the palette.
8. **Imagery:** one crop and backdrop per photo group (`photo-normalise.mjs`); images no larger than their pixels allow. Suggest, don't add, new imagery.
9. **Motion:** remove looping and bouncy motion and catch-all transitions; name the properties that transition; animate only transform, opacity and colour; one easing curve.

A needed new token, font or image is a question for the user, not a fix.

## 4. Check and report
Render again, re-run plan-diff and lint (both clean for the target), and look at the same captures. Final test: swap in a competitor's name. If the target would still fit them, say what would make it theirs alone.

Report: the triage call with its counts, a few lines per pass on what changed, the plan-diff and lint summaries, before and after fold paths side by side, and anything you chose not to change, with why.
