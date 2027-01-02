/* Copyright (c) 2021-2022 SnailDOS */

import { resolve } from 'path';
import fetch from 'node-fetch';
import { ipcMain } from 'electron';

import { ElectronBlocker, Request } from '@ghostery/adblocker-electron';
import { getPath } from '~/utils';
import { Application } from '../application';
import { loadLists, updateLists } from './adblock-lists';

export let engine: ElectronBlocker;

const listsPath = () => resolve(getPath('adblock/cache.dat'));

const emitBlockedEvent = (request: Request) => {
  const win = Application.instance.windows.findByBrowserView(request.tabId);
  if (!win) return;
  win.viewManager.views.get(request.tabId).emitEvent('blocked-ad');
};

// Sessions are handled one by one: normal and incognito tabs each have one.
let loading: Promise<void>;
const enabled = new Set<Electron.Session>();

// The library registers these for each session it enables, but Electron allows
// one handler per channel. Any registration serves every session.
const removeLibraryHandlers = () => {
  ipcMain.removeHandler('@ghostery/adblocker/inject-cosmetic-filters');
  ipcMain.removeHandler('@ghostery/adblocker/is-mutation-observer-enabled');
};

const enable = (ses: Electron.Session) => {
  removeLibraryHandlers();
  engine.enableBlockingInSession(ses);
  enabled.add(ses);
};

const disable = (ses: Electron.Session) => {
  engine.disableBlockingInSession(ses);
  enabled.delete(ses);
};

const use = (lists: ElectronBlocker) => {
  const sessions = [...enabled];
  sessions.forEach(disable);

  engine = lists;
  engine.on('request-blocked', emitBlockedEvent);
  engine.on('request-redirected', emitBlockedEvent);

  sessions.forEach(enable);
};

// Fetches newer lists once they are a day old. Offline, the old ones stay.
const keepUpToDate = () => {
  let running = false;

  const update = async () => {
    if (running) return;
    running = true;
    try {
      const lists = await updateLists(listsPath(), engine, fetch);
      if (lists) use(lists);
    } catch (e) {
      console.warn('Could not update the ad block lists:', e.message);
    } finally {
      running = false;
    }
  };

  // Soon after starting, then hourly for a browser that is never closed.
  setTimeout(update, 10 * 1000);
  setInterval(update, 60 * 60 * 1000);
};

export const runAdblockService = async (ses: Electron.Session) => {
  // Shared, so that a session arriving while the lists load waits for them.
  loading ??= loadLists(listsPath(), fetch).then(
    (lists) => {
      use(lists);
      keepUpToDate();
    },
    (e) => {
      // Such as a first run while offline. The next call tries again.
      loading = undefined;
      throw e;
    },
  );
  await loading;

  if (!engine.isBlockingEnabled(ses)) enable(ses);
};

export const stopAdblockService = (ses: Electron.Session) => {
  if (engine?.isBlockingEnabled(ses)) disable(ses);
};
