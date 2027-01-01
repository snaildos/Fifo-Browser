/* Copyright (c) 2021-2022 SnailDOS */

// Loads the block lists from the saved copy, and replaces it once it is old.

import { promises as fs } from 'fs';
import { ElectronBlocker } from '@ghostery/adblocker-electron';

export const MAX_LIST_AGE_MS = 24 * 60 * 60 * 1000;

type Fetch = (url: string) => Promise<any>;

// The library does not check for errors, and would read an error page as a list.
const download = (fetch: Fetch) =>
  ElectronBlocker.fromPrebuiltAdsAndTracking(async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} from ${url}`);
    return response;
  });

// Written beside the old copy first, so a crash cannot leave half a file.
const save = async (path: string, data: Uint8Array) => {
  await fs.writeFile(`${path}.tmp`, data);
  await fs.rename(`${path}.tmp`, path);
};

// The saved copy however old it is, so that starting never waits.
export const loadLists = async (path: string, fetch: Fetch) => {
  try {
    return ElectronBlocker.deserialize(await fs.readFile(path));
  } catch (e) {
    const engine = await download(fetch);
    await save(path, engine.serialize());
    return engine;
  }
};

// Newer lists, or null if the current ones should be kept.
export const updateLists = async (
  path: string,
  current: ElectronBlocker,
  fetch: Fetch,
): Promise<ElectronBlocker | null> => {
  const saved = await fs.stat(path).catch((): null => null);
  if (saved && Date.now() - saved.mtimeMs < MAX_LIST_AGE_MS) return null;

  const engine = await download(fetch);
  const data = engine.serialize();

  // A sign-in page on public Wi-Fi arrives as a success, with no rules in it.
  if (data.length < current.serialize().length / 2) return null;

  await save(path, data);
  return engine;
};
