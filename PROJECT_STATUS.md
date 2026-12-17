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

The server polls BALLDONTLIE NFL Games and the NBA.com ScoreBoard centrally, shares the results across clients, and stops polling outside Live Game Day. BALLDONTLIE NFL requests are at least 31 seconds apart. The NBA scoreboard normally polls every 10 seconds and refreshes on watched selection. Provider backoff can extend the interval. Each league reports its own status. A successful empty lookup is distinct from an outage or an unconfigured key. During an outage the last confirmed values remain visible and are labeled stale.

The server timestamps confirmed observations on receipt and releases only eligible snapshots of the watched game to all displays, including Around the League. In-memory observations reset when the source or mode changes. The selected game remains available through its delayed final. The main TV remains under manual control.

| Coverage | Current capability |
| --- | --- |
| Browns football | Free NFL Games provides schedule, status and score. A clock appears when the feed reports one. The table shows “Waiting for field position” until it has a confirmed spot. The Games response has no structured down, distance, possession or yard line. NFL live field tracking is blocked for release. [NFL docs](https://nfl.balldontlie.io/) |
| Cavs basketball | The NBA.com ScoreBoard supplies exact game IDs and scores, and the watched game requests its BoxScore by that ID. PlayByPlay uses the same ID when enabled for permitted deployments. The NBA CDN returned HTTP 403 from the Cloud host. [nba_api live documentation](https://github.com/swar/nba_api/tree/master/docs/nba_api/live/endpoints) |
| Buckeyes football | BALLDONTLIE documents NCAA Football Games and Plays at $9.99/month on ALL-STAR, with best-effort game updates. The documented play payload has clock, scoring and text fields, with no structured field position or down and distance. Current-season availability and cadence for a Buckeyes game still need an authorized response. [NCAA football docs](https://ncaaf.balldontlie.io/) |
| Buckeyes basketball | NCAA Men's Basketball Games and Plays are listed separately at $9.99/month on ALL-STAR. The documented play payload has clock, scoring and text fields, with no shot coordinates. Current-season availability and cadence for a Buckeyes game still need an authorized response. [NCAA basketball docs](https://ncaab.balldontlie.io/) |

The two college offerings total $19.98/month. Neither was enabled. The provider terms describe personal use and storage of lawfully obtained data. The replay implementation currently uses local fixtures. [BALLDONTLIE terms](https://www.balldontlie.io/terms)

### NFL live field tracking

**Blocked — qualifying live feed required.**

- **NFLMeta saved sample.** The provider's public demo for game 22804 contained five historical play rows with start-of-play positions and no matching post-play scoreboard observations. The diagnostic reported five unconfirmed next spots and unknown next-snap readiness for all five. [NFLMeta saved demo](https://nflmeta.org/demo)
- **Diagnostic fixture.** A mocked NFLMeta poll verified that the watched score and confirmed field position release together at 45 seconds while another game's update is immediate. The existing Developer Replay continues to exercise the coffee-table lines independently.
- **NFLMeta live.** The free private diagnostic is opt-in for one watched game. Live verification awaits an authorized free key and in-progress Browns responses. No spend or trial was started. [NFLMeta terms](https://nflmeta.org/terms)
- **NFLMeta key settings.** The phone remote validates the key server-side before saving it. An empty successful live-score lookup counts as connected. The restart test uses a mocked provider to verify the diagnostic reads the saved key. [Setup](Readme.md#nflmeta-field-diagnostic)
- **Automatic NFLMeta matching.** Live game selection uses the home team, away team, and scheduled kickoff. The remote shows why matching is unavailable and keeps the usual scores. Switching games or leaving Game Day cancels the old lookup and polling. Verification uses provider fixtures and the three production display routes. Live field timing remains unverified against a broadcast.

The existing free key returned HTTP 200 from NFL Games and HTTP 401 from NFL Plays. The Games response includes score, game status and period splits. It lacks ordered play IDs and confirmed post-play possession, field spot, down and distance. The current Games poll runs at least 31 seconds apart, so a latest-position response alone could skip ordinary plays. During the December 10 UTC check, the provider returned recent finals and no in-progress NFL game. **Awaiting live verification.**

Tank01's $0 Basic tier advertises a live play-by-play option and caps access at 1,000 requests per month. Its public docs do not establish a structured post-play situation, per-play IDs, correction semantics, update cadence or private-LAN display rights. The lowest published price found with documented structured play fields is BALLDONTLIE NFL GOAT at $39.99/month and 600 requests per minute. Its Plays endpoint documents chronological events, IDs and start/end situations with pagination. Live freshness, post-play possession and direction, correction handling and completeness still need an authorized in-game test. [Tank01 pricing](https://rapidapi.com/tank01/api/tank01-nfl-live-in-game-real-time-statistics-nfl/pricing) · [NFL API docs](https://nfl.balldontlie.io/) · [BALLDONTLIE terms](https://www.balldontlie.io/terms)

**Replay verified.** The production coffee-table route painted blue/yellow at 24/34, 27/34 and 36/46 with unchanged scores, even though 27 and 36 arrived in a single reverse-ordered batch. Each state waited for the configured delay and had time to settle. Refresh restored the current spot without replaying earlier ones. Replay also covered a penalty correction, a possession change and goal-to-go. Live game delivery latency remains unverified. Total provider spend remains $0/month under the $10/month cap. Paid plans and trials require Nathan’s approval.

The preview was verified with fixtures. For an actual live game, save a free BALLDONTLIE key under **Settings → Live sports API key**, or configure `BALLDONTLIE_API_KEY` on the host. Live behavior is verified through deterministic fixtures and mocked provider responses. Production Chromium verified the Browns/Ravens replay with a full 45-second hold, a table refresh, reconnect, and a delayed final. Actual in-progress NBA scoreboard selection was verified in a phone-width browser. Physical phone-to-TV broadcast alignment still needs acceptance testing. Setup and the next-game checklist are in [Readme.md](Readme.md).

## NBA player stats and shot chart

- **Live NBA** follows the NBA.com ScoreBoard ID in shared state. BoxScore and enabled PlayByPlay requests use that exact ID. Follow Game uses it for the left TV and coffee table. Custom assignments remain independent. Mocked browser tests cover simultaneous starts, a PlayByPlay outage, TV refresh, and recovery.
- **NBA scoreboard fallback.** The preview host received HTTP 403 from the NBA.com ScoreBoard. Live mode uses BALLDONTLIE on a primary failure and treats a successful empty NBA.com slate as valid. Recovery keeps the watched display ID and requires one match by home team, away team, and scheduled tip-off before attaching NBA details. Source and score update time are shown, and the watched delay applies to recovered data.
- **Developer Replay** exercises the team and player leaders, official-style stat corrections, shooter labels, made/missed markers and team/player filters with labeled fixtures. The server releases player totals and shots through the watched-game delay. Missing statistics are shown as dashes, and attempts without coordinates stay off the court. [Replay screenshots](docs/nba-replay)
- **NBA official feeds** were investigated through the public nba_api documentation and the underlying NBA terms. The NBA’s statistics terms restrict use with products displaying live, near-live or archived play-by-play. The workspace received HTTP 403 from the NBA scoreboard, box score and play-by-play CDN URLs. The nba_api notebooks for completed game `0022000196` (Knicks at Celtics, January 17, 2021) show game, team and player IDs; player names; points, rebounds, assists and field goals made/attempted; and play numbers, periods and descriptions from tipoff to final. The published schema lists event order, shot result and nullable coordinate fields. These examples do not establish the coordinate orientation, raw coordinate coverage or availability on a midgame join. Authorized live availability, full-history behavior and coordinate orientation still need independent verification. PlayByPlay is opt-in for permitted display. The scoreboard and box score adapter require a reachable NBA CDN. [NBA terms](https://www.nba.com/termsofuse) · [nba_api live documentation](https://github.com/swar/nba_api/tree/master/docs/nba_api/live/endpoints)
- **Cost** remains $0. BALLDONTLIE documents in-progress player Stats (`/v1/stats`) at $9.99/month on ALL-STAR. Box Scores, Live Box Scores, Plays and Shot Charts are on GOAT at $39.99/month. No subscription or trial was started. A permitted supplemental feed with current player stats or coordinates is still needed for those features on Live. [BALLDONTLIE NBA docs](https://nba.balldontlie.io/)

## Provider and hardware work

- **Sports** uses NBA.com for NBA discovery and scores and the free BALLDONTLIE key for NFL Games. See the Phase 3 coverage table for the limits of each feed.
- **Cinema** supports the original labeled demo and an optional TMDB catalog. The free noncommercial API provides popular posters, remake-aware search, and runtime when documented. See [Cinema setup](Readme.md#cinema-setup).
- **Music** uses simulated playback and queue data. Live integration needs Spotify authorization, server-side token refresh, and an authorized timed-lyrics provider with compatible reuse terms. Guest requests are stored in the theatre queue for the current session.
- **News** uses simulated headlines, weather, radar, finance, alerts, traffic and calendar items. Live sources and private calendar configuration remain future work.
- **Hardware** still needs on-device acceptance testing with the actual iPhone, Insignia Fire TV Silk browsers, and the coffee-table TV browser. Validate video formats, rotation and browser chrome on those devices.
- **Extensions** can register new mode renderers against the shared state contract. Ceiling projection, lighting, and camera hardware integrations remain future work.

## Local operation

Install and run as described in [Readme.md](Readme.md). Simulation and Developer Replay run without credentials. Live NFL uses a free server-side BALLDONTLIE key. State and uploads are served to clients on the trusted local network.

## Verification

- **Quick broadcast delay** adds immediate five-second controls and a server-confirmed readout to Game Day. The server clamps relative adjustments to 0–180 seconds and applies each one to the current setting. Increasing delay preserves the displayed score, stats, shot or field position and its original release time until the new delay catches up. Decreasing delay advances to the latest eligible snapshot. The watched matchup uses the same snapshot on every display and in Around the League. The feature uses existing observations with no additional provider requests. Physical broadcast verification is pending.

- **Sync to my TV** is available for NBA and NFL in Live and Developer Replay, in Follow Game and Custom. It uses existing server-side score observations and the remote’s synchronized clock. The phone sends the entered score pair, then applies the median of up to three valid samples when requested. Pending taps and samples are scoped to the watched game and score feed. Automated checks cover a 32-second estimate with a 20-second existing setting, late and skipped scores, a correction, a provider change, and a replay matchup switch while pending. Physical broadcast calibration remains unverified.

- The production build, typecheck and all 48 automated tests passed with zero skips on Node.js 24. The suite verified synchronized 45-second NBA score and note release, late tune-in, correction withdrawal, and the existing shot-chart and football replay delays.
- The Cavs production replay confirmed the full 45-second hold, one named marker after release and after refresh, team/player filters, the corrected marker, the overturned basket and the unplotted missing-coordinate attempt. The suite covers the iPhone-sized Chromium remote, four target TV resolutions, Game Day branding and field positions, playback progress, reconnection, SQLite restart, and ranged media operations. A foreground 1080p Chromium court smoke check verified rendering responsiveness without measuring sustained performance on TV hardware.
- Additional Chromium smoke checks covered all eight mode transitions, display rotation, gallery management, a generated guest QR code, simulated timed lyrics, and the test countdown reaching zero.

## Live NBA coffee-table scoring

The hardwood shows the released period's scoring at each end. The near sideline shows overall score, period, quarter and overtime splits, and the lead trend where space permits. Missing splits are dashes, and future periods stay blank. The lead trend combines reported completed-quarter totals before the first observation with subsequently observed score margins. The score and every split use the same delayed observation. Replay and coordinate-enabled games retain the shot chart.

Production Chromium verified the Q3 Celtics–Cavaliers fixture at 1920 × 1080. Boston scored 20 to Cleveland's 14 that quarter, while Cleveland led the game 82–75. The review also rendered all 30 NBA and 32 NFL identity images. The existing repository supplies 12 authentic primary images per league, and 18 NBA and 20 NFL positions currently use labeled abbreviation fallbacks. No new authentic artwork was committed because the sources reviewed did not grant redistribution rights. The host can use separately licensed artwork via `THEATRE_TEAM_LOGO_DIR`.

The live NBA table now shows one sideline note based on the same released total and quarter splits as the scoreboard. It uses completed halftime splits for comparisons when available and starts observed comparisons at the table's tune-in point. The server recomputes the note as scores are released, including corrections, and reconnecting displays receive the same note. The feature uses no additional API calls. [1920 × 1080 Q3 review](docs/nba-game-notes/nba-coffee-table-q3.jpg)

## Cinema lobby and playback

Cinema opens with two different rotating portraits and a Griffith Theatre lobby graphic on the table. Selecting a title loads the same artwork on all displays at zero. The phone controls start, pause, resume, position, runtime and ending the movie. The server shares the playback anchor, and refreshed displays recover the position while Cinema is active.

Production Chromium exercised the phone and all three displays through selection, a real two-minute zero-progress hold, manual start, pause, adjustment to 37:20 with a runtime override, resume, table refresh and End movie. [Demo screenshots](docs/cinema)

No TMDB token was configured during testing. The server-side adapter was exercised with provider-shaped fixtures for remake years, runtime, poster URLs, shared requests and token isolation. Actual TMDB searches and posters need a token saved under **Settings → Cinema posters** or the environment fallback described in [Cinema setup](Readme.md#cinema-setup).
