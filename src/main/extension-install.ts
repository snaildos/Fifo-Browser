/* Copyright (c) 2021-2022 SnailDOS */

import { BrowserWindow, dialog } from 'electron';
import { loadAsync } from 'jszip';
import { URL } from 'url';

const ALL_SITES = ['<all_urls>', '*://*/*', 'http://*/*', 'https://*/*'];
const MAX_LISTED = 12;

let promptOpen = false;

// The manifest comes from the downloaded file, so keep it from filling the
// dialog or faking extra lines in it.
const clean = (value: unknown) =>
  String(value).replace(/\s+/g, ' ').trim().slice(0, 80);

const list = (items: string[]) => {
  const lines = items.slice(0, MAX_LISTED).map((x) => `  • ${clean(x)}`);

  if (items.length > MAX_LISTED) {
    lines.push(`  • and ${items.length - MAX_LISTED} more`);
  }

  return lines.join('\n');
};

// Names are often placeholders such as __MSG_extName__.
const getName = async (zip: any, manifest: any) => {
  const key = String(manifest.name).match(/^__MSG_(.+)__$/)?.[1];
  if (!key) return clean(manifest.name);

  try {
    const messages = JSON.parse(
      await zip
        .file(`_locales/${manifest.default_locale}/messages.json`)
        .async('string'),
    );
    const match = Object.keys(messages).find(
      (x) => x.toLowerCase() === key.toLowerCase(),
    );
    return clean(messages[match].message);
  } catch (e) {
    return clean(manifest.name);
  }
};

const describeAccess = (manifest: any) => {
  const permissions: string[] = [
    ...(manifest.permissions || []),
    ...(manifest.host_permissions || []),
  ].filter((x) => typeof x === 'string');

  const isSite = (x: string) => x === '<all_urls>' || x.includes('://');

  // Content scripts reach sites without listing them as permissions.
  const sites = [
    ...new Set([
      ...permissions.filter(isSite),
      ...(manifest.content_scripts || []).flatMap((x: any) => x.matches || []),
    ]),
  ] as string[];
  const others = permissions.filter((x) => !isSite(x));

  const sections = [];

  if (sites.some((x) => ALL_SITES.includes(x))) {
    sections.push('It can read and change your data on ALL websites.');
  } else if (sites.length) {
    sections.push(`It can read and change your data on:\n${list(sites)}`);
  }

  if (others.length) {
    sections.push(`It asks for these permissions:\n${list(others)}`);
  }

  return sections.join('\n\n') || 'It asks for no special permissions.';
};

const getSource = (url: string) => {
  try {
    const { protocol, host } = new URL(url);
    return host || `a ${protocol.replace(':', '')} address`;
  } catch (e) {
    return 'an unknown address';
  }
};

// Resolves to true only if the user chooses to add the extension.
export const confirmExtensionInstall = async (
  window: BrowserWindow,
  zipBuffer: Buffer,
  downloadURL: string,
) => {
  // A page cannot stack up prompts by starting many downloads.
  if (promptOpen) return false;
  promptOpen = true;

  try {
    const zip = await loadAsync(zipBuffer);
    const manifest = JSON.parse(
      await zip.file('manifest.json').async('string'),
    );

    const { response } = await dialog.showMessageBox(window, {
      type: 'warning',
      title: 'Add extension',
      message: `Add "${await getName(zip, manifest)}" to Fifo?`,
      detail: `Downloaded from ${getSource(downloadURL)}\n\n${describeAccess(
        manifest,
      )}\n\nOnly add extensions that you trust and meant to install.`,
      buttons: ['Cancel', 'Add extension'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });

    return response === 1;
  } finally {
    promptOpen = false;
  }
};
