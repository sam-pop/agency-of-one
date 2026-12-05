# Apps and dashboards

Marketing pages are read once; an app is used for hours. The craft standard is the same, but the balance flips: **the interface recedes and the content carries the colour.** Read this before designing or polishing anything people work in (dashboards, admin panels, portals, member areas, tools).

## Surfaces and colour
- Grounds, panels, borders and body text come from one neutral ramp, tinted only slightly toward the brand. A screen whose surfaces read as blue, green or brown has gone too far; people stare at it all day.
- The brand colour becomes the accent: the primary action, the current selection, the one figure that matters. Used rarely, it reads as meaning.
- Charts, avatars, product photos and status are where colour lives. Each hue means something (a series, a state), and states (success, warning, error) are toned to sit in the palette, always with a label or icon too.
- Depth: on dark themes, surface steps and hairlines (the text colour at 6–10% opacity), not shadows. On light themes, small neutral shadows only for things that float (menus, dialogs).
- Three text roles (primary, secondary, muted), not a dozen near-identical greys.

## Density and the shell
- Real application proportions: the shell fills the viewport; a sidebar of about 240–280px; fluid content capped around 1440–1600px. Never squeeze an app into a narrow centred column.
- Navigation is the densest region: rows about 32–36px tall with 2–4px between them, icons in one column, labels starting on one line. A group label sits much closer to its own items than to the group above.
- Padding follows density: compact panels and sidebars about 16px, cards 20–24px, page edges 24–32px. Same component, same padding, everywhere.
- Tables: header, row hover, selected row and keyboard focus each look different; numbers right-aligned in `tabular-nums`; one row height.

## Figures and charts
- A stat card is a label, a figure and a change that says what it compares to (`+12% vs last month`). No sparklines, mini bars or icons added to fill it. One number format across the screen.
- Charts have a hierarchy, like type: one main chart is clearly the largest, drawn with care; everything else is smaller and of a different kind (a ranked list with thin bars, a short table).
- One accent per chart for the thing being tracked; everything else in neutral steps. Several hues only when series must be told apart, and one still leads.
- Pick the chart for the data: trend → line, comparison → bars, share → one stacked bar or a ranked list, a single goal → a progress bar. Muted grid, small muted labels in sentence case.
- Replace placeholder data with plausible data that tells something; never `$123,456` or `[X]`.
- Vary the grid: three or four compact stats over one wide chart, or a wide chart beside a narrow list, not a wall of equal cards.

## Components
- Radius by size and nesting: controls 8–10px, cards 12–16px, panels 14–20px; an inner radius is the outer radius minus the gap between them (plan-diff checks). Not everything is a pill.
- Counts and meta are quiet text, not glowing pills. Keyboard shortcuts are small keycaps.
- The active nav item is a small surface step with a hairline, not a gradient or a glow.
- Hover is a quick colour or surface change; press is a tiny scale-down; menus fade and rise a few pixels from where they open; changed numbers tween. Nothing loops unless it is live.
- Empty, loading and error states are designed for every list, table and chart (`/agency-of-one:harden`).

## Copy in the interface
- The page title names the context (the page, the period: `October 2026`), never a greeting (`Welcome back, Sam! 👋`).
- No exclamation marks. Labels and buttons end without a period. Short labels (`Search`, not `Search anything…`).
- Badges (`PRO`, `New`, `Beta`) only when the product truly needs them, as quiet text.

## Mobile
- A dense view gets simpler on a phone (fewer columns and rows, the main chart first), never just zoomed down. No text under 11px. The primary action stays reachable.
