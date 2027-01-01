// Runs against the production build: `yarn build` first, or use `yarn test`.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { tmpdir } = require('os');
const { join } = require('path');
const { ElectronBlocker } = require('@ghostery/adblocker-electron');
const { electronStub, load } = require('../helpers/ts');
const { startServers } = require('./server');
const { launch, waitFor, sleep, APP_DIR } = require('./driver');

electronStub.app = { getPath: () => tmpdir() };
const { DEFAULT_SEARCH_ENGINES } = load('constants/settings');

const IPC = 'require("electron").ipcRenderer';

let dir;
let web;
let fifo;
let ui; // The window's own page: toolbar and address bar.
let tab;

const read = (path) => JSON.parse(fs.readFileSync(join(dir, path), 'utf8'));
const answer = (button) => fs.writeFileSync(join(dir, 'answer'), `${button}`);

const dialogs = () => {
  try {
    return fs
      .readFileSync(join(dir, 'dialogs.log'), 'utf8')
      .trim()
      .split('\n')
      .map((x) => JSON.parse(x));
  } catch (e) {
    return [];
  }
};

const installed = () => {
  try {
    return fs.readdirSync(join(dir, 'profile/extensions'));
  } catch (e) {
    return [];
  }
};

const isTab = (url) => !/\/build\/|^about:|^devtools:/.test(url);

const start = async () => {
  fifo = await launch(dir, web.resolverRules);
  ui = await fifo.page('the window', (x) => x.endsWith('/build/app.html'));
  tab = await fifo.page('a tab', isTab);
};

// The toolbar's view of the page, once the tab has arrived at a URL.
// The indicator hides while the address bar has focus, as it may on a new tab.
const indicator = () =>
  ui.eval(`(() => {
    document.activeElement?.blur();
    const element = document.querySelector('[title^=Connection]');
    return element ? element.title.split('.')[0] : null;
  })()`);

const visit = async (url, title) => {
  await tab.send('Page.navigate', { url });
  await waitFor(`${url} to show`, () =>
    tab.eval(
      `location.href !== "about:blank" && document.title === ${JSON.stringify(title)}`,
    ),
  );
};

test.before(async () => {
  dir = fs.mkdtempSync(join(tmpdir(), 'fifo-test-'));
  fs.mkdirSync(join(dir, 'profile'));
  fs.mkdirSync(join(dir, 'downloads'));
  answer(0);

  const engines = structuredClone(DEFAULT_SEARCH_ENGINES);
  // What earlier versions saved: not a URL, so suggestions failed.
  engines[0].keywordsUrl = 'duckduckgo.com';
  fs.writeFileSync(
    join(dir, 'profile/settings.json'),
    JSON.stringify({
      downloadsPath: join(dir, 'downloads'),
      downloadsDialog: false,
      searchEngines: engines,
    }),
  );

  // The ad blocker loads this cached list in place of downloading the real one.
  const blocker = ElectronBlocker.parse('/blocked-ad.js');
  fs.mkdirSync(join(dir, 'profile/adblock'));
  fs.writeFileSync(join(dir, 'profile/adblock/cache.dat'), blocker.serialize());

  web = await startServers();
  await start();
});

test.after(async () => {
  await fifo?.close();
  web?.close();

  // CI uploads these when a test fails.
  const artifacts = process.env.FIFO_ARTIFACTS;
  if (artifacts) {
    fs.mkdirSync(artifacts, { recursive: true });
    for (const name of ['fifo.log', 'dialogs.log']) {
      if (fs.existsSync(join(dir, name))) {
        fs.copyFileSync(join(dir, name), join(artifacts, name));
      }
    }
  }

  if (process.env.FIFO_KEEP_LOGS) console.log(`Test files kept in ${dir}`);
  else fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

test('first run shows the setup page, and it can be completed', async () => {
  await waitFor('the setup page', () =>
    tab.eval('document.body.innerText.includes("Welcome to Fifo")'),
  );

  for (let step = 1; step <= 6; step++) {
    await waitFor(`setup step ${step}`, () =>
      tab.eval(`(() => {
        const section = document.querySelector('.banner${step}.active');
        const button = section && [...section.querySelectorAll('div')].find(
          (x) => /^(Start!|Skip!?|Next|Lets get started!)$/.test(x.innerText.trim())
            && getComputedStyle(x).cursor === 'pointer');
        button?.click();
        return !!button;
      })()`),
    );
  }

  await waitFor('the new tab page', () =>
    tab.eval('location.href.startsWith("fifo://newtab")'),
  );
});

test('repairs the old suggestions address in saved settings', async () => {
  await waitFor('settings to be saved', () =>
    read('profile/settings.json').searchEngines[0].keywordsUrl.startsWith(
      'https://',
    ),
  );
});

test('Fifo pages have the bridge to the app, web pages do not', async () => {
  assert.equal(await tab.eval('typeof window.require'), 'function');

  await visit('http://insecure.test/', 'Page on insecure.test');
  assert.deepEqual(
    await tab.eval(
      '[typeof window.require, typeof window.process, typeof window.module]',
    ),
    ['undefined', 'undefined', 'undefined'],
  );
});

test('warns on HTTP', async () => {
  await waitFor(
    'the warning',
    async () => (await indicator()) === 'Connection is not secure',
  );
});

test('shows a lock on HTTPS, and hides Electron from sites', async () => {
  await visit('https://secure.test/', 'Page on secure.test');
  await waitFor(
    'the lock',
    async () => (await indicator()) === 'Connection is secure',
  );
  assert.doesNotMatch(await tab.eval('navigator.userAgent'), /Electron|Fifo/);
  await tab.eval('document.cookie = "kept=yes; max-age=3600; secure"');
});

test('blocks a bad certificate, keeping the address', async () => {
  await visit('https://bad.test/', 'https://bad.test/');
  const text = await tab.eval('document.body.innerText');

  assert.match(text, /Your Connection Is Not Private/);
  assert.match(text, /ERR_CERT/);
  assert.equal(
    (await fifo.targets()).some((x) => x.url === 'https://bad.test/'),
    true,
  );
  await waitFor(
    'the warning',
    async () => (await indicator()) === 'Connection is not secure',
  );
});

test('goes back from an error page', async () => {
  await ui.eval(`(async () => {
    for (let id = 1; id < 30; id++) {
      const url = await ${IPC}.invoke('web-contents-call',
        { webContentsId: id, method: 'getURL' });
      if (url === 'https://bad.test/') {
        return ${IPC}.invoke('web-contents-call',
          { webContentsId: id, method: 'goBack' });
      }
    }
  })()`);
  await waitFor('the previous page', () =>
    tab.eval('location.href === "https://secure.test/"'),
  );
});

test('shows an error page for an unknown host', async () => {
  const url = 'http://nothing.invalid/page';
  await visit(url, url);
  assert.match(
    await tab.eval('document.body.innerText'),
    /ERR_NAME_NOT_RESOLVED/,
  );
  await waitFor('no indicator', async () => (await indicator()) === null);
});

test('records visits, but not failed ones', async () => {
  const urls = await ui.eval(
    `${IPC}.invoke('history-get').then((x) => x.map((y) => y.url))`,
  );
  assert.ok(urls.includes('https://secure.test/'), `${urls}`);
  assert.ok(!urls.some((x) => /bad\.test|nothing\.invalid/.test(x)), `${urls}`);
});

test('searches from the address bar without losing # or &', async () => {
  await ui.eval(`(() => {
    const input = document.querySelector('input[placeholder^="Search"]');
    input.focus();
    input.value = 'C# & C++';
    input.dispatchEvent(new KeyboardEvent('keydown',
      { key: 'Enter', bubbles: true }));
  })()`);

  await waitFor('the search', async () =>
    (await fifo.targets()).some(
      (x) => x.url === 'https://duckduckgo.com/?q=C%23%20%26%20C%2B%2B',
    ),
  );
});

test('a page cannot install an extension without permission', async () => {
  answer(0);
  await visit('https://secure.test/drive-by', 'Page on secure.test');

  const prompt = await waitFor('the prompt', () => dialogs()[0]);
  assert.match(prompt.message, /Fifo Test Extension/);
  assert.match(prompt.detail, /secure\.test/);
  assert.equal(prompt.defaultId, 0);

  await sleep(1500);
  assert.deepEqual(installed(), []);
});

test('installs from the Chrome Web Store once confirmed', async () => {
  const url = `https://chromewebstore.google.com/detail/test/${web.storeId}`;
  await visit(url, 'Page on chromewebstore.google.com');
  const seen = dialogs().length;

  answer(1);
  // Input sent just after a page loads can be dropped, so click until the
  // prompt appears.
  try {
    await waitFor('the prompt', async () => {
      if (dialogs().length > seen) return true;
      await tab.click('#fifo-add-extension');
      await sleep(2000);
      return dialogs().length > seen;
    });
  } catch (error) {
    // Say what was on the page if the click had no effect.
    const state = await tab.eval(`JSON.stringify({
      button: document.querySelector('#fifo-add-extension')?.getBoundingClientRect(),
      window: [innerWidth, innerHeight],
      visibility: document.visibilityState,
    })`);
    const downloads = fs.readdirSync(join(dir, 'downloads')).join();
    error.message += ` | page ${state} | downloads ${downloads}`;
    throw error;
  }
  await waitFor('the extension', async () => {
    const list = await ui.eval(`${IPC}.invoke('get-extensions')`);
    return list.some((x) => x.id === web.extension.id);
  });

  assert.deepEqual(installed(), [web.extension.id]);
  assert.equal(
    read(`profile/extensions/${web.extension.id}/manifest.json`).key,
    web.extension.publicKey.toString('base64'),
  );
});

test('runs the extension on pages', async () => {
  await visit('https://secure.test/', 'Page on secure.test');
  await waitFor('the content script', () =>
    tab.eval('document.documentElement.dataset.fifoExtension === "on"'),
  );
});

test('keeps bookmarks, cookies and extensions after a restart', async () => {
  await ui.eval(`(async () => {
    const folders = await ${IPC}.invoke('bookmarks-get-folders');
    await ${IPC}.invoke('bookmarks-add', {
      title: 'Kept',
      url: 'https://secure.test/',
      isFolder: false,
      parent: folders.find((x) => x.static === 'main')._id,
    });
  })()`);
  // Bookmarks and cookies are written to disk shortly after they change.
  await sleep(2000);

  await fifo.close();
  await start();

  const bookmarks = await ui.eval(`${IPC}.invoke('bookmarks-get')`);
  assert.ok(bookmarks.some((x) => x.title === 'Kept'));

  await waitFor('the extension', async () => {
    const list = await ui.eval(`${IPC}.invoke('get-extensions')`);
    return list.some((x) => x.id === web.extension.id);
  });

  await visit('https://secure.test/', 'Page on secure.test');
  assert.match(await tab.eval('document.cookie'), /kept=yes/);
});

const adIsBlocked = (page) =>
  page.eval('fetch("/blocked-ad.js").then(() => false, () => true)');

// Records what the window is told about downloads, then starts one.
const download = async (windowPage, page) => {
  await windowPage.eval(`(() => {
    window.downloadsSeen = [];
    ${IPC}.on('download-started', (e, item) => downloadsSeen.push(item.fileName));
  })()`);
  await page.eval('location.href = "/report.txt"');
  return waitFor('the window to hear of the download', () =>
    windowPage.eval('downloadsSeen[0]'),
  );
};

let incognitoUI;
let incognitoTab;

test('blocks ads', async () => {
  await visit('https://secure.test/', 'Page on secure.test');
  assert.equal(await adIsBlocked(tab), true);
});

test('blocks ads in incognito windows too', async () => {
  const known = new Set((await fifo.targets()).map((x) => x.id));
  await ui.eval(`${IPC}.send('create-window', true)`);
  incognitoUI = await fifo.page(
    'the incognito window',
    (url, id) => !known.has(id) && url.endsWith('/build/app.html'),
  );
  incognitoTab = await fifo.page(
    'an incognito tab',
    (url, id) => !known.has(id) && isTab(url),
  );

  await incognitoTab.send('Page.navigate', { url: 'https://secure.test/' });
  await waitFor('the page', () =>
    incognitoTab.eval('document.title === "Page on secure.test"'),
  );
  assert.equal(await adIsBlocked(incognitoTab), true);

  // The page can load while its tab is never shown in the window.
  await waitFor('the incognito tab to be on screen', () =>
    incognitoTab.eval('innerWidth > 0 && innerHeight > 0'),
  );
});

test('tells the window when a download starts', async () => {
  assert.match(await download(ui, tab), /^report/);
});

test('tells an incognito window about its downloads', async () => {
  assert.match(await download(incognitoUI, incognitoTab), /^report/);
});

// Issue #270. The limits are far above what is normal (under 100 ms a page and
// a few ms a file), so that slow CI machines pass but a real regression fails.
test('serves its own pages quickly', async () => {
  for (const name of ['settings', 'history', 'bookmarks', 'newtab']) {
    await tab.send('Page.navigate', { url: `fifo://${name}` });
    await waitFor(`${name} to render`, () =>
      tab.eval(`location.host === "${name}" && document.readyState === "complete"
        && document.getElementById("app")?.childElementCount > 0`),
    );
    const ready = await tab.eval(
      'performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd',
    );
    assert.ok(ready < 2000, `${name} took ${Math.round(ready)} ms`);
  }

  // The largest script a page can load.
  const build = join(APP_DIR, 'build');
  const [script] = fs
    .readdirSync(build)
    .filter((x) => x.endsWith('.bundle.js') && !/main|preload/.test(x))
    .sort(
      (a, b) =>
        fs.statSync(join(build, b)).size - fs.statSync(join(build, a)).size,
    );

  const { median, bytes } = await tab.eval(`(async () => {
    const times = [];
    let bytes = 0;
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      const response = await fetch('/${script}', { cache: 'no-store' });
      bytes = (await response.arrayBuffer()).byteLength;
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    return { median: times[10], bytes };
  })()`);

  assert.equal(bytes, fs.statSync(join(build, script)).size);
  assert.ok(median < 100, `${script} took ${median.toFixed(1)} ms to serve`);
});

test('has a Secure DNS page that reports a server it cannot use', async () => {
  await tab.send('Page.navigate', { url: 'fifo://settings' });
  await waitFor('the Secure DNS page', () =>
    tab.eval(`(() => {
      [...document.querySelectorAll('div')]
        .filter((x) => x.textContent === 'Secure DNS').pop()?.click();
      return !!document.getElementById('secure-dns-state');
    })()`),
  );

  const choose = (secureDnsMode, secureDnsCustomUrl = '') =>
    tab.eval(`window.postMessage({ type: 'save-settings', data: JSON.stringify(
      ${JSON.stringify({ secureDnsMode, secureDnsCustomUrl })}) }, '*')`);

  await choose('custom', 'https://doh.invalid/dns-query');
  await waitFor('the status', async () =>
    (await tab.eval(`document.body.innerText`)).includes('Not working'),
  );
  await choose('automatic');
});

test('no IPC from Fifo itself was refused', () => {
  assert.doesNotMatch(
    fs.readFileSync(join(dir, 'fifo.log'), 'utf8'),
    /Blocked IPC|untrusted sender/,
  );
});
