# 001: Status green, code-pane and star colours as tokens

**Blocking status:** `TOUCHES-DS` (adds tokens to `client/src/styles.css` and `client/src/site/themes.css`). Not `REQUIRES-APPROVAL`: every value stays exactly as it renders today.

Canon: public-2026.11.06-1 (checksum 2ff9cedd…ab78f). Rules: detector B-1 / DS-2a (detector 1.0.3), canon US-004 (judgement).

## Problem

The site already has a token system (`var(--…)` in `themes.css` and `styles.css`), but the same raw colours are copied by hand across `client/src/site/site.css` and `client/src/site/course-card.css`:

- Success green `#e3f5e8` / `#1d6b37` (identical to the cabinet-only tokens `--left-ok-bg` / `--left-ok-ink`) at site.css lines 200, 214, 357, 581, 719, 720, 729, 731, 843, 861, 910. Example, line 357:
  `.lead-done-mark { … background: #e3f5e8; color: #1d6b37; … }`
- A second success green `#1e8a4c` at site.css 1225, 1267, 1308, 1321, 1766, and `#e6f6ec` at 1308.
- Code-pane surface `#1b1724` with text `#f5f0e9` (= `--on-dark`) at site.css 1220, 1278, 1280, 1623; signal green `#4dff88` (= `--trial`) at 1279, 1281, 1630.
- Syntax / terminal colours `#ffd479` (203, 713, 763, 764, 774) and `#86efac` (707, 714, 766, 768).
- Star / sticker yellow `#ffd43b` at course-card.css 36 and site.css 1976; its text colour `#1d1733` at course-card.css 36.
- `#9a5200` (= `--left-mid-ink`) at site.css 863.

## Target

In `client/src/styles.css`, inside the first `:root` block, add semantic tokens and point the cabinet ones at them:

```css
--ok-bg: #e3f5e8;
--ok-ink: #1d6b37;
--ok: #1e8a4c;
--warn-ink: #9a5200;
--left-ok-bg: var(--ok-bg);
--left-ok-ink: var(--ok-ink);
--left-mid-ink: var(--warn-ink);
```

In the `:root[data-theme='dark']` block add `--ok-bg: #12301f; --ok-ink: #7fdba0; --ok: #7fdba0; --warn-ink: #ffc56e;` and make the `--left-ok-*` / `--left-mid-ink` dark values `var(--ok-bg)` / `var(--ok-ink)` / `var(--warn-ink)`.

In `client/src/site/themes.css` `:root`, add one line with the site-only tokens:

```css
--code-bg: #1b1724; --code-ink: var(--on-dark); --code-signal: var(--trial); --code-warm: #ffd479; --code-ok: #86efac; --star: #ffd43b; --on-star: #1d1733;
```

## Repo conventions

Tokens are short kebab names declared in `:root`, documented in the comment at the top of `themes.css`. Derived colours use `color-mix`, as in `--fill-light: color-mix(in srgb, var(--red-fill) 78%, #fff);`. Add a line for the new tokens to that header comment.

## Steps

1. Add the tokens above.
2. In `site.css` and `course-card.css`, replace each raw value at the listed lines with its token: `#e3f5e8`→`var(--ok-bg)`, `#1d6b37`→`var(--ok-ink)`, `#1e8a4c`→`var(--ok)`, `#e6f6ec`→`var(--ok-bg)`, `#9a5200`→`var(--warn-ink)`, `#1b1724`→`var(--code-bg)`, `#f5f0e9` (only on the code-pane lines above)→`var(--code-ink)`, `#4dff88`→`var(--code-signal)`, `#ffd479`→`var(--code-warm)`, `#86efac`→`var(--code-ok)`, `#ffd43b`→`var(--star)`, `#1d1733`→`var(--on-star)`.
3. Leave `#fff` / `#000` inside `color-mix(...)` alone. Those are mixes with white and black, not palette colours.
4. Run `rg -n "#(e3f5e8|1d6b37|1e8a4c|e6f6ec|1b1724|4dff88|ffd479|86efac|ffd43b|1d1733)" client/src/site` and confirm the only remaining hits are token declarations.

## Scope bounds

Do not touch `client/src/avatars.jsx` or `client/src/book3d.js`: their hex values are illustration and canvas artwork, not UI. Do not touch the per-course themes (`.ct-*` in styles.css). Do not change any rendered colour except `#e6f6ec`→`#e3f5e8` (a near-identical shade).

## Verification

- `npm run build` passes.
- Open the home page, a course page with the Scratch, API and quiz demos, and the lead-form success state. Compare screenshots before and after: there should be no visible difference.
- Cabinet: the "lessons left" badges look the same in light and dark themes.
