const test = require('node:test');
const assert = require('node:assert');
const { join } = require('path');
const { pathToFileURL } = require('url');
const { ROOT, electronStub, load } = require('../helpers/ts');

const listeners = {};
const handlers = {};
electronStub.app = { getAppPath: () => ROOT, getPath: () => ROOT };
electronStub.ipcMain = {
  on: (channel, fn) => (listeners[channel] = fn),
  handle: (channel, fn) => (handlers[channel] = fn),
  removeListener: (channel) => delete listeners[channel],
};

const { ipcMain, isTrustedSender, assertTrustedSender } = load('main/ipc');

const from = (url, id = 7) => ({ sender: { id }, senderFrame: { url } });
const appFile = pathToFileURL(join(ROOT, 'build', 'app.html')).href;

test.before(() => {
  console.warn = () => {};
});

test('trusts only Fifo pages', () => {
  assert.ok(isTrustedSender(from('fifo://settings/')));
  assert.ok(isTrustedSender(from(appFile)));

  for (const url of [
    'https://example.com/',
    'http://localhost:4444/app.html',
    pathToFileURL(join(ROOT, 'other.html')).href,
    pathToFileURL(join(ROOT, 'build-evil', 'app.html')).href,
    'data:text/html,hi',
    'chrome-error://chromewebdata/',
  ])
    assert.ok(!isTrustedSender(from(url)), url);

  assert.ok(!isTrustedSender({ sender: {}, senderFrame: null }));
  assert.throws(() => assertTrustedSender(from('https://example.com/')));
});

test('refuses protected channels from web pages', () => {
  let calls = 0;
  ipcMain.handle('storage-get', () => ++calls);
  assert.throws(() => handlers['storage-get'](from('https://evil.test/')));
  assert.equal(calls, 0);
  assert.equal(handlers['storage-get'](from('fifo://history/')), 1);
});

test('lets a web page only move through its own history', () => {
  ipcMain.handle('web-contents-call', () => 'ran');
  const call = (webContentsId, method) =>
    handlers['web-contents-call'](from('https://evil.test/'), {
      webContentsId,
      method,
    });

  assert.equal(call(7, 'goBack'), 'ran');
  assert.throws(() => call(8, 'goBack'));
  assert.throws(() => call(7, 'executeJavaScript'));
  assert.throws(() => call(7, 'loadURL'));
});

test('a blocked sendSync returns, and does not use up a once listener', () => {
  let calls = 0;
  ipcMain.once('reply', () => calls++);

  const event = from('https://evil.test/');
  listeners.reply(event);
  assert.equal(event.returnValue, null);
  assert.equal(calls, 0);

  listeners.reply(from('fifo://newtab/'));
  assert.equal(calls, 1);
});
