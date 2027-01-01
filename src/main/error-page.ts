/* Copyright (c) 2021-2022 SnailDOS */

// Drawn over Chromium's own error page, so the address bar keeps the address
// that failed.

const ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAABIAQMAAABvIyEEAAAABlBMVEUAAABTU1OoaSf/AAAAAXRSTlMAQObYZgAAAENJREFUeF7tzbEJACEQRNGBLeAasBCza2lLEGx0CxFGG9hBMDDxRy/72O9FMnIFapGylsu1fgoBdkXfUHLrQgdfrlJN1BdYBjQQm3UAAAAASUVORK5CYII=';

const TEMPLATE = `
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: rgb(165, 165, 165); background-color: #1a1e2c; }
    main { width: calc(100% - 32px); max-width: 512px; margin: 14vh auto 0; }
    img { width: 72px; height: 72px; margin-bottom: 40px; }
    h1 { font-size: 24px; font-weight: 500; margin: 0 0 16px; }
    p { line-height: 1.5rem; margin: 0 0 16px; overflow-wrap: anywhere; }
    small { font-size: 12px; }
  </style>
</head>
<body>
  <main>
    <img src="${ICON}" alt="" />
    <h1></h1>
    <p></p>
    <small></small>
  </main>
</body>`;

// Chromium's certificate errors occupy this range of net error codes.
export const isCertificateError = (errorCode: number) =>
  errorCode <= -200 && errorCode > -300;

const getMessage = (errorCode: number, url: string) => {
  if (isCertificateError(errorCode)) {
    return [
      'Your Connection Is Not Private',
      `Someone may be trying to steal information from ${url}. The site's security certificate is not valid, so Fifo blocked the connection.`,
    ];
  }

  switch (errorCode) {
    case -6:
      return [
        'Your File Was Not Found',
        `It may have been moved or deleted: ${url}`,
      ];
    case -105:
      return [
        'This Site Can’t Be Reached',
        `The server IP address of ${url} could not be found. Please ensure the name is valid.`,
      ];
    case -106:
      return [
        'No Internet',
        'Check your network cables, modem and router, or reconnect to Wi-Fi.',
      ];
    default:
      return [
        'This Site Can’t Be Reached',
        `The webpage at ${url} might be temporarily down or it may have moved permanently to a new web address.`,
      ];
  }
};

export const getErrorPageScript = (
  errorCode: number,
  errorDescription: string,
  url: string,
) => {
  const [title, description] = getMessage(errorCode, url);
  const data = {
    template: TEMPLATE,
    title,
    description,
    code: errorDescription || String(errorCode),
    tabTitle: url,
  };

  // The values are inserted as text, never as HTML, as the address comes from
  // outside. The protocol check stops a real page from being overwritten.
  return `((data) => {
    if (location.protocol !== 'chrome-error:') return;
    document.documentElement.innerHTML = data.template;
    document.title = data.tabTitle;
    document.querySelector('h1').textContent = data.title;
    document.querySelector('p').textContent = data.description;
    document.querySelector('small').textContent = data.code;
  })(${JSON.stringify(data)})`;
};
