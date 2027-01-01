/* Copyright (c) 2021-2022 SnailDOS */

import { promises as fs } from 'fs';
import { resolve } from 'path';
import fetch from 'node-fetch';
import { ipcMain } from 'electron';

import { ElectronBlocker, Request } from '@ghostery/adblocker-electron';
import { getPath } from '~/utils';
import { Application } from '../application';

export let engine: ElectronBlocker;

const loadFilters = async () => {
  const path = resolve(getPath('adblock/cache.dat'));
  engine = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, {
    path: path,
    read: fs.readFile,
    write: fs.writeFile,
  });
};

const emitBlockedEvent = (request: Request) => {
  const win = Application.instance.windows.findByBrowserView(request.tabId);
  if (!win) return;
  win.viewManager.views.get(request.tabId).emitEvent('blocked-ad');
};

// Sessions are handled one by one: normal and incognito tabs each have one.
let loading: Promise<void>;

// The library registers these for each session it enables, but Electron allows
// one handler per channel. Any registration serves every session.
const removeLibraryHandlers = () => {
  ipcMain.removeHandler('@ghostery/adblocker/inject-cosmetic-filters');
  ipcMain.removeHandler('@ghostery/adblocker/is-mutation-observer-enabled');
};

export const runAdblockService = async (ses: Electron.Session) => {
  // Shared, so that a session arriving while the lists load waits for them.
  loading ??= loadFilters().then(() => {
    engine.on('request-blocked', emitBlockedEvent);
    engine.on('request-redirected', emitBlockedEvent);
  });
  await loading;

  if (engine.isBlockingEnabled(ses)) return;

  removeLibraryHandlers();
  engine.enableBlockingInSession(ses);
};

export const stopAdblockService = (ses: Electron.Session) => {
  if (engine?.isBlockingEnabled(ses)) engine.disableBlockingInSession(ses);
};
