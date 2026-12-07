# Design system

## Direction

The redesign pairs a restrained mineral-neutral workspace with INVORA's existing violet identity. Public pages use open, product-led layouts; signed-in work uses familiar, task-first navigation and denser information. The old dark green and cinematic cave treatment is retired.

## Color

- Canvas: `#F3F5F2`; panels: `#FFFFFF`; secondary surface: `#EDF0EC`; rules: `#DFE4DF`.
- Text: `#222822`; secondary text: `#536057`; tertiary text: `#718078`.
- Brand: `#5B43D6`; strong action: `#4932BD`; soft selection: `#EFEDFB`.
- Semantic positive, warning, danger, and chart colors stay distinct from brand violet.
- Dark mode uses `#151916` canvas, `#1D231F` panels, and a pale violet brand signal.

## Workspace

- A fixed charcoal navigation rail anchors signed-in pages. The selected route has a muted violet surface and a clear leading marker.
- The top bar holds global search, alerts, appearance controls, and the primary add-product action.
- Main content uses a broad responsive work area. Product tables, filters, forms, alerts, and chart panels share border, radius, and focus vocabulary.
- The Overview metrics form a single readout strip; activity, stock movements, categories, and alerts remain separate work areas.

## Public pages

- Public navigation and calls to action use the logo's violet. The homepage presents the animated product-to-workspace-to-report flow on an uncluttered surface.
- Product and policy pages share the same type, color, button, and footer system. Claims remain limited to capabilities present in the application.

## Typography and interaction

- IBM Plex Sans is the shared interface and display family; IBM Plex Mono is reserved for compact metadata and measurements.
- Controls share consistent dimensions, focus rings, disabled states, and 150–250 ms feedback. Motion signals real navigation, state, or product flow.
- Respect `prefers-reduced-motion`; keep tables, form labels, and operational text still and readable.
