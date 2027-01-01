const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { tmpdir } = require('os');
const { join } = require('path');
const { load } = require('../helpers/ts');

const { loadLists, updateLists, MAX_LIST_AGE_MS } = load(
  'main/services/adblock-lists',
);
const { ElectronBlocker } = require('@ghostery/adblocker-electron');

const NEW_RULES = Array.from({ length: 50 }, (_, i) => `||ad${i}.test^`);
const serve =
  (body, status = 200) =>
  async (url) => ({
    ok: status < 300,
    status,
    text: async () =>
      url.endsWith('.json') ? '{"scriptlets":[],"redirects":[]}' : body,
  });

// A saved copy with one rule, last written the given time ago.
const saved = (t, ageMs) => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'fifo-lists-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const path = join(dir, 'cache.dat');
  const current = ElectronBlocker.parse('||old.test^');
  fs.writeFileSync(path, current.serialize());
  const time = new Date(Date.now() - ageMs);
  fs.utimesSync(path, time, time);
  return { path, current, before: fs.readFileSync(path) };
};

const blocks = (engine, host) =>
  engine.getFilters().networkFilters.some((x) => x.toString().includes(host));

test('starts from the saved copy without using the network', async (t) => {
  const { path } = saved(t, 10 * MAX_LIST_AGE_MS);
  const engine = await loadLists(path, () => assert.fail('fetched'));
  assert.ok(engine.getFilters().networkFilters.length);
});

test('leaves recent lists alone', async (t) => {
  const { path, current } = saved(t, 0);
  const fail = () => assert.fail('fetched');
  assert.equal(await updateLists(path, current, fail), null);
});

test('replaces lists that are over a day old', async (t) => {
  const { path, current } = saved(t, MAX_LIST_AGE_MS + 1000);
  const engine = await updateLists(path, current, serve(NEW_RULES.join('\n')));

  assert.ok(blocks(engine, 'ad49'));
  const reloaded = ElectronBlocker.deserialize(fs.readFileSync(path));
  assert.ok(blocks(reloaded, 'ad49'));
});

test('keeps the old lists if the download is bad', async (t) => {
  const { path, current, before } = saved(t, MAX_LIST_AGE_MS + 1000);

  await assert.rejects(updateLists(path, current, serve('Not found', 404)));
  await assert.rejects(
    updateLists(path, current, async () => {
      throw new Error('offline');
    }),
  );
  assert.deepEqual(fs.readFileSync(path), before);
});
