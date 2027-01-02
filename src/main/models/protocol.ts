/* Copyright (c) 2021-2022 SnailDOS */

import { net, protocol } from 'electron';
import { join } from 'path';
import { WEBUI_PROTOCOL } from '~/constants/files';
import { URL, pathToFileURL } from 'url';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'fifo',
    privileges: {
      bypassCSP: true,
      secure: true,
      standard: true,
      supportFetchAPI: true,
      allowServiceWorkers: true,
      corsEnabled: false,
    },
  },
]);

const serveFile = (path: string) => net.fetch(pathToFileURL(path).toString());

export const registerProtocol = (session: Electron.Session) => {
  if (process.env.NODE_ENV !== 'development') {
    session.protocol.handle(WEBUI_PROTOCOL, (request) => {
      const parsed = new URL(request.url);

      if (parsed.pathname === '/') {
        return serveFile(join(__dirname, `${parsed.hostname}.html`));
      }

      return serveFile(join(__dirname, parsed.pathname));
    });
  }
};
