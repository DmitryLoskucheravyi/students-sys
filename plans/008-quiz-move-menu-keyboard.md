# 008: The «Перекласти в папку» menu works from the keyboard

**Blocking status:** none.

Canon: public-2026.11.06-1. Rule: detector B-8a (detector 1.0.3).

## Problem

`client/src/pages/quizzes/list.jsx:42-49` (`MoveMenu`): the menu items are `<li role="menuitem" onClick=…>`. They cannot receive focus and do not respond to Enter or Space, so a keyboard user can open the menu but cannot choose a folder.

```jsx
<li role="menuitem" className="option option-clear" onClick={() => pick(null)}>Без папки</li>
```

The `Select` in `client/src/ui.jsx` is not affected: there the combobox button holds focus and handles the keys (`onKeyDown={onKey}`).

## Target

Each item is focusable and activates on Enter or Space; the first item takes focus when the menu opens.

## Steps

1. Above `MoveMenu`, add:
   ```jsx
   const menuKey = (fn) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };
   ```
2. On each of the three `<li role="menuitem">`, add `tabIndex={0}` and `onKeyDown={menuKey(<same function as onClick>)}`.
3. On the `<ul role="menu">`, add `ref={(el) => el?.querySelector('[role=menuitem]')?.focus()}`.
4. Check that `.option:focus-visible` has a visible outline in `client/src/styles.css`. If not, add `.option:focus-visible { outline: 2px solid var(--red); outline-offset: -2px; }`.

## Scope bounds

Only `MoveMenu`. Do not refactor `Popover`.

## Verification

In the cabinet's quiz list, press Tab to reach the folder button, Enter to open it, Tab to reach a folder, Enter to move the quiz. The quiz moves, and Escape still closes the menu.
