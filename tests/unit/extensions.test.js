const test = require('node:test');
const assert = require('node:assert');
const { mkdtemp, readFile, readdir, rm } = require('fs/promises');
const { tmpdir } = require('os');
const { join } = require('path');
const JSZip = require('jszip');
const { electronStub, load } = require('../helpers/ts');
const { buildCrx } = require('../helpers/crx');

let prompt;
let answer = 0;
electronStub.dialog = {
  showMessageBox: async (window, options) => {
    prompt = options;
    return { response: answer };
  },
};

const { parseCrx } = load('utils/crx');
const { extractZip } = load('utils/zip');
const { confirmExtensionInstall } = load('main/extension-install');

const zipOf = async (manifest, extra = {}) => {
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest));
  for (const [name, content] of Object.entries(extra)) zip.file(name, content);
  return zip.generateAsync({ type: 'nodebuffer' });
};

test('reads the id, key and archive from a CRX file', async () => {
  const built = await buildCrx({ 'manifest.json': { name: 'x' } });
  const parsed = parseCrx(built.crx);

  assert.equal(parsed.id, built.id);
  assert.deepEqual(parsed.publicKey, built.publicKey);
  assert.deepEqual(parsed.zip, built.zip);
});

test('rejects a file that is not a CRX', () => {
  assert.throws(() => parseCrx(Buffer.from('<html></html>')));
});

test('cannot unpack files outside the extension folder', async () => {
  const root = await mkdtemp(join(tmpdir(), 'fifo-zip-'));
  try {
    const zip = new JSZip();
    zip.file('../../escaped.txt', 'x');
    zip.file('ok.txt', 'ok');
    await extractZip(
      await zip.generateAsync({ type: 'nodebuffer' }),
      join(root, 'a', 'b'),
    );

    assert.deepEqual(await readdir(root), ['a']);
    assert.deepEqual(await readdir(join(root, 'a')), ['b']);
    assert.equal(await readFile(join(root, 'a', 'b', 'ok.txt'), 'utf8'), 'ok');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('installs only when the user chooses Add, with Cancel default', async () => {
  const zip = await zipOf({ name: 'Thing' });

  answer = 0;
  assert.equal(
    await confirmExtensionInstall({}, zip, 'https://a.test/x'),
    false,
  );
  assert.equal(prompt.defaultId, 0);
  assert.equal(prompt.cancelId, 0);

  answer = 1;
  assert.equal(
    await confirmExtensionInstall({}, zip, 'https://a.test/x'),
    true,
  );
});

test('shows the source and access, and cannot be spoofed by a name', async () => {
  const zip = await zipOf(
    {
      name: '__MSG_title__',
      default_locale: 'en',
      permissions: ['cookies'],
      content_scripts: [{ matches: ['<all_urls>'] }],
    },
    {
      '_locales/en/messages.json': JSON.stringify({
        title: { message: 'Nice\n\nDownloaded from google.com' },
      }),
    },
  );
  await confirmExtensionInstall({}, zip, 'https://evil.test/x.crx');

  assert.equal(
    prompt.message,
    'Add "Nice Downloaded from google.com" to Fifo?',
  );
  assert.match(prompt.detail, /^Downloaded from evil\.test\n/);
  assert.match(prompt.detail, /ALL websites/);
  assert.match(prompt.detail, /cookies/);
});

test('a second download cannot stack another prompt', async () => {
  const zip = await zipOf({ name: 'Thing' });
  answer = 1;
  const results = await Promise.all([
    confirmExtensionInstall({}, zip, 'https://a.test/'),
    confirmExtensionInstall({}, zip, 'https://a.test/'),
  ]);
  assert.deepEqual(results.sort(), [false, true]);
});
