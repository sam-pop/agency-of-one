---
description: Final finish pass on one page or section, so it reads as finished, not just not-AI
argument-hint: "<target: page, route or section>  [dev-server-url | file.html]"
---

Run the Agency of One polish pass on: $ARGUMENTS

Polish finishes what's there. It doesn't change the direction, the palette or the fonts. If the target needs a different direction, say so and stop.

1. Find the skill folder `$S` (the absolute path the session hook printed; otherwise `${CLAUDE_PLUGIN_ROOT}/skills/agency-of-one`, `.claude/skills/agency-of-one` or `~/.claude/skills/agency-of-one`). Read `DESIGN.md`, then `$S/references/craft.md` §2, §2b, §3, §7, §10.
2. **Before:** render the target (`node $S/scripts/screenshot.mjs --url <url> --routes <route>` or `--file <page>.html`), run `node $S/scripts/plan-diff.mjs` and `node $S/scripts/slop-lint.mjs`, and look at the fold, mobile fold and full page. Keep the before captures (copy `.design-review/` to `.design-review/before-polish/`).
3. Fix, inside the target only, in this order:
   - every plan-diff ✖ and lint error that touches the target;
   - the plan-diff ▲ finish items: heading rhythm, stragglers (`text-wrap: pretty`), uneven headings (`text-wrap: balance`), grey on colour, lone cramped boxes, images shown larger than their pixels;
   - the finish details still on browser defaults (craft.md §10): selection, accent-color, caret, underline offset, focus ring, tabular numbers;
   - copy details (craft.md §2): typographic quotes and apostrophes, en dashes in ranges, non-breaking spaces in prices and times;
   - alignment to the grid: edges that almost line up should line up exactly.
4. Use only DESIGN.md tokens. A needed new token or font is a question for the user, not a fix.
5. **After:** render again, re-run plan-diff and lint (both must be clean for the target), and look at the same captures.
6. Report: what changed as a short list, the plan-diff and lint summary lines, and the before and after fold paths side by side. Anything you chose not to fix, with why.
