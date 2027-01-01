// Inactive tabs sleeping, with the times shortened from minutes to seconds.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { tmpdir } = require('os');
const { join } = require('path');
const { startServers } = require('./server');
const { launch, waitFor, sleep } = require('./driver');

const url = (name) => `https://secure.test/${name}`;

test('inactive tabs sleep and wake, but not ones in use', async (t) => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'fifo-sleep-'));
  fs.mkdirSync(join(dir, 'profile'));
  fs.writeFileSync(join(dir, 'answer'), '0');
  fs.writeFileSync(
    join(dir, 'profile/settings.json'),
    JSON.stringify({ notnew: false, changelog: '1.3.3', warnOnQuit: false }),
  );

  let fifo;
  const web = await startServers();
  t.after(async () => {
    await fifo?.close();
    web.close();
    if (process.env.FIFO_KEEP_LOGS) console.log(`Test files kept in ${dir}`);
    else fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });

  Object.assign(process.env, {
    FIFO_TEST_METRICS: '1',
    FIFO_SLEEP_MIN_TABS: '2',
    FIFO_SLEEP_AFTER_MS: '6000',
    FIFO_SLEEP_CHECK_MS: '1000',
  });
  fifo = await launch(dir, web.resolverRules);

  const ui = await fifo.page('the window', (x) =>
    x.endsWith('/build/app.html'),
  );
  await fifo.page('a tab', (x) => x.startsWith('fifo://'));
  const windowId = await ui.eval(
    'require("@electron/remote").getCurrentWindow().id',
  );

  const open = (name, extra = {}) =>
    ui.eval(`require("electron").ipcRenderer.send('add-tab-${windowId}',
      ${JSON.stringify({ url: url(name), active: false, ...extra })})`);

  const state = (name) => {
    const { tabs } = JSON.parse(
      fs.readFileSync(join(dir, 'metrics.json'), 'utf8'),
    );
    return tabs.find((x) => x.url === url(name));
  };
  const isAwake = (name) => state(name)?.asleep === false;

  await open('left-alone');
  await open('form');
  await open('pinned', { pinned: true });

  const form = await fifo.page('the form', (x) => x === url('form'));
  // Not the blank document a new tab starts with, which the page replaces.
  await waitFor('the form to load', () =>
    form.eval(`location.href === "${url('form')}"
      && document.readyState === "complete"`),
  );
  await form.eval(`(() => {
    const input = document.body.appendChild(document.createElement('input'));
    input.value = 'half-written';
  })()`);

  // Switching quickly once left Fifo and the extensions library selecting tabs
  // back and forth forever, which was slow and kept every tab looking in use.
  await waitFor(
    'the tabs to exist',
    () => state('left-alone') && state('form'),
  );
  const selections = await ui.eval(`(async () => {
    const { ipcRenderer } = require('electron');
    const select = (id) =>
      ipcRenderer.invoke('view-select-${windowId}', id, true);
    await Promise.all([${state('left-alone').id}, ${state('form').id}].map(select));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    let count = 0;
    const listener = () => count++;
    ipcRenderer.on('select-tab-id', listener);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    ipcRenderer.removeListener('select-tab-id', listener);
    return count;
  })()`);
  assert.equal(selections, 0, 'tabs kept being selected with nobody clicking');

  await waitFor('the inactive tab to sleep', () => state('left-alone')?.asleep);
  await sleep(2000);
  assert.ok(isAwake('form'), 'a tab with unsaved input slept');
  assert.ok(isAwake('pinned'), 'a pinned tab slept');

  await ui.eval(
    `require("electron").ipcRenderer.invoke('view-select-${windowId}',
      ${state('left-alone').id}, true)`,
  );
  await waitFor('the tab to reload', () => {
    const tab = state('left-alone');
    return tab && !tab.asleep && !tab.loading;
  });
});
