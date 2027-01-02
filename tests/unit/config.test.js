const test = require('node:test');
const assert = require('node:assert');
const { electronStub, load, ROOT } = require('../helpers/ts');
const builder = require('../../electron-builder.json');

electronStub.app = { getPath: () => ROOT };

const { DEFAULT_SEARCH_ENGINES, DEFAULT_SETTINGS } = load('constants/settings');

test('packaged builds encrypt cookies', () => {
  assert.equal(builder.electronFuses.enableCookieEncryption, true, ROOT);
});

test('search engines have usable HTTPS search addresses', () => {
  for (const engine of DEFAULT_SEARCH_ENGINES) {
    assert.equal(new URL(engine.url).protocol, 'https:', engine.name);
    assert.ok(engine.url.includes('%s'), engine.name);
    // Suggestions are optional, but must be a real address if present.
    if (engine.keywordsUrl) new URL(engine.keywordsUrl);
  }
});

test('certificate errors are not ignored by default', () => {
  assert.equal(DEFAULT_SETTINGS.ignoreCertificate, false);
});
