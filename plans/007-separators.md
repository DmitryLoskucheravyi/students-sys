# 007: No dot separators in UI text

**Blocking status:** none. This is the owner's standing rule: no `·` (or similar dot) separators in UI text; use a comma, a colon or «».

Canon: public-2026.11.06-1. Rule: US-001 "Explicit requirements outrank generic style lists" (judgement).

## Problem

- `client/src/pages/certificates/render.js:24` ``level: (l) => `РІВЕНЬ · ${l.toUpperCase()}`,``
- `client/src/pages/certificates/render.js:33` ``level: (l) => `LEVEL · ${l.toUpperCase()}`,``
- `client/src/site/courseBlocks.jsx:309` `<span className="cx-status">{res.status || 'помилка'} • {res.ms} мс</span>`

## Target

- line 24: ``level: (l) => `РІВЕНЬ: ${l.toUpperCase()}`,``
- line 33: ``level: (l) => `LEVEL: ${l.toUpperCase()}`,``
- line 309: `{res.status || 'помилка'}, {res.ms} мс`

## Steps

1. Make the three edits.
2. Run `rg -n "·| • " client/src --glob '!*.css'` and confirm no other UI strings remain (code comments do not count).

## Scope bounds

Only these strings. Do not change certificate layout or fonts.

## Verification

Generate one certificate in Ukrainian and one in English from the cabinet and check the level line fits on one line. On a course page with the API demo, send a request: the status reads «200, 312 мс».
