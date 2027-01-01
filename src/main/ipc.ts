/* Copyright (c) 2021-2022 SnailDOS */

// Sender validation for IPC messages:
// https://www.electronjs.org/docs/latest/tutorial/security#17-validate-the-sender-of-all-ipc-messages
//
// Use this ipcMain instead of Electron's. Only Fifo's own pages may use a
// channel, unless it has a rule below saying what other pages may do.

import { app, ipcMain as electronIpcMain } from 'electron';
import { join, sep } from 'path';
import { fileURLToPath, URL } from 'url';
import { ERROR_PROTOCOL, WEBUI_PROTOCOL } from '~/constants/files';

type IpcEvent = Electron.IpcMainEvent | Electron.IpcMainInvokeEvent;

const DEV_SERVER_ORIGIN = 'http://localhost:4444';

const parseSenderURL = (e: IpcEvent): URL | null => {
  try {
    // senderFrame is null if the frame has since navigated or been destroyed.
    return e.senderFrame ? new URL(e.senderFrame.url) : null;
  } catch (err) {
    return null;
  }
};

const isBuildFile = (url: URL) => {
  const normalize = (path: string) =>
    process.platform === 'win32' ? path.toLowerCase() : path;

  try {
    return normalize(fileURLToPath(url.href)).startsWith(
      normalize(join(app.getAppPath(), 'build') + sep),
    );
  } catch (err) {
    return false;
  }
};

export const isTrustedSender = (e: IpcEvent): boolean => {
  const url = parseSenderURL(e);
  if (!url) return false;

  if (url.protocol === `${WEBUI_PROTOCOL}:`) return true;
  // Other local HTML files must not be trusted, only the app's own.
  if (url.protocol === 'file:') return isBuildFile(url);

  return (
    process.env.NODE_ENV === 'development' && url.origin === DEV_SERVER_ORIGIN
  );
};

export const assertTrustedSender = (e: IpcEvent) => {
  if (!isTrustedSender(e)) {
    throw new Error(`IPC from untrusted sender: ${e.senderFrame?.url}`);
  }
};

// The preload runs in every tab, so web pages need these few channels.
const isAllowedForAnySender = (
  channel: string,
  e: IpcEvent,
  args: any[],
): boolean => {
  if (
    channel === 'get-webcontents-id' ||
    channel === 'get-window-id' ||
    // Limited to harmless values for other senders, see models/settings.ts.
    channel === 'get-settings-sync'
  ) {
    return true;
  }

  // Mouse buttons and swipes: a tab may only move through its own history.
  if (channel === 'web-contents-call') {
    const { webContentsId, method } = args[0] || ({} as any);
    return (
      webContentsId === e.sender.id &&
      (method === 'goBack' || method === 'goForward')
    );
  }

  // The network error page asking which address failed.
  return (
    channel === `get-error-url-${e.sender.id}` &&
    parseSenderURL(e)?.protocol === `${ERROR_PROTOCOL}:`
  );
};

const isAllowed = (channel: string, e: IpcEvent, args: any[]) => {
  if (isTrustedSender(e) || isAllowedForAnySender(channel, e, args))
    return true;

  console.warn(`Blocked IPC "${channel}" from ${e.senderFrame?.url}`);
  return false;
};

type Listener = (e: Electron.IpcMainEvent, ...args: any[]) => any;
type Handler = (e: Electron.IpcMainInvokeEvent, ...args: any[]) => any;

const guard =
  (channel: string, listener: Listener): Listener =>
  (e, ...args) => {
    if (isAllowed(channel, e, args)) return listener(e, ...args);

    // Stops a blocked sendSync from hanging the renderer.
    e.returnValue = null;
  };

export const ipcMain = {
  on(channel: string, listener: Listener) {
    electronIpcMain.on(channel, guard(channel, listener));
  },

  once(channel: string, listener: Listener) {
    // A blocked message must not use up the listener.
    const wrapped = guard(channel, (e, ...args) => {
      electronIpcMain.removeListener(channel, wrapped);
      return listener(e, ...args);
    });
    electronIpcMain.on(channel, wrapped);
  },

  handle(channel: string, handler: Handler) {
    electronIpcMain.handle(channel, (e, ...args) => {
      if (!isAllowed(channel, e, args)) {
        throw new Error(`Blocked IPC "${channel}"`);
      }
      return handler(e, ...args);
    });
  },

  removeHandler(channel: string) {
    electronIpcMain.removeHandler(channel);
  },

  removeAllListeners(channel: string) {
    electronIpcMain.removeAllListeners(channel);
  },
};
