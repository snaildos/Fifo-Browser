// Lets tests require the app's TypeScript directly: compiles it on the fly,
// resolves the '~/' alias, and swaps 'electron' for a stand-in.

const Module = require('module');
const { readFileSync } = require('fs');
const { join, resolve } = require('path');
const ts = require('typescript');

const ROOT = resolve(__dirname, '../..');
const SRC = join(ROOT, 'src');

const electronStub = {};

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  const path = request.startsWith('~/') ? join(SRC, request.slice(2)) : request;
  return originalResolve.call(this, path, ...args);
};

const originalLoad = Module._load;
Module._load = function (request, ...args) {
  if (request === 'electron') return electronStub;
  return originalLoad.call(this, request, ...args);
};

require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filename,
  });
  module._compile(outputText, filename);
};

module.exports = {
  ROOT,
  electronStub,
  load: (path) => require(join(SRC, path)),
};
