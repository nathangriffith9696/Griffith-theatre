# Griffith Theatre project status

Development branch `development/theatre-mvp` started from `main` at `1161ad7`.

| Workstream | Prototype scope |
| --- | --- |
| Backend and architecture | Custom Next.js server, Socket.IO state and server clock, validated commands, SQLite settings and media metadata, ranged local media streaming |
| iPhone remote | Mode selection, Game Day per-screen controls, Cinema playback sync, board turns, music controls, album management, event countdown controls, display settings |
| Television displays | Three screen routes and desktop simulator, rotation, reconnection, Off blackout, Full/Subtle/Focus, reserved ceiling route |
| Sports and news | Grouped simulated football and basketball fixtures with animated graphics, delayed synchronized timing, and a simulated Norwalk weather and news dashboard |
| Entertainment | Original cinema poster artwork and board game, simulated music plus guest requests, photo/video galleries, and synchronized New Year animation |
| QA | Automated production-server and Chromium integration coverage, including phone, simulator and independent display routes |

## Provider and hardware work

- **Sports** uses simulated games and broadcast timing. A live scoreboard and play-by-play feed requires a provider with appropriate data rights.
- **Cinema** uses original sample artwork and manual sync controls. A licensed popular-movie catalog can supply real metadata and artwork.
- **Music** uses simulated playback and queue data. Live integration needs Spotify authorization, server-side token refresh, and an authorized timed-lyrics provider with compatible reuse terms. Guest requests are stored in the theatre queue for the current session.
- **News** uses simulated headlines, weather, radar, finance, alerts, traffic and calendar items. Live sources and private calendar configuration remain future work.
- **Hardware** still needs on-device acceptance testing with the actual iPhone, Insignia Fire TV Silk browsers, and the coffee-table TV browser. Validate video formats, rotation and browser chrome on those devices.
- **Extensions** can register new mode renderers against the shared state contract. Ceiling projection, lighting, and camera hardware integrations remain future work.

## Local operation

Install and run as described in [Readme.md](Readme.md). The prototype uses no AI, paid integrations, or credentials. State and uploads are served to clients on the trusted local network.

## Verification

- `npm run typecheck` and `npm run build` passed with Node.js 24.
- `npm test` passed all 10 tests with zero skips, including the iPhone-sized Chromium remote, three display routes, desktop simulator, playback progress, reconnection, SQLite restart, and ranged media operations.
- Additional Chromium smoke checks covered all eight mode transitions, display rotation, gallery management, a generated guest QR code, simulated timed lyrics, and the test countdown reaching zero.
