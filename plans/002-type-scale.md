# 002: A type scale for the site

**Blocking status:** `REQUIRES-APPROVAL`, `TOUCHES-DS`.

**Decision for the owner (before Step 1):**
- **Route A: snap to a scale.** Every literal size moves to the nearest step of a 9-step scale. Many texts shift by 0.5–1px; the page reads as more consistent. This is a visible change.
- **Route B: tokens without snapping.** Only sizes used 5+ times become tokens; one-offs stay. No visible change, but most of the drift stays.
- Recommended: **A**, done section by section with before/after screenshots.

Canon: public-2026.11.06-1. Rules: detector J-10, J-5 (detector 1.0.3), canon US-004.

## Problem

`client/src/site/site.css` uses **33 different literal font sizes** (counted from `font-size:` and the `font:` shorthand):
11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 16.5, 17, 18, 19, 20, 21, 22, 23, 24, 26, 28, 30, 32, 34, 44, 54, 56, 64, 72, 86, 130, 140 px.
Half-pixel neighbours (13 / 13.5, 14 / 14.5, 15 / 15.5, 16 / 16.5) show sizes chosen per block, not from a scale. Six places use 11px (for example `.s-art-ava`, `.s-rm-card small`, `.s-rm-finish-head small`), which is too small for a children's audience on a phone.

## Target (Route A)

In `client/src/site/themes.css` `:root`:

```css
--fs-xs: 12px; --fs-sm: 13.5px; --fs-base: 15px; --fs-md: 17px; --fs-lg: 20px;
--fs-xl: 24px; --fs-2xl: 30px; --fs-3xl: 44px; --fs-4xl: 64px;
```

Mapping: 11–12.5→xs, 13–14→sm, 14.5–16→base, 16.5–18→md, 19–22→lg, 23–26→xl, 28–34→2xl, 44–56→3xl, 64–86→4xl. Keep `clamp(...)` display sizes and the 130 / 140px decorative numerals as they are. Body copy (`.s-lead`, paragraphs) stays at 16–16.5px on phones, so it maps to md, not base.

## Repo conventions

Mobile first: base styles for the phone, with `@media (min-width: 600px | 900px | 1200px)` overrides. Keep each override; only swap the literal for the token.

## Steps

1. Add the tokens.
2. Work through site.css one `/* ───────── Section ───────── */` block at a time, replacing literals with tokens following the mapping.
3. Apply the same mapping to `client/src/site/course-card.css`.
4. Afterwards, `rg -o "font-size: *[0-9.]+px" client/src/site/*.css` should list only the decorative exceptions.

## Scope bounds

Not the cabinet (`client/src/styles.css`); it gets its own plan if wanted. Do not change `line-height`, weights or letter-spacing in this plan.

## Verification

Screenshots at 375px and 1280px of the home page, a course page, the trial block and the footer, before and after. No text overflows its container (chips, buttons, pills). A good place to look is `.s-head-cta` at 375px, because of the existing «Записати» / «Записати дитину» switch.
