import {build} from 'esbuild'; import {cpSync, mkdirSync, writeFileSync} from 'fs';
mkdirSync('ext/vendor', {recursive: true}); mkdirSync('ext/fonts', {recursive: true}); mkdirSync('ext/icons', {recursive: true});
const ort = 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify';
for (const e of ['mjs', 'wasm']) cpSync(`${ort}.${e}`, `ext/vendor/ort-wasm-simd-threaded.asyncify.${e}`);
cpSync('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2', 'ext/fonts/manrope.woff2');
await build({entryPoints: ['app', 'worker', 'background', 'worklet'].map(n => `src/${n}.js`), outdir: 'ext', bundle: true, format: 'esm', target: 'chrome141', minify: false, logLevel: 'warning'});
