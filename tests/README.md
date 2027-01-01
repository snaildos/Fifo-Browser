# Tests

```
yarn test        # unit tests, production build, then app tests
yarn test:unit   # a few seconds, no build needed
yarn test:e2e    # needs `yarn build` first
```

`yarn test` rebuilds `build/`, so stop `yarn dev` before running it.

- `unit/` tests the app's TypeScript directly, with a stand-in for Electron.
- `e2e/` starts Fifo with a temporary profile and drives it over the Chrome
  DevTools Protocol. Local servers stand in for websites and the Chrome Web
  Store, and native dialogs are answered by `e2e/hooks.js`. The tests share one
  browser and run in order, so one failure can cause later ones.
- `fixtures/` holds a self-signed certificate and its key, used only by these
  tests. Fifo never trusts it outside them.

Set `FIFO_KEEP_LOGS=1` to keep the temporary profile and logs.
