---
description: Type pass on one page or section: hierarchy, measure, leading, rhythm and line breaks
argument-hint: "<target: page, route or section>  [dev-server-url | file.html]"
---

Run the Agency of One typesetting pass on: $ARGUMENTS

1. Find `$S` as in `/agency-of-one:polish`. Read `DESIGN.md` (its type tokens are the source of truth) and `$S/references/typography.md` and `craft.md` §2.
2. Render the target and run plan-diff. Note the type findings: flat hierarchy, long lines, tight leading, tiny text, uneven headings, stragglers, crowded headings, crushed tracking.
3. Fix with the existing faces and scale:
   - **Hierarchy:** every step you use is ≥ 1.25× the next, and weight, colour and space carry contrast before size;
   - **Measure:** body 55–70ch (set a `max-width` in `ch`), captions and side notes shorter;
   - **Leading:** body 1.45–1.6 (serif higher), display 0.95–1.1, tightening as size grows;
   - **Rhythm:** more space above a heading than below, paragraph spacing of about one line;
   - **Line breaks:** `text-wrap: balance` on headings, `pretty` on body, hand breaks in the hero so no line ends on an article or preposition; check the hero at 390px (four lines at most);
   - **Tracking:** −0.01 to −0.03em on display only, never past −0.04em; open up small labels slightly; no tracked caps labels.
4. Changing a face or adding a scale step changes DESIGN.md: propose it with `node $S/scripts/type-specimen.mjs` renders and wait for approval.
5. Re-render, re-run plan-diff (type findings clean for the target), and report the changes with before and after fold paths.
