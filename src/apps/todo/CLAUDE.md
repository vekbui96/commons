# To do

A daily to-do list with left-overs and repeats at `#/apps/todo` (`?day=YYYY-MM-DD`; none = today). Internal, **private**, backend: `/api/apps/todo/` (contract `docs/api-contract.md`, "todo").

- `App.tsx`: the page. `Composer`, `Rows`, `Panels` (edit forms), `Repeating`, `Unsaved`, `Bar` (undo, failed changes). `todo.css`: layout only.
- `store.ts`: what the server sent plus the changes since, sent one at a time, refetched when all are saved. `model.ts`: `applyOp`, `groups`, wording (pure). `dates.ts`, `useToday.ts`: local days, midnight.

Rules:

- **Days are the device's local date**, never `toISOString()`. The server is told `today`; it never works it out.
- **Nothing fails silently, nothing typed is lost.** A failed change is taken back and offered again; new to-dos and the draft wait in localStorage (`commons-todo-unsaved`). Retries reuse the id; nothing is resent by itself.
- Nothing moves by itself: left-overs keep their day. No streaks, scores, priorities, tags or notifications.
- `fakeTodo.ts`: MADE-UP to-dos only (the repo is public). Never in public Commons (check-dist).

Test: `npm run check:app -- todo`. By hand: Storybook `Apps/To do`, 390 and 1440 @1.25, light/dark.
