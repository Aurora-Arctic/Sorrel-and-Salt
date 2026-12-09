# ReorderMode

`src/components/ReorderMode/` holds the Reorder toggle of the Guides bar (help-outline.md, "The parts"). The Guides bar is the one list with a toggle, because it draws a different list while it is reordered: links at rest, sortable rows in the mode. Every other sortable list draws its grips and its Move Up and Move Down buttons all the time, with no toggle (grip-handle.md).

## Parts

| Export          | What it does                                                                                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ReorderMode`   | Passes the mode to the toggles inside it. It is controlled: the caller keeps the state and passes `on` and `onChange`. `name` is the list's name.                                                                 |
| `ReorderToggle` | The button. `aria-pressed` is the state, the icon is the up-down arrows, and the name is "Reorder" and the list's name ("Reorder Guides"). `onPress` runs before the state changes, with the state it changes to. |

## Contracts

- **Only the Guides bar holds a `ReorderMode`, and it renders its `ReorderToggle` in the same file** (`src/components/HelpOutline/guides-bar.tsx`). The `sortable-wiring` guard (`tests/guards/sortable-wiring.test.ts`) fails a `ReorderMode` anywhere else, and one with no toggle in its file.
- **The toggle keeps the focus as it turns off.** If the focus is on a Move button when the mode turns off, the focus moves to the toggle, because the button is about to go and a pointer press in Safari does not focus the toggle. The toggle finds a Move button by its `data-reorder-move` attribute, which `GripHandle` sets.
- **The pressed look** is the accent tint and an inset accent edge, as the pencil's hover look, in `index.scss`. In forced colours it takes the Highlight fill.
