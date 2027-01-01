// Loaded into Fifo's main process by the tests, with `electron -r`. Nothing
// here is part of the app.

const { app, dialog, session } = require('electron');
const { X509Certificate } = require('crypto');
const fs = require('fs');
const { join } = require('path');

const { FIFO_TEST_DIR } = process.env;
const TRUSTED_HOSTS = [
  'secure.test',
  'chromewebstore.google.com',
  'clients2.google.com',
];

const fingerprint = new X509Certificate(
  fs.readFileSync(join(__dirname, '../fixtures/test-cert.pem')),
).fingerprint256;

// Native dialogs cannot be clicked, so record them and answer from a file.
dialog.showMessageBox = async (...args) => {
  const options = args[args.length - 1];
  fs.appendFileSync(
    join(FIFO_TEST_DIR, 'dialogs.log'),
    `${JSON.stringify(options)}\n`,
  );
  const answer = fs.readFileSync(join(FIFO_TEST_DIR, 'answer'), 'utf8');
  return { response: Number(answer) };
};

// Trust the test certificate on some test hosts only. Everything else, bad.test
// included, is left to Chromium (-3).
app.whenReady().then(() => {
  for (const partition of ['persist:view', 'view_incognito']) {
    session
      .fromPartition(partition)
      .setCertificateVerifyProc((request, callback) => {
        const ours =
          new X509Certificate(request.certificate.data).fingerprint256 ===
          fingerprint;
        callback(ours && TRUSTED_HOSTS.includes(request.hostname) ? 0 : -3);
      });
  }
});
