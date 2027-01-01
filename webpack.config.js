/* eslint-disable */
const { getConfig, dev } = require('./webpack.config.base');
const { spawn, execSync } = require('child_process');
const { BundleAnalyzerPlugin } = require('webpack-bundle-analyzer');
const ForkTsCheckerWebpackPlugin = require('fork-ts-checker-webpack-plugin');

/* eslint-enable */

let electronProcess;

const mainConfig = getConfig({
  target: 'electron-main',

  devtool: dev ? 'inline-source-map' : false,

  watch: dev,

  entry: {
    main: './src/main',
  },
});

const preloadConfig = getConfig({
  target: 'web',

  devtool: false,

  watch: dev,

  entry: {
    'view-preload': './src/preloads/view-preload',
  },

  plugins: [],
});

if (process.env.ENABLE_EXTENSIONS) {
  preloadConfig.entry['popup-preload'] = './src/preloads/popup-preload';
  preloadConfig.entry['extensions-preload'] =
    './src/preloads/extensions-preload';
}

// The main bundle compiles sooner than the dev server starts listening, and
// Electron shows a blank window if it loads a page before then.
const waitForDevServer = async () => {
  for (;;) {
    try {
      await fetch('http://localhost:4444/app.html');
      return;
    } catch (e) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
};

const restartElectron = () => {
  if (electronProcess) {
    try {
      if (process.platform === 'win32') {
        execSync(`taskkill /pid ${electronProcess.pid} /f /t`);
      } else {
        electronProcess.kill();
      }

      electronProcess = null;
    } catch (e) {}
  }

  electronProcess = spawn('npm', ['start'], {
    shell: true,
    env: process.env,
    stdio: 'inherit',
  });
};

if (process.env.START === '1') {
  let latestBuild = 0;

  mainConfig.plugins.push({
    apply: (compiler) => {
      compiler.hooks.afterEmit.tap('AfterEmitPlugin', async () => {
        const build = ++latestBuild;
        await waitForDevServer();

        // A newer build while waiting takes care of the launch.
        if (build === latestBuild) restartElectron();
      });
    },
  });
}

module.exports = [mainConfig, preloadConfig];
