# GripHandle

`src/components/GripHandle/` draws the controls a sortable row is moved by. A sortable row is one a person can reorder by dragging: a spell step, a help sub page or FAQ row, a guide in the Guides bar's Reorder Mode, or a chip in an ordered combobox. Every such row draws its controls through `GripHandle`, and nothing else draws them.

It draws two things:

1. **The grip**, a button named "Move" and the row's name ("Move Testwort Basics"). A mouse, pen, or finger drags the row by it; the keyboard picks the row up with Space, moves it with the arrows, and drops it with Space again (`src/lib/sortable`).
2. **The stepper**, a small box after the grip holding Move Up and then Move Down ("Move Up Testwort Basics"). These are single presses for a person who cannot drag. It is drawn only inside a sortable list, which provides `SortableMoveContext` (`src/lib/sortable/move`).

## Contracts

- **The Move buttons are always in the page and in the Tab order.** There is no toggle to show them. At rest the stepper is transparent (`opacity: 0`) and takes no pointer presses (`pointer-events: none`). It shows while the pointer is over its row or the focus is anywhere inside the row. It is never `display: none` or `visibility: hidden`, because either would take the buttons out of the Tab order, and a Tab to a hidden button must show it.
- **A row opts in with the `SORTABLE_ROW` class**, exported from `GripHandle`. The reveal rules are `.sortable-row:hover` and `.sortable-row:focus-within`, so the class goes on the element that is the whole row: the step's `StepRow`, the help table's `tr`, the guide's `li`, the chip's `li`.
- **The hover reveal only applies where the device can hover** (`@media (hover: hover)`). A touch screen keeps `:hover` on the last thing tapped, which would leave that row's buttons showing after the focus has left it.
- **A tap on the grip focuses the grip.** Safari does not focus a button it taps, and on a touch screen the focus inside the row is what shows its buttons.
- **The end buttons are `aria-disabled`, never `disabled`.** The first row's Move Up and the last row's Move Down stay focusable, draw at 40% opacity, and do nothing when pressed. A `disabled` button would drop the focus that a press at the end of the list had.
- **A press announces the move**: "Testwort Basics moved to position 2 of 4." A list whose save says the move itself passes `saysMove` to `SortableColumn`, and then the button stays quiet, so the move is announced once. The help tables and the Guides bar do this.
- **Every button's hit area is at least 24 by 24 CSS pixels**, from the `icon-button` mixin.
- **The buttons carry `data-reorder-move`**, which the Guides bar's toggle reads to keep the focus when it turns off (reorder-mode.md).

## Where the stepper sits

| Where                                             | Layout                                                                                                                                                                                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A row with a position number (steps, wide tables) | Move Up over Move Down, laid over the number. It is positioned 8px after the grip, because the grip's hit area reaches 8px past its drawing and the box must not cover it. It has a hairline border, the control radius, the card surface, and the floating shadow. |
| A help table's card at phone width                | Side by side, in the line after the grip (`grip-stepper-inline` in `src/scss/_mixins.scss`), under `container-to(data-table, $table-stack-width)`.                                                                                                                  |
| A combobox chip                                   | Side by side, floating just under the chip from its leading edge, drawn over the next line of chips. It is out of the flow (`position: absolute`), so showing it never widens the chip or wraps the line. The page order is still grip, Move Up, Move Down, ×.      |

## Guard

`tests/guards/sortable-wiring.test.ts` fails a handle that spreads dnd-kit's `listeners` anywhere but `GripHandle`, a `useSortable` item not handed to a `GripHandle`, and a Move Up or Move Down (or the `grip-handle__move` class) written outside `GripHandle/index.tsx`.
