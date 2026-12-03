# 005: One icon set on the site

**Blocking status:** `REQUIRES-APPROVAL`.

**Decision for the owner (before Step 1):**
- **Route A: draw the missing icons in the school's own set** (`client/src/icons.jsx`: 24px grid, stroke 1.9, round caps, one detail in the `ia` accent). The site matches the cabinet completely. About 20 icons to draw.
- **Route B: keep Lucide behind the adapter.** Add the Lucide icons to `icons.jsx` as re-exports with `strokeWidth={1.9}`. One import point, matching stroke, but no accent detail, so they still look a little different.
- Recommended: **A** for icons shown large (section and course icons), **B** for small inline ones.

Canon: public-2026.11.06-1. Rules: ST-1 "Icons come from one chosen set", KR-11 "Icon stroke matches the adjacent text" (judgement); detector B-4.

## Problem

The cabinet and most of the site use the school's own icons from `client/src/icons.jsx` (stroke 1.9, accent detail). Four site files import Lucide directly, which uses stroke 2 and no accent:
- `client/src/site/courseBlocks.jsx:9` `import { Cat, Earth, Star, Trophy } from 'lucide-react';`
- `client/src/site/pages.jsx:19` `Atom, CodeXml, Compass, Gamepad2, Keyboard, Puzzle, Rocket, Search, Server, Sparkles, SquareTerminal`
- `client/src/site/decor.jsx:13` and `client/src/site/direction.jsx:13` (multi-line imports)

## Steps (Route B, the mechanical part)

1. In `icons.jsx`, add `import { … } from 'lucide-react';` for every icon listed above (collect the full lists from decor.jsx and direction.jsx), and export each one as `export const IconAtom = (p) => <Atom strokeWidth={1.9} aria-hidden="true" {...p} />;` (the name is `Icon` + the Lucide name).
2. In the four site files, replace the Lucide import with imports from `../icons.jsx` and rename the usages.
3. `rg -n "from 'lucide-react'" client/src` then shows only `icons.jsx`.

For Route A, after Step 1 replace each re-export's body with a hand-drawn `<I>` path, one at a time.

## Scope bounds

Do not change icon sizes or positions.

## Verification

Home, a course page and a direction page at 375px and 1280px: icons in the same row look the same weight. `npm run build` passes and the bundle no longer pulls Lucide into site chunks except through icons.jsx.
