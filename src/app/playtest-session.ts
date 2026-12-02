import type { Consent, PlaytestEvent } from "../net/playtest-protocol";

import type { Translator } from "../ui/catalogs/format-message";
import type { FordPreferences } from "../ui/ford-preferences";

const consentKey = "kinfall.playtest.consent";
const installKey = "kinfall.playtest.install";

function read(key: string) {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function write(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {
		// The choice still applies on this page.
	}
}

function telemetryConsent(): Consent | undefined {
	const choice = read(consentKey);
	return choice === "analytics" || choice === "crash" || choice === "neither"
		? choice
		: undefined;
}

export function postPlaytest(path: string, payload: object, keepalive = false) {
	return fetch(`/api/playtest/${path}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(payload),
		keepalive,
	});
}

export function playtestSession(build: string) {
	const session = crypto.randomUUID();
	let choice = telemetryConsent();
	let install = read(installKey);
	let playing = false;
	let finished = false;
	let reporting = false;

	const platform = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
		? "mobile"
		: "desktop";
	const hardware = !navigator.hardwareConcurrency
		? "unknown"
		: navigator.hardwareConcurrency <= 4
			? "low"
			: "standard";

	function event(event: PlaytestEvent) {
		if (
			choice !== "analytics" &&
			!(choice === "crash" && event.name === "crash")
		)
			return;
		if (!install) {
			install = crypto.randomUUID();
			write(installKey, install);
		}
		void postPlaytest("event", { session, install, choice, event }, true).catch(
			() => undefined,
		);
	}

	function startReporting() {
		if (reporting || !playing || choice !== "analytics") return;
		reporting = true;
		event({ name: "session_start", build, platform, hardware });
		event({ name: "company_created" });
		event({ name: "region_entered", region: "ford" });
		// The playable slice ships with an empty mod set.
		event({
			name: "mod_set",
			hash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
		});
		lastSample = performance.now();
		lastFrame = undefined;
		frames = [];
	}

	function end() {
		if (reporting) event({ name: "session_end", build, platform, hardware });
		reporting = false;
		playing = false;
	}

	let lastSample = 0;
	let lastFrame: number | undefined;
	let frames: number[] = [];
	window.addEventListener("pagehide", end);
	window.addEventListener("pageshow", ({ persisted }) => {
		if (persisted && !finished) {
			playing = true;
			startReporting();
		}
	});
	window.addEventListener("error", () =>
		event({ name: "crash", source: "script" }),
	);
	window.addEventListener("unhandledrejection", () =>
		event({ name: "crash", source: "promise" }),
	);

	return {
		session,
		consent: () => choice,
		setConsent(value: Consent) {
			if (choice === value) return;
			choice = value;
			write(consentKey, value);
			if (value !== "analytics") reporting = false;
			startReporting();
		},
		async deleteEvents() {
			if (!install) return true;
			const response = await postPlaytest("delete", { install });
			return response.ok;
		},
		start() {
			playing = true;
			startReporting();
		},
		finish() {
			finished = true;
			end();
		},
		companyCreated: () => event({ name: "company_created" }),
		squadWiped: () => event({ name: "squad_wipe" }),
		graphicsError: () => event({ name: "crash", source: "graphics" }),
		frame(now: number) {
			if (!reporting) return;
			if (document.hidden) {
				lastFrame = undefined;
				return;
			}
			const delta = now - (lastFrame ?? now);
			lastFrame = now;
			if (delta > 0) frames.push(Math.min(delta, 1000));
			if (now - lastSample < 60_000) return;
			lastSample = now;
			if (frames.length) {
				frames.sort((a, b) => a - b);
				const percentile = (fraction: number) =>
					Math.round(frames[Math.ceil(frames.length * fraction) - 1] ?? 0);
				event({
					name: "performance_sample",
					median: percentile(0.5),
					p95: percentile(0.95),
				});
			}
			frames = [];
		},
	};
}

export type FordPlaytest = {
	build: string;
	preferences: FordPreferences;
	session: ReturnType<typeof playtestSession>;
	privacy(translator: Translator): void;
	retell(translator: Translator): void;
};
