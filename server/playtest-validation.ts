import {
	type PlaytestEvent,
	textLimit,
	voiceByteLimit,
	voiceSampleRate,
} from "../src/net/playtest-protocol.ts";

export function isId(value: unknown): value is string {
	return (
		typeof value === "string" &&
		/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
			value,
		)
	);
}

export function asObject(value: unknown): Record<string, unknown> {
	return value && typeof value === "object"
		? (value as Record<string, unknown>)
		: {};
}

export function parseEvent(
	value: unknown,
	build: string,
): PlaytestEvent | undefined {
	const {
		name,
		platform,
		hardware,
		median,
		p95,
		source,
		region,
		hash,
		state,
		result,
		cause,
	} = asObject(value);
	switch (name) {
		case "session_start":
		case "session_end":
			if (
				(platform === "desktop" || platform === "mobile") &&
				(hardware === "low" ||
					hardware === "standard" ||
					hardware === "unknown")
			)
				return { name, build, platform, hardware };
			break;
		case "company_created":
		case "squad_wipe":
		case "seal_attempt":
		case "desync":
			return { name };
		case "region_entered":
			if (region === "ford") return { name, region };
			break;
		case "seal_result":
			if (result === "opened" || result === "failed") return { name, result };
			break;
		case "ambition":
			if (state === "started" || state === "completed" || state === "abandoned")
				return { name, state };
			break;
		case "stealth_detection":
			if (cause === "sight" || cause === "sound" || cause === "tracks")
				return { name, cause };
			break;
		case "mod_set":
			if (typeof hash === "string" && /^[0-9a-f]{64}$/.test(hash))
				return { name, hash };
			break;
		case "performance_sample":
			if (
				typeof median === "number" &&
				typeof p95 === "number" &&
				median >= 0 &&
				p95 >= median &&
				p95 <= 1000
			)
				return { name, median, p95 };
			break;
		case "crash":
			if (source === "script" || source === "promise" || source === "graphics")
				return { name, source };
			break;
	}
}

function validVoice(voice: Buffer) {
	// Accept only canonical 16-bit mono PCM. Duration comes from the actual byte count.
	return (
		voice.length > 44 &&
		voice.length <= voiceByteLimit &&
		voice.length % 2 === 0 &&
		voice.toString("ascii", 0, 4) === "RIFF" &&
		voice.readUInt32LE(4) === voice.length - 8 &&
		voice.toString("ascii", 8, 16) === "WAVEfmt " &&
		voice.readUInt32LE(16) === 16 &&
		voice.readUInt16LE(20) === 1 &&
		voice.readUInt16LE(22) === 1 &&
		voice.readUInt32LE(24) === voiceSampleRate &&
		voice.readUInt32LE(28) === voiceSampleRate * 2 &&
		voice.readUInt16LE(32) === 2 &&
		voice.readUInt16LE(34) === 16 &&
		voice.toString("ascii", 36, 40) === "data" &&
		voice.readUInt32LE(40) === voice.length - 44
	);
}

export function parseReply(value: Record<string, unknown>) {
	if (
		value.consent !== true ||
		typeof value.text !== "string" ||
		value.text.length > textLimit
	)
		return;
	const text = value.text.trim();
	const encoded = value.voice;
	if (encoded === null) return text ? { text, voice: null } : undefined;
	if (
		typeof encoded !== "string" ||
		encoded.length > Math.ceil(voiceByteLimit / 3) * 4 ||
		!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
	)
		return;
	const voice = Buffer.from(encoded, "base64");
	if (validVoice(voice)) return { text, voice };
}
