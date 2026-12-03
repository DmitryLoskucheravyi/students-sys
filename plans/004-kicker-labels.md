# 004: One kicker style instead of six

**Blocking status:** `REQUIRES-APPROVAL`, `TOUCHES-DS`.

**Decision for the owner (before Step 1):** pick the kicker font.
- **Route A: display font** (`var(--display)`, 800, 13px), as `.cx-kicker` and `.s-program-part` use today.
- **Route B: body font** (Onest, 800, 13px), as `.s-format-eyebrow` and `.s-cab-sub` use today.
- Recommended: **A**, because it matches the headings it sits above.

Canon: public-2026.11.06-1. Rule: DEC-7 "Labels above headings only as a system" (judgement), US-004.

## Problem

Small uppercase labels above headings are written six separate ways in `client/src/site/site.css`, each with its own size, font and letter-spacing:

| line | selector | size | font | tracking |
|---|---|---|---|---|
| 89 | `.s-rm-card small` | 11px | body | 0.07em |
| 99 | `.s-rm-finish-head small` | 11px | body | 0.07em |
| 673 | `.s-program-part` | 13px | display | 0.04em |
| 841 | `.s-cab-sub` | 13px | body | 0.06em |
| 898 | `.s-format-eyebrow` | 13px | body | 0.1em |
| 1212 | `.cx-kicker` | 13px | display | 0.08em |
| 1303 | `.cx-card-tag` | 12px | display | 0.04em (pill tag) |

## Target

One rule in site.css, near the top (after `.s-big`):

```css
.s-kicker { font: 800 13px/1.2 var(--display); letter-spacing: 0.06em; text-transform: uppercase; }
```

Each selector above keeps only its colour and spacing and gets its font settings from `.s-kicker`. Do this either by adding `s-kicker` to the element's className in JSX, or by listing the selectors in one `:is(...)` rule. Choose the JSX class; it is easier to find.

## Steps

1. Add `.s-kicker`.
2. Find each element by its class in `client/src/site/*.jsx` (`rg -n "s-rm-card|s-program-part|s-cab-sub|s-format-eyebrow|cx-kicker" client/src/site`) and add `s-kicker`.
3. In each original rule, delete `font-size`, `font`, `font-weight`, `letter-spacing` and `text-transform`. Keep colour, margin and display.
4. Leave `.cx-card-tag` as a pill tag (it is a tag, not a kicker); only align its letter-spacing to 0.06em.

## Scope bounds

Footer column titles (`.s-foot-col h2`) are headings, not kickers. Leave them.

## Verification

Screenshots of the roadmap cards, the program section, the format section and a course page's blocks. All kickers share one size and tracking. Nothing wraps differently on a 375px screen.
