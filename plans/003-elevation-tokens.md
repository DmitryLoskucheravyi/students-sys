# 003: Elevation tokens instead of 38 hand-written shadows

**Blocking status:** `REQUIRES-APPROVAL`, `TOUCHES-DS`.

**Decision for the owner (before Step 1):**
- **Route A: three levels.** `--shadow-1` (small lift: chips, stickers), `--shadow-2` (cards, existing `--shadow`), `--shadow-3` (floating: sticky CTA, popovers). Every drop shadow maps to one of them. Some shadows get softer or stronger.
- **Route B: name the existing ones.** Each distinct shadow becomes a token as-is. No visible change, but the scale stays loose.
- Recommended: **A**.

Canon: public-2026.11.06-1. Rules: detector E-8, E-3 (detector 1.0.3), canon DEC-4 "Shadows only for real layers", KR-5 "Shadow for layers, border for state", US-004.

## Problem

The design system has one shadow token, `--shadow` (`themes.css`). The site writes 38 more by hand: in `client/src/site/site.css`, `client/src/site/course-card.css` and `client/src/styles.css`. Examples:
- `course-card.css:16` `.cc.is-dark { box-shadow: 0 14px 26px -10px rgb(23 21 30 / 0.28) }`
- `course-card.css:67` `.cc.is-dark:hover { box-shadow: 0 26px 34px -16px rgb(23 21 30 / 0.4) }`
- `site.css:68` `.s-hero-actions > .btn { box-shadow: 0 14px 34px -12px color-mix(in srgb, var(--tint) 60%, transparent); }`

Three surfaces combine a hairline border with a wide shadow (E-3): `site.css:1112` `.s-trial-facts li`, `site.css:1557` `.s-topics-box .s-topics`, `styles.css:212` `.page-dock`.

## Not part of this plan (already correct)

- `inset 0 0 0 1px …` rings (for example `.s-eyebrow`, `.cc.is-dark .cc-level`) are borders drawn with box-shadow. Leave them.
- The solid "3D button" offsets (`0 4px 0 color-mix(... #000)` on `.cc-go`, `.s-pill-arrow`, `.s-arrow`) are a deliberate press style. Leave them, or tokenise as `--press-depth` if you like.

## Target (Route A)

In `client/src/site/themes.css` `:root`:

```css
--shadow-1: 0 6px 14px -8px color-mix(in srgb, var(--tint) 30%, transparent);
--shadow-2: var(--shadow);
--shadow-3: 0 22px 44px -16px color-mix(in srgb, var(--tint) 45%, transparent);
```

## Steps

1. Add the tokens.
2. For every drop shadow (not inset, not a solid offset) in the three files, pick a level by role: element sits on the page → 1; card → 2; floats over content (sticky, popover, hover-lifted card) → 3.
3. For the three E-3 surfaces, keep either the border or the shadow: a popover (`.s-topics`) keeps shadow-3 and drops the border, a static list item (`.s-trial-facts li`) keeps the border and drops the shadow, and the cabinet `.page-dock` keeps shadow-3.

## Scope bounds

Do not change radii, borders (except the three E-3 surfaces), or the 3D press shadows.

## Verification

Screenshots of cards at rest and on hover, the sticky hero CTA on a phone, the topics popover, and the cabinet page dock, before and after.
