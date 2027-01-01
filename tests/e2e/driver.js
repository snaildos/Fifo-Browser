// Starts Fifo and drives it over the Chrome DevTools Protocol.

const { spawn } = require('child_process');
const { createServer } = require('net');
const fs = require('fs');
const { join } = require('path');
const { ROOT } = require('../helpers/ts');

const APP_DIR = process.env.FIFO_APP_DIR || ROOT;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Polls until fn returns something truthy.
const waitFor = async (what, fn, timeout = 30000) => {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${what} (last: ${last})`);
};

const freePort = () =>
  new Promise((done) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

class Page {
  constructor(socket) {
    this.socket = socket;
    this.id = 0;
    this.pending = new Map();
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      this.pending.get(message.id)?.(message);
    };
  }

  send(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`${method} timed out`)),
        10000,
      );
      this.pending.set(id, ({ result, error }) => {
        clearTimeout(timer);
        this.pending.delete(id);
        if (error) reject(new Error(error.message));
        else resolve(result);
      });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description || 'eval failed');
    }
    return result.value;
  }

  // A real mouse click, so the page sees a trusted event.
  async click(selector) {
    const { x, y } = await waitFor(selector, () =>
      this.eval(`(() => {
        const r = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();
        return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`),
    );
    for (const type of ['mousePressed', 'mouseReleased']) {
      await this.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        clickCount: 1,
      });
    }
  }
}

const launch = async (dir, resolverRules) => {
  const port = await freePort();
  const log = fs.openSync(join(dir, 'fifo.log'), 'a');
  const args = [
    '-r',
    join(__dirname, 'hooks.js'),
    APP_DIR,
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${join(dir, 'profile')}`,
    // Left out by the benchmark, which uses the real internet.
    ...(resolverRules ? [`--host-resolver-rules=${resolverRules}`] : []),
    // A window covered by others counts as hidden, and then drops the clicks
    // the tests send to it.
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
  ];

  const child = spawn(require(join(ROOT, 'node_modules/electron')), args, {
    env: { ...process.env, FIFO_TEST_DIR: dir, ELECTRON_ENABLE_LOGGING: '1' },
    stdio: ['ignore', log, log],
  });
  const exited = new Promise((done) => child.on('exit', done));
  const sockets = [];

  const targets = async () => {
    const response = await fetch(`http://127.0.0.1:${port}/json/list`);
    return (await response.json()).filter((x) => x.type === 'page');
  };

  const page = async (what, match) => {
    const target = await waitFor(what, async () =>
      (await targets()).find((x) => match(x.url, x.id)),
    );
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, fail) => {
      socket.onopen = done;
      socket.onerror = fail;
    });
    sockets.push(socket);
    return new Page(socket);
  };

  const close = async () => {
    const version = await fetch(`http://127.0.0.1:${port}/json/version`)
      .then((x) => x.json())
      .catch(() => null);

    // Closing the browser lets Fifo write its data, unlike killing it.
    if (version) {
      const socket = new WebSocket(version.webSocketDebuggerUrl);
      socket.onopen = () =>
        socket.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
    }
    sockets.forEach((x) => x.close());

    const timer = setTimeout(() => child.kill('SIGKILL'), 10000);
    await exited;
    clearTimeout(timer);
    fs.closeSync(log);
  };

  return { page, targets, close };
};

module.exports = { launch, waitFor, sleep, APP_DIR };
