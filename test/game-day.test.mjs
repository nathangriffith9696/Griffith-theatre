import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { io } from 'socket.io-client';
import { createDataDirectory, findChromium, startTheatre } from './harness.mjs';

const screens = ['left', 'right', 'table'];
const fixtureCases = [
  { id: 'cin-cle', theme: 'nfl-cle', title: 'Cleveland Browns football', file: '01-cleveland-browns-football.jpg' },
  { id: 'osu-mich', theme: 'ncaaf-osu', title: 'Ohio State football', file: '02-ohio-state-football.jpg' },
  { id: 'bos-cle', theme: 'nba-cle', title: 'Cleveland Cavaliers basketball', file: '03-cleveland-cavaliers-basketball.jpg' },
  { id: 'det-gb', theme: 'nfl-gb', title: 'Detroit at Green Bay', file: '04-matchup-without-a-favorite.jpg' },
];

function viewport(screen, large) {
  const short = large ? 1080 : 720;
  const long = large ? 1920 : 1280;
  return screen === 'table' ? { width: long, height: short } : { width: short, height: long };
}

async function requireLocator(locator) {
  await locator.waitFor({ state: 'visible', timeout: 8000 });
}

async function assertFullScreen(page, screen) {
  await page.evaluate(async () => { await document.fonts.ready; });
  const problems = await page.locator(`[data-screen="${screen}"]`).evaluate((surface) => {
    const failures = [];
    const viewport = { width: innerWidth, height: innerHeight };
    const documentSize = document.documentElement;
    const stage = surface.querySelector('[data-view]')?.getBoundingClientRect();
    const tolerance = 2;
    if (documentSize.scrollWidth > viewport.width + tolerance || documentSize.scrollHeight > viewport.height + tolerance) {
      failures.push(`Document scroll size ${documentSize.scrollWidth} × ${documentSize.scrollHeight} exceeds viewport`);
    }
    if (!stage || stage.width < viewport.width * .98 || stage.height < viewport.height * .98) failures.push('Sports view does not fill the display');

    const textBounds = [];
    const canvas = document.createElement('canvas').getContext('2d');
    const textNodes = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
    while (textNodes.nextNode()) {
      const node = textNodes.currentNode;
      const element = node.parentElement;
      const content = node.textContent.trim();
      if (!content || !element || element.closest('svg, script, style, [aria-hidden="true"], .sr-only')) continue;
      const style = getComputedStyle(element);
      if (style.visibility !== 'visible' || style.display === 'none') continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const bounds = range.getBoundingClientRect();
      if (!bounds.width || !bounds.height) continue;
      // Range boxes include font leading and can intersect even when tightly set glyphs do not.
      canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const rendered = style.textTransform === 'uppercase' ? content.toUpperCase() : content;
      const ink = canvas.measureText(rendered);
      for (const line of range.getClientRects()) {
        const fontHeight = ink.fontBoundingBoxAscent + ink.fontBoundingBoxDescent;
        const ratio = fontHeight ? line.height / fontHeight : 1;
        const baseline = line.top + ink.fontBoundingBoxAscent * ratio;
        const top = baseline - ink.actualBoundingBoxAscent * ratio;
        const bottom = baseline + ink.actualBoundingBoxDescent * ratio;
        const rect = { top, bottom, left: line.left, right: line.right, width: line.width, height: bottom - top };
        textBounds.push({ rect, content });
      }
      if (bounds.left < -tolerance || bounds.top < -tolerance || bounds.right > viewport.width + tolerance || bounds.bottom > viewport.height + tolerance) {
        failures.push(`Text outside the viewport: ${content.slice(0, 80)}`);
      }
    }
    for (let index = 0; index < textBounds.length; index++) {
      const { rect: first, content: a } = textBounds[index];
      for (const { rect: second, content: b } of textBounds.slice(index + 1)) {
        const width = Math.min(first.right, second.right) - Math.max(first.left, second.left);
        const height = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
        const area = Math.min(first.width * first.height, second.width * second.height);
        if (width > 4 && height > 4 && width * height > area * .2) failures.push(`Overlapping text: ${a} / ${b}`);
      }
    }
    return failures;
  });
  const { width, height } = page.viewportSize();
  assert.deepEqual(problems, [], `${screen} · ${width} × ${height}`);
}

async function checkStack(locator, description) {
  const rectangles = await locator.evaluateAll((elements) => elements.map((element) => {
    const rect = element.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom };
  }));
  assert.ok(rectangles.length > 0, `${description} displayed no items`);
  for (let index = 1; index < rectangles.length; index++) {
    assert.ok(rectangles[index].top >= rectangles[index - 1].bottom - 1, `${description} rows ${index} and ${index + 1} overlap`);
  }
}

async function captureScreens(browser, pages, folder, title, filename) {
  const images = await Promise.all(screens.map(async (screen) => ({
    screen,
    source: `data:image/png;base64,${(await pages[screen].screenshot({ animations: 'disabled' })).toString('base64')}`,
  })));
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 822 } });
  try {
    await sheet.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Griffith Theatre</title><style>
      *{box-sizing:border-box}body{margin:0;padding:24px;background:#101116;color:#f2f3f7;font:16px system-ui,sans-serif}
      header{margin-bottom:16px;display:flex;align-items:baseline;justify-content:space-between}h1{font-size:25px;margin:0}p{color:#a6a8b7;margin:0}
      main{display:grid;grid-template-columns:400px 400px 1fr;column-gap:18px;align-items:start}figure{margin:0}figcaption{margin-bottom:8px;color:#cdd0dd}
      img{display:block;width:100%;outline:1px solid #3c3d49;background:#050608}
      </style><header><h1></h1><p>Griffith Theatre · Game Day · Simulated data</p></header><main></main></html>`);
    await sheet.evaluate(({ title, images }) => {
      const labels = { left: 'Left portrait', right: 'Right portrait', table: 'Coffee table' };
      document.querySelector('h1').textContent = title;
      const group = document.querySelector('main');
      for (const { screen, source } of images) {
        const figure = document.createElement('figure');
        const caption = document.createElement('figcaption');
        caption.textContent = labels[screen];
        const image = document.createElement('img');
        image.alt = labels[screen];
        image.src = source;
        figure.append(caption, image);
        group.append(figure);
      }
    }, { title, images });
    await sheet.evaluate(() => Promise.all(Array.from(document.images, (image) => image.decode())));
    await sheet.screenshot({ path: join(folder, filename), type: 'jpeg', quality: 91, fullPage: true });
  } finally {
    await sheet.close();
  }
}

async function sampleFrames(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const frames = [];
    function frame(now) {
      frames.push(now);
      if (now - frames[0] < 800) requestAnimationFrame(frame);
      else resolve(frames.length);
    }
    requestAnimationFrame(frame);
  }));
}

test('Game Day renders complete, independently branded television feeds at TV resolutions', { timeout: 120_000 }, async (context) => {
  const executablePath = await findChromium();
  if (!executablePath) return context.skip('Install Chromium with npx playwright install chromium or set THEATRE_CHROMIUM_PATH.');
  const dataDirectory = await createDataDirectory(context);
  const theatre = await startTheatre(dataDirectory);
  context.after(theatre.stop);
  const socket = io(theatre.url);
  let snapshot;
  socket.on('state', ({ state }) => { snapshot = state; });
  context.after(() => socket.close());
  const browser = await chromium.launch({ executablePath });
  context.after(() => browser.close());
  const client = await browser.newContext({ reducedMotion: 'reduce' });
  const pages = {};
  const errors = [];
  await Promise.all(screens.map(async (screen) => {
    const page = await client.newPage();
    pages[screen] = page;
    page.on('pageerror', (error) => errors.push(`${screen}: ${error.message}`));
    await page.setViewportSize(viewport(screen, true));
    await page.goto(`${theatre.url}/${screen}`);
  }));
  const preview = await client.newPage();
  preview.on('pageerror', (error) => errors.push(`preview: ${error.message}`));
  await preview.goto(`${theatre.url}/preview`);
  const screenshotFolder = process.env.GRIFFITH_TEST_SCREENSHOTS;
  if (screenshotFolder) await mkdir(screenshotFolder, { recursive: true });
  async function send(command) {
    const ack = await socket.timeout(5000).emitWithAck('command', command);
    assert.equal(ack.ok, true, ack.error);
  }
  async function show(fixture) {
    await send({ type: 'sports', gameId: fixture.id });
    await Promise.all(screens.flatMap((screen) => [
      requireLocator(pages[screen].locator(`[data-game-id="${fixture.id}"][data-theme-team="${fixture.theme}"]`).first()),
      requireLocator(preview.locator(`[data-screen="${screen}"] [data-game-id="${fixture.id}"][data-theme-team="${fixture.theme}"]`).first()),
    ]));
  }
  async function jumpTo(page, elapsed) {
    const position = snapshot.sports.startedAt + elapsed;
    await page.evaluate((position) => {
      window.theatreTestRealDateNow ??= Date.now;
      const start = performance.now();
      Date.now = () => position + performance.now() - start;
    }, position);
  }
  async function restoreClock(page) {
    await page.evaluate(() => {
      Date.now = window.theatreTestRealDateNow;
      delete window.theatreTestRealDateNow;
    });
  }
  await send({ type: 'mode', mode: 'sports' });

  for (const fixture of fixtureCases) {
    await context.test(fixture.title, async () => {
      await show(fixture);
      for (const large of [true, false]) {
        await Promise.all(screens.map(async (screen) => {
          await pages[screen].setViewportSize(viewport(screen, large));
          await assertFullScreen(pages[screen], screen);
        }));
        const basketball = fixture.id === 'bos-cle';
        const stats = pages.left.locator('[data-stat]');
        await checkStack(stats, 'Statistics');
        await requireLocator(pages.left.locator(`[data-stat="${basketball ? 'field-goal-percentage' : 'total-yards'}"]`));
        const roster = pages.right.locator('[data-league-game]');
        assert.ok((await roster.count()) >= 5 && (await roster.count()) <= 7, 'League board shows five to seven games');
        await checkStack(roster, 'League');
        if (basketball) await requireLocator(pages.table.getByTestId('basketball-court'));
        if (large && screenshotFolder) await captureScreens(browser, pages, screenshotFolder, fixture.title, fixture.file);
      }
    });
  }

  await context.test('field coordinates handle both directions, the goal line, and changes of possession', async () => {
    await show(fixtureCases[0]);
    const table = pages.table;
    const marker = table.locator('[data-football-marker="ball"]');
    const scrimmage = table.locator('[data-football-line="scrimmage"]');
    const firstDown = table.locator('[data-football-line="first-down"]');
    const cssX = (locator) => locator.evaluate((element) => element.style.getPropertyValue('--field-x'));
    try {
      for (const [elapsed, yard, gain, direction] of [[110_000, 92, 100, 'right'], [147_000, 75, 65, 'left']]) {
        await jumpTo(table, elapsed);
        await table.locator(`[data-football-yard="${yard}"][data-first-down-yard="${gain}"][data-possession-direction="${direction}"]`).waitFor({ state: 'attached', timeout: 8000 });
        assert.equal(await cssX(marker), `${100 + yard * 10}px`);
        assert.equal(await cssX(scrimmage), `${100 + yard * 10}px`);
        assert.equal(await cssX(firstDown), `${100 + gain * 10}px`);
      }
      for (const [elapsed, event] of [[126_500, 'touchdown'], [288_500, 'field-goal'], [324_500, 'turnover']]) {
        await jumpTo(table, elapsed);
        await table.locator(`[data-football-event="${event}"]`).waitFor({ state: 'attached', timeout: 8000 });
      }
    } finally {
      await restoreClock(table);
    }
  });

  await context.test('league pagination exposes overtime, final, and upcoming fixtures', async () => {
    const right = pages.right;
    const roster = right.locator('[data-league-game]');
    const getIds = () => roster.evaluateAll((games) => games.map((game) => game.dataset.leagueGame));
    await right.locator('[aria-label="Scoreboard page 1 of 2"]').waitFor({ state: 'attached', timeout: 8000 });
    const firstPage = await getIds();
    await right.locator('[data-overtime="true"]').waitFor({ state: 'visible', timeout: 8000 });
    try {
      await jumpTo(right, 14_500);
      await right.locator('[aria-label="Scoreboard page 2 of 2"]').waitFor({ state: 'attached', timeout: 8000 });
      assert.notDeepEqual(await getIds(), firstPage);
      await requireLocator(right.locator('[data-game-status="upcoming"]').first());
      await requireLocator(right.locator('[data-game-status="final"]').first());
    } finally {
      await restoreClock(right);
    }
  });

  await context.test('favorite priority, custom theme, and independent game assignments', async () => {
    await show(fixtureCases[0]);
    const settings = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    settings.setDefaultTimeout(8000);
    try {
      await settings.goto(`${theatre.url}/settings`);
      await settings.locator('#favorites summary').filter({ hasText: /^NFL/ }).click();
      const bengals = settings.getByRole('checkbox', { name: 'Cincinnati Bengals' });
      const browns = settings.getByRole('checkbox', { name: 'Cleveland Browns' });
      await bengals.click();
      await bengals.and(settings.locator(':checked')).waitFor({ state: 'attached' });
      await browns.click();
      await requireLocator(pages.left.locator('[data-theme-team="nfl-cin"][data-theme-source="favorite"]').first());
      await browns.click();
      await requireLocator(pages.left.locator('[data-theme-team="nfl-cle"][data-theme-source="favorite"]').first());
      const leftTheme = settings.getByRole('combobox', { name: /^Left TV sports theme/ });
      await leftTheme.selectOption('nfl-gb');
      await requireLocator(pages.left.locator('[data-theme-team="nfl-gb"][data-theme-source="custom"]').first());
      await leftTheme.selectOption('auto');
      await requireLocator(pages.left.locator('[data-theme-team="nfl-cle"][data-theme-source="favorite"]').first());
      await bengals.click();
      await bengals.and(settings.locator(':not(:checked)')).waitFor({ state: 'attached' });
    } finally {
      await settings.close();
    }

    await send({ type: 'sports', follow: false, assignment: { screen: 'left', gameId: 'ncaam-osu-mich', view: 'stats' } });
    await send({ type: 'sports', assignment: { screen: 'right', gameId: 'cin-cle', view: 'league' } });
    await send({ type: 'sports', assignment: { screen: 'table', gameId: 'bos-cle', view: 'visual' } });
    await Promise.all(screens.map(async (screen, index) => {
      await pages[screen].setViewportSize(viewport(screen, true));
      const theme = ['ncaam-osu', 'nfl-cle', 'nba-cle'][index];
      await requireLocator(pages[screen].locator(`[data-theme-team="${theme}"]`).first());
    }));
    await requireLocator(pages.left.locator('[data-stat="field-goal-percentage"]'));
    await requireLocator(pages.right.locator('[data-sports-league="NFL"]'));
    await requireLocator(pages.table.getByTestId('basketball-court'));
    if (screenshotFolder) await captureScreens(browser, pages, screenshotFolder, 'Mixed-sport Custom Mode', '05-mixed-sport-custom-mode.jpg');
  });

  await context.test('presentation modes stay in sync and the court renders frames', async () => {
    for (const mode of ['subtle', 'focus', 'full']) {
      await send({ type: 'settings', presentation: mode });
      await Promise.all(screens.map((screen) => requireLocator(pages[screen].locator(`[data-screen="${screen}"][data-presentation="${mode}"]`))));
    }
    await pages.table.bringToFront();
    await pages.table.emulateMedia({ reducedMotion: 'no-preference' });
    const frames = await sampleFrames(pages.table);
    context.diagnostic(`Chromium rendered ${frames} requestAnimationFrame callbacks over 800 ms on the 1920 × 1080 court.`);
    assert.ok(frames >= 12, 'The 1080p court should keep rendering frames during playback');
    assert.deepEqual(errors, [], 'Display pages reported uncaught JavaScript errors');
  });
});
