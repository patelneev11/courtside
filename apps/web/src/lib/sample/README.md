# Sample data (frontend only)

Every screen that has no backend yet reads from a function in this folder.
Each function returns sample data in the exact shape the screen needs.

To wire up the backend, replace a function's body with a real query and keep its return type.
Screens that use sample data show a "Sample data" tag; remove `sample` from the
`<Panel>`/`<SampleTag>` once the data is real.

Buttons and forms on these screens call the server actions in
`src/app/(player)/todo-actions.ts`, which do nothing yet and say so.
The coach notification form calls `sendNotification` in `src/app/coach/actions.ts`, which does the same.
