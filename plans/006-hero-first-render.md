# 006: No entrance animation on the hero text; sparkles do not grow from zero

**Blocking status:** none.

Canon: public-2026.11.06-1. Rules: KR-15 "No animation on first render" (judgement); detector G-2.

## Problem

1. `client/src/site/site.css:48`
   `.s-hero-text { position: relative; z-index: 2; display: grid; gap: 14px; animation: s-rise 0.6s var(--ease) both; }`
   The site is prerendered (`npm run build:site`), so the hero heading and lead are in the HTML. The animation hides them (`opacity: 0`, `both`) for 0.6s on every page load. The most important text on the page appears last.
2. `client/src/site/site.css:1976`
   `.cx-pr-star { … opacity: 0; transform: scale(0); }`
   The sparkles grow from nothing, revealed at line 1994 (`.cx-pr-art.is-l2 … { opacity: 1; transform: none; }`).

## Target

1. `.s-hero-text { position: relative; z-index: 2; display: grid; gap: 14px; }`. Remove the animation. Keep `@keyframes s-rise` only if `rg -n "s-rise" client/src` still finds another user; otherwise delete it (line 73).
2. `.cx-pr-star { … opacity: 0; transform: scale(0.5); }`. It still pops, but from a visible size. The fade from opacity carries the appearance.

## Steps

1. Edit line 48 as above.
2. Run `rg -n "s-rise" client/src`. If line 73 is the only hit, delete it.
3. Edit line 1976: `scale(0)` → `scale(0.5)`.

## Scope bounds

Do not touch scroll-triggered reveals (`Reveal` in motion.jsx). They start when the user scrolls, not on first render. Do not touch the menu open animation (`.s-menu`, line 29), which responds to a tap.

## Verification

Reload the home page with DevTools CPU throttling ×4: the hero heading is visible in the first painted frame. On a course page, level 2 of the project demo: the sparkles appear without a zero-size first frame.
