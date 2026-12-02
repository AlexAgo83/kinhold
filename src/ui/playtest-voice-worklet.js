class RetellingRecorder extends AudioWorkletProcessor {
	constructor({ processorOptions }) {
		super();
		this.samples = new Float32Array(processorOptions.limit);
		this.written = 0;
		this.finished = false;
		this.port.onmessage = () => this.finish();
	}

	finish() {
		if (this.finished) return;
		this.finished = true;
		const samples = this.samples.subarray(0, this.written);
		this.port.postMessage(samples, [samples.buffer]);
	}

	process(inputs) {
		if (this.finished) return false;
		const mono = inputs[0]?.[0];
		if (!mono) return true;
		const count = Math.min(mono.length, this.samples.length - this.written);
		this.samples.set(mono.subarray(0, count), this.written);
		this.written += count;
		if (this.written === this.samples.length) this.finish();
		return !this.finished;
	}
}

registerProcessor("retelling-recorder", RetellingRecorder);
