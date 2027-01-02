/* Copyright (c) 2021-2022 SnailDOS */

export const CHROME_WEBSTORE_HOST = 'chromewebstore.google.com';

const BUTTON_ID = 'fifo-add-extension';

const getDownloadURL = (id: string) => {
  const version = navigator.userAgent.match(/Chrom(?:e|ium)\/(\d+\.\d+)/)[1];

  return `https://clients2.google.com/service/update2/crx?response=redirect&acceptformat=crx2,crx3&prodversion=${version}&x=id%3D${id}%26installsource%3Dondemand%26uc`;
};

// Extension pages are /detail/<name>/<id>, where the id is 32 letters a to p.
const getExtensionId = () =>
  window.location.pathname.match(/^\/detail\/(?:[^/]+\/)?([a-p]{32})\/?$/)?.[1];

// The store's markup changes often, so the button floats over the page rather
// than depending on it. It is built without innerHTML, which the store blocks.
const createButton = () => {
  const button = document.createElement('button');

  button.id = BUTTON_ID;
  button.type = 'button';
  button.textContent = 'Add to Fifo';
  button.style.cssText =
    'position:fixed;right:24px;bottom:24px;z-index:2147483647;padding:14px 28px;border:0;border-radius:24px;background:#1a73e8;color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.3)';

  button.addEventListener('click', (e) => {
    // Ignore clicks made by scripts, only the user may start an install.
    const id = getExtensionId();
    if (e.isTrusted && id) window.location.href = getDownloadURL(id);
  });

  return button;
};

export const injectChromeWebstoreInstallButton = () => {
  const update = () => {
    const button = document.getElementById(BUTTON_ID);

    if (!getExtensionId()) {
      button?.remove();
    } else if (!button) {
      document.body.appendChild(createButton());
    }
  };

  // The store changes pages without reloading, so keep checking the address.
  window.addEventListener('DOMContentLoaded', () => {
    update();
    setInterval(update, 500);
  });
};
