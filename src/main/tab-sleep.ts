/* Copyright (c) 2021-2022 SnailDOS */

// Frees the memory of tabs that have not been looked at for a while, by ending
// their renderer process. The tab and its history stay, and it reloads when it
// is selected again.

import { webContents } from 'electron';
import { Application } from './application';
import {
  HAS_UNSAVED_INPUT,
  mayTabSleep,
  SLEEP_DEFAULTS,
} from './tab-sleep-policy';
import type { View } from './view';

// The environment variables let the tests avoid waiting 15 minutes.
const setting = (name: string, fallback: number) =>
  Number(process.env[name] ?? fallback);

const hasUnsavedInput = async (view: View) => {
  const checks = view.webContents.mainFrame.framesInSubtree.map((frame) =>
    frame.executeJavaScript(HAS_UNSAVED_INPUT),
  );
  // A page too busy to answer is left alone.
  const timeout = new Promise<boolean[]>((resolve) =>
    setTimeout(() => resolve([true]), 2000),
  );

  try {
    return (await Promise.race([Promise.all(checks), timeout])).some(Boolean);
  } catch (e) {
    return true;
  }
};

const sleepInactiveTabs = async () => {
  if (!Application.instance.settings.object.sleepInactiveTabs) return;

  const afterMs = setting('FIFO_SLEEP_AFTER_MS', SLEEP_DEFAULTS.afterMs);
  const views = Application.instance.windows.list.flatMap((window) => [
    ...window.viewManager.views.values(),
  ]);

  if (views.length <= setting('FIFO_SLEEP_MIN_TABS', SLEEP_DEFAULTS.minTabs)) {
    return;
  }

  const mayEnd = (view: View) =>
    !view.webContents.isDestroyed() &&
    mayTabSleep(view.state, Date.now(), afterMs);

  // Tabs can share a process, which may only end if all of them can sleep.
  const processes = new Map<number, View[]>();
  for (const view of views.filter(mayEnd)) {
    const pid = view.webContents.getOSProcessId();
    processes.set(pid, [...(processes.get(pid) || []), view]);
  }

  for (const [pid, group] of processes) {
    const unsaved = await Promise.all(group.map(hasUnsavedInput));
    if (unsaved.some(Boolean)) continue;

    // Checked again, as a tab may have been selected while waiting.
    const users = webContents
      .getAllWebContents()
      .filter((x) => !x.isDestroyed() && x.getOSProcessId() === pid);
    if (!group.every(mayEnd) || users.length !== group.length) continue;

    for (const view of group) view.asleep = true;
    group[0].webContents.forcefullyCrashRenderer();
  }
};

export const runTabSleepService = () => {
  let running = false;

  setInterval(
    async () => {
      if (running) return;
      running = true;
      try {
        await sleepInactiveTabs();
      } catch (e) {
        console.error(e);
      } finally {
        running = false;
      }
    },
    setting('FIFO_SLEEP_CHECK_MS', SLEEP_DEFAULTS.checkEveryMs),
  );
};
