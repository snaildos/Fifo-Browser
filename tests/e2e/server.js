// Local stand-ins for the web, so the tests need no internet connection.

const http = require('http');
const https = require('https');
const { readFileSync } = require('fs');
const { join } = require('path');
const { buildCrx } = require('../helpers/crx');

const fixture = (name) => readFileSync(join(__dirname, '../fixtures', name));

const STORE_ID = 'a'.repeat(32);

const startServers = async () => {
  const extension = await buildCrx({
    'manifest.json': {
      manifest_version: 3,
      name: 'Fifo Test Extension',
      version: '1.0.0',
      action: { default_title: 'Test' },
      content_scripts: [
        { matches: ['https://secure.test/*'], js: ['content.js'] },
      ],
    },
    'content.js': "document.documentElement.dataset.fifoExtension = 'on';",
  });

  const handle = (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const host = (request.headers.host || '').split(':')[0];

    const isCrx =
      host === 'clients2.google.com' || pathname === '/extension.crx';
    if (isCrx) {
      response.writeHead(200, {
        'Content-Type': 'application/x-chrome-extension',
        'Content-Disposition': 'attachment; filename=extension.crx',
      });
      return response.end(extension.crx);
    }

    if (pathname === '/report.txt') {
      response.writeHead(200, {
        'Content-Type': 'text/plain',
        'Content-Disposition': 'attachment; filename=report.txt',
      });
      return response.end('report');
    }

    // A page that tries to install an extension with no click at all.
    const body =
      pathname === '/drive-by'
        ? '<script>location.href = "/extension.crx"</script>'
        : '';

    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(
      `<!DOCTYPE html><title>Page on ${host}</title><h1>${host}</h1>${body}`,
    );
  };

  const servers = [
    http.createServer(handle),
    https.createServer(
      { key: fixture('test-key.pem'), cert: fixture('test-cert.pem') },
      handle,
    ),
  ];
  await Promise.all(
    servers.map((x) => new Promise((done) => x.listen(0, '127.0.0.1', done))),
  );

  const [plain, tls] = servers.map((x) => x.address().port);
  const map = (host, port) => `MAP ${host} 127.0.0.1:${port}`;

  return {
    extension,
    storeId: STORE_ID,
    // Every other host name fails to resolve, keeping pages off the internet.
    resolverRules: [
      map('insecure.test', plain),
      map('secure.test', tls),
      map('bad.test', tls),
      map('chromewebstore.google.com', tls),
      map('clients2.google.com', tls),
      'MAP * ~NOTFOUND',
      'EXCLUDE 127.0.0.1',
    ].join(', '),
    close: () =>
      servers.forEach((x) => {
        x.closeAllConnections();
        x.close();
      }),
  };
};

module.exports = { startServers };
