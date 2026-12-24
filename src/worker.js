import {pipeline, env} from '@huggingface/transformers';
env.allowRemoteModels = false; env.allowLocalModels = true; env.useBrowserCache = false; env.useWasmCache = false;
env.localModelPath = new URL('models/', self.location.href).href;
env.backends.onnx.wasm.wasmPaths = new URL('vendor/', self.location.href).href;
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, navigator.hardwareConcurrency - 2)) : 1;
let asr, chain = Promise.resolve();
self.onmessage = ({data}) => { chain = chain.then(() => handle(data)); };
async function handle(d) {
  try {
    if (d.load) {
      asr = await pipeline('automatic-speech-recognition', d.load, {dtype: 'q8', device: 'wasm'});
      await asr(new Float32Array(16000));
      return postMessage({ready: true, threads: env.backends.onnx.wasm.numThreads});
    }
    const t = performance.now();
    const out = await asr(d.audio);
    postMessage({id: d.id, text: out.text, ms: performance.now() - t});
  } catch (e) { postMessage({id: d.id, error: String(e?.message || e)}); }
}
