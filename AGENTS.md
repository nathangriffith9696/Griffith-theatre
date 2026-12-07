# Griffith Theatre

- Develop on a branch based on `main`. Obtain owner approval before merging into `main`.
- Target Node.js 24 and run `npm run build` followed by `npm test` before handing off.
- Keep the application local-first and independent of AI, cloud accounts, and paid services.
- Follow the command and state contract in `lib/theatre.ts`. The Node server validates commands and owns shared state. Route components render server snapshots.
- Use server-relative time for synchronized animations and playback. Clear game selections when Game Day starts and never persist sports selections.
- Mark simulated content in the interface. Keep provider credentials server-side and keep local media, SQLite files, and environment files out of Git.
- Verify layouts on small touch screens, landscape displays, and portrait displays. Keep physical TV testing status in `PROJECT_STATUS.md`.
