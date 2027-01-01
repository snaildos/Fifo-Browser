const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { load } = require('../helpers/ts');

const { mayTabSleep, HAS_UNSAVED_INPUT, SLEEP_DEFAULTS } = load(
  'main/tab-sleep-policy',
);

const idle = {
  url: 'https://example.com',
  selected: false,
  asleep: false,
  pinned: false,
  loading: false,
  playing: false,
  devTools: false,
  typed: false,
  lastActive: 0,
};
const may = (changes, now = 1000) =>
  mayTabSleep({ ...idle, ...changes }, now, 1000);

test('waits for many tabs and a long time by default', () => {
  assert.ok(SLEEP_DEFAULTS.minTabs >= 10);
  assert.ok(SLEEP_DEFAULTS.afterMs >= 10 * 60 * 1000);
});

test('sleeps only a web page left alone long enough', () => {
  assert.ok(may({}));
  assert.ok(!may({}, 999));
  assert.ok(!may({ url: 'fifo://settings' }));

  for (const busy of [
    'selected',
    'asleep',
    'pinned',
    'loading',
    'playing',
    'devTools',
    'typed',
  ])
    assert.ok(!may({ [busy]: true }), busy);
});

test('notices input that a reload would lose', () => {
  const check = (fields, extra = {}) =>
    vm.runInNewContext(HAS_UNSAVED_INPUT, {
      window: {},
      document: { querySelectorAll: () => fields },
      ...extra,
    });

  assert.equal(check([{ type: 'text', value: '', defaultValue: '' }]), false);
  assert.equal(check([{ type: 'text', value: 'a', defaultValue: '' }]), true);
  assert.equal(
    check([{ type: 'checkbox', checked: true, defaultChecked: false }]),
    true,
  );
  assert.equal(
    check([{ type: 'hidden', value: 'a', defaultValue: '' }]),
    false,
  );
  assert.equal(check([], { window: { onbeforeunload: () => 1 } }), true);
});
