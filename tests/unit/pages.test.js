const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { electronStub, load } = require('../helpers/ts');

electronStub.app = { name: 'Fifo', getVersion: () => '1.0.0' };
process.versions.chrome ??= '156.0.1.2';

const { getErrorPageScript, isCertificateError } = load('main/error-page');
const { getUserAgentForURL } = load('main/user-agent');

const run = (script, protocol) => {
  const elements = {};
  const document = {
    documentElement: {},
    querySelector: (name) => (elements[name] ??= {}),
  };
  vm.runInNewContext(script, { document, location: { protocol } });
  return { document, elements };
};

test('the error page inserts the address as text, never as HTML', () => {
  const url = 'http://a.test/"\'</script><img src=x onerror=alert(1)>';
  const { document, elements } = run(
    getErrorPageScript(-105, 'ERR_NAME_NOT_RESOLVED', url),
    'chrome-error:',
  );

  assert.ok(!document.documentElement.innerHTML.includes('onerror'));
  assert.ok(elements.p.textContent.includes(url));
  assert.equal(elements.small.textContent, 'ERR_NAME_NOT_RESOLVED');
});

test('the error page never overwrites a real page', () => {
  const { document } = run(getErrorPageScript(-105, 'x', 'u'), 'https:');
  assert.equal(document.documentElement.innerHTML, undefined);
});

test('recognises certificate errors', () => {
  for (const code of [-200, -201, -202]) assert.ok(isCertificateError(code));
  for (const code of [-3, -105, -300]) assert.ok(!isCertificateError(code));
});

test('the user agent hides Electron, and Chrome on Google sign in', () => {
  const agent =
    'Mozilla/5.0 (X11) Chrome/156.0.1.2 Electron/45.0.0 Safari/537.36 Fifo/1.0.0';

  const normal = getUserAgentForURL(agent, 'https://example.com');
  assert.doesNotMatch(normal, /Electron|Fifo/);
  assert.match(normal, /Chrome\/\d+\.0\.0\.0/);

  assert.doesNotMatch(
    getUserAgentForURL(agent, 'https://accounts.google.com/'),
    /Chrome/,
  );
});
