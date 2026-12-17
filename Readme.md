# Griffith Theatre

A local web app for three secondary TVs and an iPhone remote. The main 98-inch TV stays under manual control. Next.js renders the interface, Socket.IO distributes commands and state, and SQLite stores display settings and gallery metadata. The application runs without AI. Live Game Day uses an optional account for the free sports feed.

## Install on macOS

Install Node.js 24 LTS using your preferred version manager or the Node.js installer. Verify that `node -v` reports `v24`, then run:

```sh
git clone --branch development/theatre-mvp https://github.com/nathangriffith9696/Griffith-theatre.git
cd Griffith-theatre
npm ci
npm run build
npm start
```

Open <http://localhost:3000/preview> on the Mac to see the three displays. On the iPhone and TVs, use the Mac's LAN IP address in place of `localhost`. macOS lists it under **System Settings → Wi-Fi → Details → TCP/IP**. Connect all devices to the same network. Allow incoming Node connections if macOS prompts you. Keep the host awake during use. The same setup works on a Node.js 24 mini PC, using that machine's address.

| Device | Route |
| --- | --- |
| iPhone remote | `/remote` |
| Left portrait Fire TV (Silk) | `/left` |
| Right portrait Fire TV (Silk) | `/right` |
| Landscape coffee-table TV | `/table` |
| Desktop simulator | `/preview` |
| Rotation and presentation settings | `/settings` |
| Guest requests | `/party` |
| Future ceiling display | `/ceiling` |

If a TV browser does not offer fullscreen, use its own chrome controls where available. Check physical rotation in Settings. On iPhone, Safari's **Add to Home Screen** can make the remote easier to launch. Open the remote via the LAN hostname or IP so guest QR codes resolve on other devices. The prototype trusts clients on the local network. Keep the server on a trusted LAN and avoid port forwarding.

## How to use the prototype

- **Game Day** opens with a fresh selection. Pick a live NFL or NBA matchup, try the four simulated leagues, or step through Developer Replay. The left screen shows stats, the right shows scores around the league, and the table shows the field or court. In Custom, choose a matchup and view for each screen. Set favorite teams, per-display themes, and broadcast delay in Settings.
- **Cinema** rotates two different posters until a title is selected. Start the timer from the phone when the movie plays on the main TV, and use Pause, Resume, Adjust position, or End movie as needed.
- **Game Night** starts a local turn-based race. Add players and draw from the phone. The screens show the current player, standings, and the original game board.
- **Music** uses an example playback state and queue. Guests can submit requests through the QR page. The display fades after playback has been paused for 30 seconds. Guest requests are session data.
- **Ambient** plays local uploads up to 30 MB per file in the selected album on the two portrait screens and shows a clock on the table.
- **Special Events** uses Eastern time for the New Year countdown and supports a short test run.
- **News** uses simulated headlines, forecast, radar, and dashboard items for Norwalk, Ohio. Times and dates use Eastern time.
- **Off** blacks out the secondary displays.

Cinema has a labeled demo and optional real metadata. Music playback and lyrics and news feeds are simulated. The demo does not stream commercial movies or music. See [PROJECT_STATUS.md](PROJECT_STATUS.md) for the remaining provider and hardware work.

## Development and data

```sh
npm run dev
npm run typecheck
npm run build
npm test
```

Run the tests after building. For browser tests on macOS, install the browser with `npx playwright install chromium`. You can point `THEATRE_CHROMIUM_PATH` at a compatible Chromium executable.

Settings and media live in the local `data/` directory by default. You can set `DATA_DIR` to an absolute path outside the checkout, or set `PORT` and `HOST` for a different listener. `THEATRE_TIME_ZONE` configures the New Year target and defaults to `America/New_York`. To migrate to another computer, stop the server, copy the data directory, and configure the new host. The application starts in Off and keeps sports selections, playback, and board state in memory.

The custom Node server accepts commands, validates updates, and sends authoritative snapshots to all active clients. Clients estimate server time with a round-trip measurement. On reconnect they receive the current snapshot instead of replaying inputs. Mode renderers and provider interfaces allow later expansion without changing the display routes.

## Live Game Day setup

1. Create a free BALLDONTLIE account and copy its API key from the account dashboard. The NFL Games endpoint is available on the free plan. Do not activate a trial or paid tier for this setup.
2. Start the production server with `npm start`, then open `/settings` and enter the key under **Live sports → BALLDONTLIE API key**. Select **Save API key**. The key takes effect without a restart.
3. The key is stored on that theatre host in its local data directory. Settings only shows the key source. An existing `BALLDONTLIE_API_KEY` environment variable works as a fallback when there is no saved key.
4. Open `/remote` on the phone and choose **Game Day → Live**. Pick a game under **Matchup** in Follow Game. In Custom Mode, set **Main TV matchup** and assign each display independently.
5. Set **Broadcast delay** between 0 and 180 seconds using the same broadcast you watch on the main TV. Tap **Table is ahead · add 5s** or **Table is behind · subtract 5s** for an immediate adjustment. Adding delay holds the watched game at its current state until the longer delay catches up. Subtracting delay advances it to the newest eligible update. Other matchups update as soon as the server receives them. Polling cadence and upstream feed latency also affect the match with your TV.
6. Open `/preview` or the individual display routes. If the watched game shows **Syncing to broadcast**, wait for a sufficiently old observation. The delayed final remains available on the selected matchup after the game leaves the picker.

**Developer Replay** uses labeled local fixtures. Use play, pause, next play and the speed selector to exercise field position, shot charts, and delayed results without a key. Replay speed changes when observations arrive. Spoiler delay still uses real elapsed time from receipt.

**Sync to my TV** works with NBA and NFL in Live and Developer Replay. In Follow Game, pick the matchup. In Custom, choose your **Main TV matchup**. Tap **Score changed on my TV** as soon as you see the change and enter both scores from that moment. The server uses the tap time and its first receipt of that exact score, so entering the scores later won’t change the estimate. Apply the suggestion or adjust the manual 0–180 second delay. Up to three valid samples are combined for the same watched game and provider. If the feed is behind your TV, added delay can’t make the feed faster.

To try it in replay, select **Celtics at Cavaliers**, leave replay paused, and tap **Next play** once. Wait about 5 seconds, then tap **Score changed on my TV**, enter Boston **51** and Cleveland **52**, and tap **Check score**. The suggestion should be about 5 seconds even if you take longer to enter the scores. Before advancing again, apply it or take a new sample. Later replay frames include score corrections.

NBA discovery and scores come from the NBA.com live ScoreBoard documented by nba_api. It needs no BALLDONTLIE key. Choose a matchup in **Game Day → Live**. The server stores its exact NBA game ID, including leading zeros. Follow Game uses that selection on the left TV and coffee table. Custom Mode uses each display’s explicit assignment. The watched game's BoxScore uses the same ID. If the NBA CDN is unavailable, the app shows the feed status and retains the selected game and any previously received data for the current session.

When NBA.com fails, the free BALLDONTLIE NBA Games endpoint supplies scores if a BALLDONTLIE key is configured. A successful empty NBA.com slate stays empty. The remote shows the active score source, the NBA.com error when available, and the watched score’s update time. On recovery, the home team, away team, and exact scheduled tip-off must identify a unique matchup before NBA details attach to the watched game. The selection and its broadcast delay stay in the shared server session across display refreshes.

The PlayByPlay adapter uses the same ID when enabled. Enable `THEATRE_NBA_PLAY_BY_PLAY=1` on a host with permission for the intended play-by-play display. NBA Statistics Terms §9(vi) restricts live and archived play-by-play depictions. The NBA Stats contact is **NBASTATS@NBA.com**. A temporary shot-feed error keeps the last received markers while scores and available box stats continue. **Celtics at Cavaliers** in Developer Replay offers a local shot chart and box score. [nba_api live documentation](https://github.com/swar/nba_api/tree/master/docs/nba_api/live/endpoints) · [NBA terms](https://www.nba.com/termsofuse#nba-statistics) · [NBA Stats contact](https://www.nba.com/stats/help)

### NFLMeta field diagnostic

On the phone, open **Settings → Live sports → NFLMeta**, paste your active free API key, and tap **Save and test**. The server checks the key with NFLMeta's `GET /api/v1/live-scores?phase=in` endpoint. A successful empty response shows **Connected** and costs zero data rows. Rejected keys, activation requirements, rate limits, and provider outages show separate messages. A failed replacement preserves the saved key.

The key is stored on the Game Day host in its local data directory. To configure it through the host instead, set `NFLMETA_API_KEY` in the server process environment. A key saved in Settings takes precedence. Removing it restores the environment key if configured.

Choose an NFL matchup in **Game Day → Live** and set **Broadcast delay** to 45 seconds for the timing check. In Custom mode, choose it under **Main TV matchup**. The server looks for one NFLMeta live game with the same home and away teams and a scheduled kickoff within five minutes. The remote explains when the kickoff is missing, the game has no match, or multiple games match. BALLDONTLIE scores continue in those cases. Changing the watched game or leaving Game Day stops the previous NFLMeta lookup and polling. Live field timing remains unverified until checked against a broadcast.

The diagnostic reads one scoreboard row and up to 12 recent plays per poll. It waits at least 10 seconds between polls, respects a longer provider recommendation, and stops at the observed quota limit, on an entitlement or rate-limit error, after 1,000 polls, or when the game ends. Unwatching the game stops requests for it. Other games use the ordinary live scoreboard.

Read the server's `[NFLMeta diagnostic]` lines for first-seen, first-confirmed, and first-displayable times in Unix milliseconds. The report counts missing post-play spots, corrections, batches after initial catch-up, and possible gaps when the play window has no overlap. The post-play spot requires an exact play reference and a current scoreboard situation. Play rows describe the start of a play. The existing field renders only the validated position from the same scoreboard snapshot as the watched score. `readyBeforeNextSnap: null` means the available timestamps cannot settle the comparison. NFLMeta documents a game clock at the snap and does not expose a UTC snap timestamp in this response. An independently timed snap is needed to prove a positive result. [NFLMeta schema](https://nflmeta.org/openapi.yaml) · [Free limits](https://nflmeta.org/pricing)

## Professional team artwork

The BALLDONTLIE team catalogs identify all 30 current NBA and 32 NFL franchises by league and stable provider ID. The theatre uses existing bundled artwork where it is present and team abbreviations for remaining slots. It supports licensed local PNG overrides, with each file named by the theatre team ID, such as `nba-cle.png`, `nba-lal.png`, or `nfl-cle.png`. Keep those images in a private directory and set `THEATRE_TEAM_LOGO_DIR` to its absolute path before starting the host. Retain any attribution required by the asset license.

No new league logos are bundled. The league and ESPN terms do not establish permission to republish their team artwork in this public repository. Existing college branding, including Ohio State, is served from the same bundled paths. [NBA terms](https://www.nba.com/termsofuse) · [NFL terms](https://www.nfl.com/legal/terms/) · [Disney and ESPN terms](https://disneytermsofuse.com/english/)


## Cinema setup

- **Demo** works without credentials. Choose Cinema for the rotating lobby, or use the phone to search and select a demo title.
- **Real posters and metadata** use [TMDB](https://developer.themoviedb.org/docs/faq), whose developer API is free for noncommercial use with attribution. Request a developer API credential from the API section of your TMDB account, then copy the **API Read Access Token**.
- In **Settings → Cinema posters**, paste the **TMDB API Read Access Token** and select **Save TMDB token**. The catalog refreshes without a restart. Settings shows only whether a token is configured. A token saved on the Cloud preview stays on that host. The `TMDB_READ_ACCESS_TOKEN` environment variable remains available as a fallback for local installations.
- The server requests and caches catalog metadata. Browsers load poster images from TMDB's image CDN. The credential stays on the host. The Cinema credits include the approved TMDB logo and attribution. If the provider is unavailable, the lobby and remote still offer demo titles.
- Select a title before pressing **Start movie**. Pause and resume from the remote. Use **Adjust position** for elapsed time such as `37:20` and a runtime such as `2:04:00`. If TMDB supplies no runtime, set it before starting. **End movie** returns the room to the lobby. The main TV and Apple TV remain manually controlled.
