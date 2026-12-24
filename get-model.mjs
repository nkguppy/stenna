// Fetches the speech model (Moonshine Base, 8-bit, MIT licence) into ext/models. Needed once, before building.
import {mkdir, writeFile} from 'fs/promises';
const base = 'https://huggingface.co/onnx-community/moonshine-base-ONNX/resolve/main/', dir = 'ext/models/moonshine-base/';
await mkdir(dir + 'onnx', {recursive: true});
await Promise.all(['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'].map(async f => {
  const r = await fetch(base + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); await writeFile(dir + f, Buffer.from(await r.arrayBuffer())); console.log(f);
}));
