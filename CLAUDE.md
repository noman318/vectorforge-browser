@AGENTS.md

# Notes for Claude Code

`AGENTS.md` (imported above) is the single source of truth for this project. Do not duplicate its rules here; update `AGENTS.md` when a decision changes.

## Working agreement

- This is a **browser-only** app: no backend, no API routes, no Server Actions, no database, no queue service (no BullMQ/Redis). If a task seems to need a server, stop and ask instead.
- Storage is browser-only: IndexedDB (records and blobs), localStorage (preferences via Zustand `persist`), sessionStorage (per-tab UI). Always go through `src/storage/`.
- Scope is intentionally small: convert, remove background, change colours, change text, download, recent conversions. Do not add features beyond `AGENTS.md` §4 without the project owner's approval.
- Use Zustand for shared state, with the required store comments (§9).
- Tailwind only for styling (§3).
- Stage changes but do not commit unless asked.
- Work phase by phase (§12); verify each phase's exit criteria before moving on.
