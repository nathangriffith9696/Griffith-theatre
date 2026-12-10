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

The preview was verified with fixtures. For an actual live game, save a free BALLDONTLIE key under **Settings → Live sports API key**, or configure `BALLDONTLIE_API_KEY` on the host. Live behavior is verified through deterministic fixtures and mocked provider responses. Production Chromium verified the Browns/Ravens replay with a full 45-second hold, a table refresh, reconnect, and a delayed final. Actual in-progress NBA scoreboard selection was verified in a phone-width browser. Physical phone-to-TV broadcast alignment still needs acceptance testing. Setup and the next-game checklist are in [Readme.md](Readme.md).

## NBA player stats and shot chart

- **Live NBA** keeps the existing free BALLDONTLIE Games poll and shows the score and period without the period clock on the three displays. The saved key returned HTTP 200 for Games. An in-progress provider check showed Spurs at Grizzlies (game `25175305`) in Q2 with scores and scoring splits. In a separate production browser check, the phone-width remote selected that game and the table showed Q2 and a 48–34 score with no clock or shot markers. Recent completed games also returned final scores and splits. The same key returned HTTP 401 for Stats, Box Scores, Plays and Shot Charts. The live court uses available scoring splits and a margin chart built from observed scores when shot coordinates are unavailable. [BALLDONTLIE NBA docs](https://nba.balldontlie.io/)
- **Developer Replay** exercises the team and player leaders, official-style stat corrections, shooter labels, made/missed markers and team/player filters with labeled fixtures. The server releases player totals and shots through the watched-game delay. Missing statistics are shown as dashes, and attempts without coordinates stay off the court. [Replay screenshots](docs/nba-replay)
- **NBA official feeds** were investigated through the public nba_api documentation and the underlying NBA terms. The NBA’s statistics terms restrict use with products displaying live, near-live or archived play-by-play. The workspace received HTTP 403 from the NBA scoreboard, box score and play-by-play CDN URLs. The nba_api notebooks for completed game `0022000196` (Knicks at Celtics, January 17, 2021) show game, team and player IDs; player names; points, rebounds, assists and field goals made/attempted; and play numbers, periods and descriptions from tipoff to final. The published schema lists event order, shot result and nullable coordinate fields. These examples do not establish the coordinate orientation, raw coordinate coverage or availability on a midgame join. Authorized live availability, full-history behavior and coordinate orientation still need independent verification. These feeds are excluded from production. [NBA terms](https://www.nba.com/termsofuse) · [nba_api live documentation](https://github.com/swar/nba_api/tree/master/docs/nba_api/live/endpoints)
- **Cost** remains $0. BALLDONTLIE documents in-progress player Stats (`/v1/stats`) at $9.99/month on ALL-STAR. Box Scores, Live Box Scores, Plays and Shot Charts are on GOAT at $39.99/month. No subscription or trial was started. A permitted supplemental feed with current player stats or coordinates is still needed for those features on Live. [BALLDONTLIE NBA docs](https://nba.balldontlie.io/)

## Provider and hardware work

- **Sports** supports free live NFL and NBA Games data when a BALLDONTLIE key is configured. See the Phase 3 coverage table for the limits of each feed.
- **Cinema** supports the original labeled demo and an optional TMDB catalog. The free noncommercial API provides popular posters, remake-aware search, and runtime when documented. See [Cinema setup](Readme.md#cinema-setup).
- **Music** uses simulated playback and queue data. Live integration needs Spotify authorization, server-side token refresh, and an authorized timed-lyrics provider with compatible reuse terms. Guest requests are stored in the theatre queue for the current session.
- **News** uses simulated headlines, weather, radar, finance, alerts, traffic and calendar items. Live sources and private calendar configuration remain future work.
- **Hardware** still needs on-device acceptance testing with the actual iPhone, Insignia Fire TV Silk browsers, and the coffee-table TV browser. Validate video formats, rotation and browser chrome on those devices.
- **Extensions** can register new mode renderers against the shared state contract. Ceiling projection, lighting, and camera hardware integrations remain future work.

## Local operation

Install and run as described in [Readme.md](Readme.md). Simulation and Developer Replay run without credentials. Live Game Day uses a free server-side BALLDONTLIE key. State and uploads are served to clients on the trusted local network.

## Verification

- `npm run typecheck` and `npm run build` passed with Node.js 24.
- All 37 automated tests passed with zero skips. The Cavs production replay confirmed the full 45-second hold, one named marker after release and after refresh, team/player filters, the corrected marker, the overturned basket and the unplotted missing-coordinate attempt. The suite covers the iPhone-sized Chromium remote, four target TV resolutions, Game Day branding and field positions, playback progress, reconnection, SQLite restart, and ranged media operations. A foreground 1080p Chromium court smoke check verified rendering responsiveness without measuring sustained performance on TV hardware.
- Additional Chromium smoke checks covered all eight mode transitions, display rotation, gallery management, a generated guest QR code, simulated timed lyrics, and the test countdown reaching zero.

## Live NBA coffee-table scoring

The hardwood shows the released period's scoring at each end. The near sideline shows overall score, period, quarter and overtime splits, and the lead trend where space permits. Missing splits are dashes, and future periods stay blank. The lead trend combines reported completed-quarter totals before the first observation with subsequently observed score margins. The score and every split use the same delayed observation. Replay and coordinate-enabled games retain the shot chart.

Production Chromium verified the Q3 Celtics–Cavaliers fixture at 1920 × 1080. Boston scored 20 to Cleveland's 14 that quarter, while Cleveland led the game 82–75. The review also rendered all 30 NBA and 32 NFL identity images. The existing repository supplies 12 authentic primary images per league, and 18 NBA and 20 NFL positions currently use labeled abbreviation fallbacks. No new authentic artwork was committed because the sources reviewed did not grant redistribution rights. The host can use separately licensed artwork via `THEATRE_TEAM_LOGO_DIR`.

## Cinema lobby and playback

Cinema opens with two different rotating portraits and a Griffith Theatre lobby graphic on the table. Selecting a title loads the same artwork on all displays at zero. The phone controls start, pause, resume, position, runtime and ending the movie. The server shares the playback anchor, and refreshed displays recover the position while Cinema is active.

Production Chromium exercised the phone and all three displays through selection, a real two-minute zero-progress hold, manual start, pause, adjustment to 37:20 with a runtime override, resume, table refresh and End movie. [Demo screenshots](docs/cinema)

No TMDB token was configured during testing. The server-side adapter was exercised with provider-shaped fixtures for remake years, runtime, poster URLs, shared requests and token isolation. Actual TMDB searches and posters need a token saved under **Settings → Cinema posters** or the environment fallback described in [Cinema setup](Readme.md#cinema-setup).
