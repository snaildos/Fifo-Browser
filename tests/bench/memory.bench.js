// Load time and memory use with google.com in 1 tab, then in many.
// Needs `yarn build` and an internet connection.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { cpus, platform, release, tmpdir, totalmem } = require('os');
const { join } = require('path');
const { electronStub, load } = require('../helpers/ts');
const { launch, waitFor, sleep } = require('../e2e/driver');

electronStub.app = { getPath: () => tmpdir() };
const { DEFAULT_SETTINGS } = load('constants/settings');

const URL_TO_OPEN = 'https://www.google.com/';
const TABS = Number(process.env.FIFO_BENCH_TABS) || 10;
const BATCH = 10;

const isGoogle = (url) => /^https:\/\/([\w-]+\.)*google\.[a-z.]+\//.test(url);

const toMB = (kb) => Math.round(kb / 1024);
const sum = (items, key) => items.reduce((n, x) => n + (x[key] || 0), 0);

const table = (rows) => {
  const widths = rows[0].map((_, i) =>
    Math.max(...rows.map((row) => String(row[i]).length)),
  );
  const line = (row) =>
    row
      .map((cell, i) =>
        i ? String(cell).padStart(widths[i]) : String(cell).padEnd(widths[i]),
      )
      .join('  ');

  return [
    line(rows[0]),
    widths.map((x) => '-'.repeat(x)).join('  '),
    ...rows.slice(1).map(line),
  ].join('\n');
};

test(`memory with ${TABS} tabs of google.com`, async (t) => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'fifo-bench-'));
  fs.mkdirSync(join(dir, 'profile'));
  fs.writeFileSync(join(dir, 'answer'), '0');
  fs.writeFileSync(
    join(dir, 'profile/settings.json'),
    JSON.stringify({
      // Skip first-run setup, and never ask before closing many tabs.
      notnew: false,
      changelog: '1.3.3',
      warnOnQuit: false,
      newtab: { ...DEFAULT_SETTINGS.newtab, news: false, weather: false },
    }),
  );

  let fifo;
  t.after(async () => {
    await fifo?.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });

  process.env.FIFO_TEST_METRICS = '1';
  // Sleep tabs sooner than the usual 15 minutes, but not while still loading.
  const sleepAfterMs = 30000 + TABS * 1000;
  process.env.FIFO_SLEEP_AFTER_MS = `${sleepAfterMs}`;
  process.env.FIFO_SLEEP_CHECK_MS = '5000';
  fifo = await launch(dir);

  let peakKB = 0;
  const sample = () => {
    const data = JSON.parse(fs.readFileSync(join(dir, 'metrics.json'), 'utf8'));
    peakKB = Math.max(peakKB, sum(data.processes, 'workingSetKB'));
    return data;
  };
  const loaded = () =>
    sample().tabs.filter((x) => !x.loading && isGoogle(x.url)).length;

  // Memory keeps moving after a page loads, so wait before recording it.
  const measure = async (label) => {
    for (let i = 0; i < 10; i++) {
      await sleep(1000);
      sample();
    }
    const { processes } = sample();
    return {
      label,
      processes,
      workingKB: sum(processes, 'workingSetKB'),
      privateKB: sum(processes, 'privateKB'),
    };
  };

  const ui = await fifo.page('the window', (x) =>
    x.endsWith('/build/app.html'),
  );
  const tab = await fifo.page('a tab', (x) => x.startsWith('fifo://'));
  const idle = await measure('Idle (new tab page)');

  let start = Date.now();
  await tab.send('Page.navigate', { url: URL_TO_OPEN });
  await waitFor('google.com to load', () => loaded() === 1, 60000);
  const firstLoadMs = Date.now() - start;
  const timing = await tab.eval(
    `(() => {
      const x = performance.getEntriesByType('navigation')[0];
      return { response: Math.round(x.responseStart), dom: Math.round(x.domContentLoadedEventEnd) };
    })()`,
  );
  const one = await measure('1 tab');

  const windowId = await ui.eval(
    'require("@electron/remote").getCurrentWindow().id',
  );

  // The first tab is already open.
  start = Date.now();
  for (let opened = 1; opened < TABS;) {
    const count = Math.min(BATCH, TABS - opened);
    await ui.eval(`for (let i = 0; i < ${count}; i++) {
      require("electron").ipcRenderer.send('add-tab-${windowId}',
        { url: ${JSON.stringify(URL_TO_OPEN)}, active: false });
    }`);
    opened += count;

    // A slow or stuck tab should not stop the run.
    await waitFor('a batch of tabs', () => loaded() >= opened, 30000).catch(
      () => t.diagnostic(`Still loading after ${opened} tabs, continuing`),
    );
  }
  const allLoadMs = Date.now() - start;
  const many = await measure(`${TABS} tabs`);

  // Only happens above the minimum number of tabs (10).
  t.diagnostic('Waiting for inactive tabs to sleep');
  await sleep(sleepAfterMs);
  const asleep = await measure(`${TABS} tabs, after sleeping`);
  const sleeping = sample().tabs.filter((x) => x.asleep).length;

  const final = sample();
  const google = final.tabs.filter((x) => isGoogle(x.url));
  // Google shows a captcha if it takes the requests for a bot.
  const blocked = google.filter((x) => x.url.includes('/sorry/')).length;

  const types = [...new Set(many.processes.map((x) => x.type))];
  const ofType = (stage, type) =>
    stage.processes.filter((x) => x.type === type);
  const stages = [idle, one, many, asleep];

  const report = [
    '',
    `Fifo memory benchmark: ${URL_TO_OPEN}`,
    `${platform()} ${release()}, ${cpus().length} CPUs, ${Math.round(totalmem() / 1024 ** 3)} GB RAM`,
    '',
    table([
      ['Load time', 'Time'],
      ['First tab, until loaded', `${firstLoadMs} ms`],
      ['First tab, first response', `${timing.response} ms`],
      ['First tab, DOM ready', `${timing.dom} ms`],
      [`Opening ${TABS - 1} more tabs`, `${(allLoadMs / 1000).toFixed(1)} s`],
    ]),
    '',
    table([
      ['Memory', 'Processes', 'Working set', 'Private'],
      ...stages.map((x) => [
        x.label,
        x.processes.length,
        `${toMB(x.workingKB)} MB`,
        x.privateKB ? `${toMB(x.privateKB)} MB` : 'n/a',
      ]),
    ]),
    '',
    table([
      [`By process, ${TABS} tabs`, 'Processes', 'Working set'],
      ...types.map((type) => [
        type,
        ofType(many, type).length,
        `${toMB(sum(ofType(many, type), 'workingSetKB'))} MB`,
      ]),
    ]),
    '',
    `Tabs asleep: ${sleeping} of ${TABS}`,
    `Peak working set: ${toMB(peakKB)} MB`,
    `Added per extra tab: ${toMB((many.workingKB - one.workingKB) / Math.max(TABS - 1, 1))} MB`,
    `Tabs on Google: ${google.length} of ${TABS}` +
      (blocked ? ` (${blocked} showing a captcha, so memory reads low)` : ''),
    'Working set counts shared memory once per process, so totals read high.',
    '',
  ].join('\n');

  console.log(report);
  // CI shows this on the run's summary page.
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `\`\`\`\n${report}\n\`\`\`\n`,
    );
  }

  assert.equal(google.length, TABS, 'not every tab reached Google');
});
