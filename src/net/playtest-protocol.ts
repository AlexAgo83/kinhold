export type Consent = "analytics" | "crash" | "neither";

export const telemetryNames = [
	"session_start",
	"session_end",
	"company_created",
	"region_entered",
	"seal_attempt",
	"seal_result",
	"ambition",
	"squad_wipe",
	"stealth_detection",
	"mod_set",
	"performance_sample",
	"desync",
	"crash",
] as const;

export type PlaytestEvent =
	| {
			name: "session_start" | "session_end";
			build: string;
			platform: "desktop" | "mobile";
			hardware: "low" | "standard" | "unknown";
	  }
	| { name: "company_created" | "squad_wipe" | "seal_attempt" | "desync" }
	| { name: "region_entered"; region: "ford" }
	| { name: "seal_result"; result: "opened" | "failed" }
	| { name: "ambition"; state: "started" | "completed" | "abandoned" }
	| { name: "stealth_detection"; cause: "sight" | "sound" | "tracks" }
	| { name: "mod_set"; hash: string }
	| { name: "performance_sample"; median: number; p95: number }
	| { name: "crash"; source: "script" | "promise" | "graphics" };

export const textLimit = 4000;
export const voiceSeconds = 120;
export const voiceSampleRate = 16000;
export const voiceByteLimit = 44 + voiceSampleRate * 2 * voiceSeconds;
