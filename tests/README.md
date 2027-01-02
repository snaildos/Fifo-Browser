# Tests

```
yarn test        # unit tests, production build, then app tests
yarn test:unit   # a few seconds, no build needed
yarn test:e2e    # needs `yarn build` first
yarn test:bench  # needs `yarn build` first, and the internet
```

`yarn test` rebuilds `build/`, so stop `yarn dev` before running it.

- `unit/` tests the app's TypeScript directly, with a stand-in for Electron.
- `e2e/` starts Fifo with a temporary profile and drives it over the Chrome
  DevTools Protocol. Local servers stand in for websites and the Chrome Web
  Store, and native dialogs are answered by `e2e/hooks.js`. The tests share one
  browser and run in order, so one failure can cause later ones.
- `bench/` measures load time and memory with 1 and then 10 tabs of
  google.com. It is not part of `yarn test`, as it depends on the network and
  the machine. It only fails if the tabs do not load. Set `FIFO_BENCH_TABS` to
  change the number of tabs.
- Inactive tabs sleep after 15 minutes. `FIFO_SLEEP_MIN_TABS`,
  `FIFO_SLEEP_AFTER_MS` and `FIFO_SLEEP_CHECK_MS` shorten that for tests.
- `fixtures/` holds a self-signed certificate and its key, used only by these
  tests. Fifo never trusts it outside them.

Set `FIFO_KEEP_LOGS=1` to keep the temporary profile and logs.
