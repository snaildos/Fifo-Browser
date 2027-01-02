/* Copyright (c) 2021-2022 SnailDOS */

// Applies the DNS-over-HTTPS setting, and checks whether lookups really are
// encrypted rather than repeating the setting back.

import { app, netLog, session } from 'electron';
import { promises } from 'fs';
import { join } from 'path';
import { ipcMain } from './ipc';
import {
  getResolverOptions,
  ISecureDnsStatus,
  SecureDnsState,
  wasLookupEncrypted,
} from '~/utils/secure-dns';
import type { ISettings } from '~/interfaces';

const PROBE_HOST = 'example.com';

let applied = '';
let settings: ISettings;

export const applySecureDns = (value: ISettings) => {
  settings = value;

  const options = getResolverOptions(
    value.secureDnsMode,
    value.secureDnsCustomUrl,
  );
  const key = JSON.stringify(options);
  if (key === applied) return;

  app.configureHostResolver(options);
  applied = key;
};

const probe = async (): Promise<SecureDnsState> => {
  // The log can hold addresses being visited, so it is deleted straight away.
  const file = join(app.getPath('userData'), 'dns-check.json');

  try {
    await netLog.startLogging(file);

    let resolved = true;
    try {
      await session.defaultSession.resolveHost(PROBE_HOST, {
        cacheUsage: 'disallowed',
      });
    } catch (e) {
      resolved = false;
    }

    await netLog.stopLogging();
    if (!resolved) return 'failed';

    const log = JSON.parse(await promises.readFile(file, 'utf8'));
    return wasLookupEncrypted(log, PROBE_HOST) ? 'active' : 'inactive';
  } catch (e) {
    console.error(e);
    return 'unknown';
  } finally {
    await promises.rm(file, { force: true });
  }
};

export const runSecureDnsService = () => {
  let running: Promise<SecureDnsState>;

  ipcMain.handle('secure-dns-status', async (): Promise<ISecureDnsStatus> => {
    // Only one network log can be recorded at a time.
    running = running || probe().finally(() => (running = undefined));
    return { state: await running, mode: settings.secureDnsMode };
  });
};
