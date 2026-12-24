// Cuts a 16 kHz stream into spoken phrases. Pure logic, so it can be tested without audio hardware.
export const RATE = 16000, FRAME = 512;
export class Segmenter {
  constructor(emit, {silence = 0.5, max = 14, min = 0.3, preroll = 0.35, gate = 0.004} = {}) {
    Object.assign(this, {emit, silence, max, min, gate, floor: gate / 3, on: false, buf: [], quiet: 0, voiced: 0, clock: 0});
    this.pre = Math.ceil(preroll * RATE / FRAME);
  }
  push(frame) {
    let s = 0; for (const v of frame) s += v * v;
    const rms = Math.sqrt(s / frame.length), dt = FRAME / RATE;
    const loud = rms > Math.max(this.gate, this.floor * 3);
    if (!loud) this.floor = this.floor * 0.98 + rms * 0.02;
    else this.floor = Math.min(this.floor * 1.002, 0.02); // steady noise is slowly learned as background
    this.clock += dt;
    this.buf.push(frame);
    if (!this.on) {
      if (loud) { this.on = true; this.quiet = 0; this.voiced = dt; }
      else if (this.buf.length > this.pre) this.buf.shift();
      return rms;
    }
    if (loud) { this.quiet = 0; this.voiced += dt; } else this.quiet += dt;
    // The longer someone talks, the smaller the pause we accept, so cuts fall between words.
    const len = this.buf.length * dt, pause = len > 10 ? 0.16 : len > 6 ? 0.28 : this.silence;
    if (this.quiet >= pause || len >= this.max) this.flush();
    return rms;
  }
  flush() {
    if (this.on && this.voiced >= this.min) {
      const audio = new Float32Array(this.buf.length * FRAME);
      this.buf.forEach((f, i) => audio.set(f, i * FRAME));
      this.emit({audio, end: this.clock, start: Math.max(0, this.clock - audio.length / RATE)});
    }
    this.on = false; this.buf = []; this.quiet = 0; this.voiced = 0;
  }
}
