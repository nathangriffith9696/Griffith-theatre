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

## Phase 3 Live Game Day

The server polls NFL/NBA Games centrally, shares the results across clients, and stops polling outside Live Game Day. Each league is queried no sooner than 31 seconds after its prior request, within the documented five requests per minute budget for a shared key. Provider backoff can extend the interval. Each league reports its own status. A successful empty lookup is distinct from an outage or an unconfigured key. During an outage the last confirmed values remain visible and are labeled stale.

The server timestamps confirmed observations on receipt and releases only eligible snapshots of the watched game to all displays, including Around the League. In-memory observations reset when the source or mode changes. The selected game remains available through its delayed final. The main TV remains under manual control.

| Coverage | Current capability |
| --- | --- |
| Browns football | Free NFL Games provides schedule, status and score. A clock appears when the feed reports one. No structured down, distance, possession or yard line is available. Live displays show “Field position unavailable.” NFL Plays is documented on GOAT at $39.99/month, above the $10 cap. [NFL docs](https://nfl.balldontlie.io/) |
| Cavs basketball | Free NBA Games provides score, period, clock and listed scoring splits. The margin chart starts on the first observed score. Shot coordinates are unavailable on the free Games endpoint. The NBA documentation lists Shot Charts (`GET /nba/v1/shot_charts`) and Plays (`GET /v1/plays`) on GOAT at $39.99/month. [NBA docs](https://nba.balldontlie.io/) |
| Buckeyes football | BALLDONTLIE documents NCAA Football Games and Plays at $9.99/month on ALL-STAR, with best-effort game updates. The documented play payload has clock, scoring and text fields, with no structured field position or down and distance. Current-season availability and cadence for a Buckeyes game still need an authorized response. [NCAA football docs](https://ncaaf.balldontlie.io/) |
| Buckeyes basketball | NCAA Men's Basketball Games and Plays are listed separately at $9.99/month on ALL-STAR. The documented play payload has clock, scoring and text fields, with no shot coordinates. Current-season availability and cadence for a Buckeyes game still need an authorized response. [NCAA basketball docs](https://ncaab.balldontlie.io/) |

The two college offerings total $19.98/month. Neither was enabled. The provider terms describe personal use and storage of lawfully obtained data. The replay implementation currently uses local fixtures. [BALLDONTLIE terms](https://www.balldontlie.io/terms)

The preview was verified with fixtures. For an actual live game, save a free BALLDONTLIE key under **Settings → Live sports API key**, or configure `BALLDONTLIE_API_KEY` on the host. Live behavior is verified through deterministic fixtures and mocked provider responses. Production Chromium verified the Browns/Ravens replay with a full 45-second hold, a table refresh, reconnect, and a delayed final. An actual in-progress game and physical phone-to-TV broadcast alignment still need acceptance testing. Setup and the next-game checklist are in [Readme.md](Readme.md).

## Provider and hardware work

- **Sports** supports free live NFL and NBA Games data when a BALLDONTLIE key is configured. See the Phase 3 coverage table for the limits of each feed.
- **Cinema** uses original sample artwork and manual sync controls. A licensed popular-movie catalog can supply real metadata and artwork.
- **Music** uses simulated playback and queue data. Live integration needs Spotify authorization, server-side token refresh, and an authorized timed-lyrics provider with compatible reuse terms. Guest requests are stored in the theatre queue for the current session.
- **News** uses simulated headlines, weather, radar, finance, alerts, traffic and calendar items. Live sources and private calendar configuration remain future work.
- **Hardware** still needs on-device acceptance testing with the actual iPhone, Insignia Fire TV Silk browsers, and the coffee-table TV browser. Validate video formats, rotation and browser chrome on those devices.
- **Extensions** can register new mode renderers against the shared state contract. Ceiling projection, lighting, and camera hardware integrations remain future work.

## Local operation

Install and run as described in [Readme.md](Readme.md). Simulation and Developer Replay run without credentials. Live Game Day uses a free server-side BALLDONTLIE key. State and uploads are served to clients on the trusted local network.

## Verification

- `npm run typecheck` and `npm run build` passed with Node.js 24.
- All 34 automated tests passed with zero skips. The suite covers the iPhone-sized Chromium remote, four target TV resolutions, Game Day branding and field positions, playback progress, reconnection, SQLite restart, and ranged media operations. A foreground 1080p Chromium court smoke check verified rendering responsiveness without measuring sustained performance on TV hardware.
- Additional Chromium smoke checks covered all eight mode transitions, display rotation, gallery management, a generated guest QR code, simulated timed lyrics, and the test countdown reaching zero.
