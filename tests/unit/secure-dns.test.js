const test = require('node:test');
const assert = require('node:assert');
const { load } = require('../helpers/ts');

const { getResolverOptions, isDohAddress, wasLookupEncrypted } =
  load('utils/secure-dns');

test('named providers never fall back to unencrypted lookups', () => {
  for (const mode of ['cloudflare', 'google', 'quad9']) {
    const options = getResolverOptions(mode, '');
    assert.equal(options.secureDnsMode, 'secure', mode);
    assert.ok(isDohAddress(options.secureDnsServers[0]), mode);
  }
  assert.equal(getResolverOptions('off', '').secureDnsMode, 'off');
  assert.equal(getResolverOptions('automatic', '').secureDnsMode, 'automatic');
});

test('only an https address is accepted as a custom server', () => {
  assert.ok(isDohAddress('https://dns.example/dns-query{?dns}'));

  for (const bad of ['', 'dns.example', 'http://dns.example', 'https://a b']) {
    assert.ok(!isDohAddress(bad), bad);
    assert.equal(getResolverOptions('custom', bad).secureDnsMode, 'automatic');
  }
});

test('reports encryption only if the lookup used nothing else', () => {
  const types = {
    HOST_RESOLVER_MANAGER_JOB: 1,
    HOST_RESOLVER_DNS_TASK: 2,
    HOST_RESOLVER_SYSTEM_TASK: 3,
  };
  const event = (type, id, params) => ({ type, source: { id }, params });
  const check = (...events) =>
    wasLookupEncrypted(
      {
        constants: { logEventTypes: types },
        events: [event(1, 5, { host: 'example.com:0' }), ...events],
      },
      'example.com',
    );

  const secure = event(2, 5, { secure: true });
  assert.equal(check(secure), true);
  assert.equal(check(event(3, 5)), false);
  assert.equal(check(secure, event(3, 5)), false);
  assert.equal(check(event(2, 5, { secure: false })), false);
  // Another site's lookup says nothing about this one.
  assert.equal(check(event(2, 9, { secure: true })), false);
});
