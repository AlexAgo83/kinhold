import recorderModule from "./playtest-voice-worklet.js?url&no-inline";

type VoiceOptions = {
	seconds: number;
	sampleRate: number;
	ready(blob: Blob): void;
	error(): void;
};

export async function recordVoice({
	seconds,
	sampleRate,
	ready,
	error,
}: VoiceOptions) {
	const context = new AudioContext({ sampleRate });
	let stream: MediaStream | undefined;
	let timer: number | undefined;
	let finished = false;

	function release() {
		clearTimeout(timer);
		for (const track of stream?.getTracks() ?? []) track.stop();
		void context.close();
	}

	try {
		stream = await navigator.mediaDevices.getUserMedia({ audio: true });
		await context.audioWorklet.addModule(recorderModule);
		const source = context.createMediaStreamSource(stream);
		const recorder = new AudioWorkletNode(context, "retelling-recorder", {
			channelCount: 1,
			channelCountMode: "explicit",
			processorOptions: { limit: seconds * sampleRate },
		});
		function complete(samples?: Float32Array) {
			if (finished) return;
			finished = true;
			release();
			if (samples?.length) ready(toWave(samples, sampleRate));
			else error();
		}
		function stop() {
			if (!finished) recorder.port.postMessage(null);
		}
		recorder.port.onmessage = ({ data }: MessageEvent<Float32Array>) =>
			complete(data);
		recorder.onprocessorerror = () => complete();
		source.connect(recorder).connect(context.destination);
		await context.resume();
		timer = window.setTimeout(stop, seconds * 1000);
		return stop;
	} catch (failure) {
		release();
		throw failure;
	}
}

function toWave(samples: Float32Array, rate: number) {
	const bytes = new ArrayBuffer(44 + samples.length * 2);
	const data = new DataView(bytes);
	function label(offset: number, value: string) {
		for (let index = 0; index < value.length; index++)
			data.setUint8(offset + index, value.charCodeAt(index));
	}
	label(0, "RIFF");
	data.setUint32(4, bytes.byteLength - 8, true);
	label(8, "WAVEfmt ");
	data.setUint32(16, 16, true);
	data.setUint16(20, 1, true);
	data.setUint16(22, 1, true);
	data.setUint32(24, rate, true);
	data.setUint32(28, rate * 2, true);
	data.setUint16(32, 2, true);
	data.setUint16(34, 16, true);
	label(36, "data");
	data.setUint32(40, bytes.byteLength - 44, true);
	for (const [index, sample] of samples.entries())
		data.setInt16(
			44 + index * 2,
			Math.max(-32768, Math.min(32767, sample * 32768)),
			true,
		);
	return new Blob([bytes], { type: "audio/wav" });
}

export function encodeVoice(blob: Blob) {
	return new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(blob);
	});
}
