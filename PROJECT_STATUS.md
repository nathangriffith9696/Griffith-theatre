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

## Phase 2 Game Day

- Follow Game defaults to the matchup stats on the left TV, Around the League on the right TV, and the football field or basketball court on the table. Custom Mode can assign a matchup and display view independently. The single-match scoreboard remains available as a view.
- NFL, NCAA Football, NBA, and NCAA Basketball have simulated fixtures. The presentation uses the selected display theme first, then a favorite in the matchup, then the home team. Home wins when both teams are favorites. Settings store favorites and independent display themes in SQLite.
- Football uses field-relative yard coordinates from its simulation, with separate NFL and college hash markings. Basketball uses NBA and NCAA court geometry, simulated shot locations and a shot clock. Around the League rotates between scoreboards that include scheduled, overtime, and final states.
- The simulated provider is separate from the renderers. Its play locations, scores, clock, and player statistics demonstrate the graphics. League and team coverage is limited to the included fixture catalog.
- Team artwork is stored locally for playback without a network connection. The sourced logos are available from the [ESPN team-logo CDN](https://a.espncdn.com/) and the marks belong to their respective owners.
- [Game Day screenshots](docs/game-day) show the Browns, Ohio State football, Cleveland Cavaliers, a matchup without a favorite, and a mixed-sport Custom setup.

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
- All 21 automated tests passed with zero skips. The suite covers the iPhone-sized Chromium remote, four target TV resolutions, Game Day branding and field positions, playback progress, reconnection, SQLite restart, and ranged media operations. A foreground 1080p Chromium court smoke check verified rendering responsiveness without measuring sustained performance on TV hardware.
- Additional Chromium smoke checks covered all eight mode transitions, display rotation, gallery management, a generated guest QR code, simulated timed lyrics, and the test countdown reaching zero.
