/* eslint-disable */
const {
  getConfig,
  applyEntries,
  getBaseConfig,
  dev,
} = require('./webpack.config.base');
const { join } = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const ReactRefreshWebpackPlugin = require('@pmmmwh/react-refresh-webpack-plugin');
const NodePolyfillPlugin = require("node-polyfill-webpack-plugin");
/* eslint-enable */

const PORT = 4444;

const appConfig = getConfig(getBaseConfig('app'), {
  target: 'web',
  devServer: {
    static: {
      directory: join(__dirname, 'build'),
    },
    port: PORT,
    hot: true,
    allowedHosts: 'all',
  },

  plugins: dev
  ? [
      new NodePolyfillPlugin({excludeAliases: ['process']}),
      new ReactRefreshWebpackPlugin(),
    ]
  : [],
});

applyEntries(appConfig, [
  ...(process.env.ENABLE_AUTOFILL ? ['form-fill', 'credentials'] : []),
  'app',
  'permissions',
  'auth',
  'find',
  'menu',
  'search',
  'menuExtra',
  'incognitoMenu',
  'welcome',
  'changelog',
  'preview',
  'tabgroup',
  'downloads-dialog',
  'add-bookmark',
  'zoom',
  'settings',
  'history',
  'newtab',
  'bookmarks',
]);

// Part of the same compiler as the other pages: with more than one, the dev
// server's combined hash makes every page reload endlessly.
if (process.env.ENABLE_EXTENSIONS) {
  appConfig.entry['extension-popup'] = [
    `./src/renderer/views/extension-popup`,
  ];
  appConfig.plugins.push(
    new HtmlWebpackPlugin({
      title: 'Fifo',
      template: 'static/pages/extension-popup.html',
      filename: `extension-popup.html`,
      chunks: ['extension-popup'],
    }),
  );
}

module.exports = appConfig;
