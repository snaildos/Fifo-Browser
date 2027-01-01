const test = require('node:test');
const assert = require('node:assert');
const { load } = require('../helpers/ts');

const { isURL, prefixHttp, getSearchUrl } = load('utils/url');
const { getSecurityState } = load('utils/security');

test('tells addresses apart from searches', () => {
  for (const url of [
    'example.com',
    'https://example.com/a#b',
    'localhost:3000',
  ])
    assert.ok(isURL(url), url);
  for (const text of ['hello world', 'what is a .', 'fifo'])
    assert.ok(!isURL(text), text);
});

test('adds http only when no scheme is given', () => {
  assert.equal(prefixHttp(' example.com '), 'http://example.com');
  assert.equal(prefixHttp('https://example.com'), 'https://example.com');
});

test('keeps #, & and + in searches', () => {
  const query = 'C# & C++ 100% #tag';
  const url = new URL(getSearchUrl('https://duckduckgo.com/?q=%s', query));
  assert.equal(url.searchParams.get('q'), query);
  assert.equal(url.hash, '');
});

test('reports the connection state of loaded pages', () => {
  assert.equal(getSecurityState('https://example.com'), 'secure');
  assert.equal(getSecurityState('http://example.com'), 'insecure');
  for (const url of [
    'http://localhost:3000',
    'http://127.0.0.1',
    'http://[::1]/',
    'fifo://settings',
    'file:///tmp/a.html',
    'not a url',
  ])
    assert.equal(getSecurityState(url), 'none', url);
});
