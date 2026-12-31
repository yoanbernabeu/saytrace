// Microphone -> mono 16 kHz, sent straight to the worker in 40 ms packets.
// Served as is from public/: a worklet cannot be bundled.
class Mic extends AudioWorkletProcessor {
  #port; #out = new Float32Array(640); #n = 0; #ratio = sampleRate / 16000; #sum = 0; #weight = 0;

  constructor() {
    super();
    this.port.onmessage = (e) => { this.#port = e.data; };
  }

  process([input]) {
    if (!input.length || !this.#port) return true;
    for (let i = 0; i < input[0].length; i++) {
      let sample = 0;
      for (const channel of input) sample += channel[i] / input.length;
      // Averages over the span of each output sample (a no-op when the input is already 16 kHz).
      let left = 1;
      while (this.#weight + left >= this.#ratio) {
        const part = this.#ratio - this.#weight;
        this.#emit((this.#sum + sample * part) / this.#ratio);
        this.#sum = this.#weight = 0;
        left -= part;
      }
      this.#sum += sample * left; this.#weight += left;
    }
    return true;
  }

  #emit(value) {
    this.#out[this.#n++] = value;
    if (this.#n < this.#out.length) return;
    // Two peaks per packet for the timeline: no need to send it the audio.
    const peaks = [0, 0];
    for (let i = 0; i < 640; i++) peaks[i >= 320 ? 1 : 0] = Math.max(peaks[i >= 320 ? 1 : 0], Math.abs(this.#out[i]));
    this.port.postMessage(peaks);
    this.#port.postMessage({ pcm: this.#out, at: Date.now() }, [this.#out.buffer]);
    this.#out = new Float32Array(640); this.#n = 0;
  }
}
registerProcessor('mic', Mic);
