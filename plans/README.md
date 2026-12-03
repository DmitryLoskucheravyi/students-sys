# unslop plans

Audit run: 2026-12-03, at commit `e5e6983`. Canon `public-2026.11.06-1`, checksum `2ff9cedd3abd8868acb8ea7c4fffa3b32cd6ed6971788ad3aca4a1a8d19ab78f`, from the remote endpoint (provenance in `canon-run.json`). Detector 1.0.3: 678 raw findings, most rejected during verification (see the end of this file).

Execute with `unslop execute plans/NNN-….md`, one plan at a time. Plans that change the design system come first.

| # | Plan | Flags | Status |
|---|---|---|---|
| 001 | [Status, code-pane and star colours as tokens](001-status-and-code-tokens.md) | TOUCHES-DS | done |
| 002 | [Type scale for the site](002-type-scale.md) | **REQUIRES-APPROVAL**, TOUCHES-DS | waiting for owner |
| 003 | [Elevation tokens](003-elevation-tokens.md) | **REQUIRES-APPROVAL**, TOUCHES-DS | waiting for owner |
| 004 | [One kicker style](004-kicker-labels.md) | **REQUIRES-APPROVAL**, TOUCHES-DS | waiting for owner |
| 005 | [One icon set](005-one-icon-set.md) | **REQUIRES-APPROVAL** | waiting for owner |
| 006 | [No hero entrance animation; sparkles not from zero](006-hero-first-render.md) | none | done |
| 007 | [No dot separators in UI text](007-separators.md) | none | done |
| 008 | [Quiz move menu from the keyboard](008-quiz-move-menu-keyboard.md) | none | done |

## Rejected during verification

- **H-1 em dashes (20):** all in code comments, and in Ukrainian the dash is normal punctuation.
- **B-1 in `avatars.jsx`, `book3d.js` (~80):** artwork and canvas drawing, not UI colours.
- **DS-2a `#fff` / `#000` inside `color-mix` (~200):** mixing with white or black, not a palette colour.
- **B-6a `courseBlocks.jsx:290`:** the API demo does have loading, error and empty states.
- **B-8a `ui.jsx:409`:** the combobox button handles the keyboard; clicking the options is correct.
- **J-6 heading jumps:** the sections do have an `h2` above the `h3`.
- **G-5 durations > 300ms (84):** scroll-triggered entrances and decorative loops; no hover or press transition exceeds 300ms.
- **E-5 radii 24–32px on cards:** the rounded, playful style is consistent across the site and suits a children's school. Kept.
- **J-3a tight padding, J-4 tight line-height:** these are nav rows, tags and headings, not text containers or body copy.
- **Emoji 🏁 / 🎉:** content inside the Scratch and Python demos (🏁 is Scratch's own "when flag clicked").

## Checked and clean

Placeholder or service text in production (XP-33), invented proof or numbers (DEC-5), false urgency (LK-01), gray text on coloured backgrounds in the hero (XP-18), decorative gradients outside the tokens (DEC-9: the hero gradient is built from `--fill-light` / `--red-fill` / `--fill-deep`), reduced motion on the hero arrow.
