import { expect, test } from "vitest";
import { voiceByteLimit, voiceSampleRate } from "../src/net/playtest-protocol";
import { openPlaytestStore } from "./playtest-store";
import { parseEvent, parseReply } from "./playtest-validation";

const day = 86_400_000;
const story = {
	text: "The cart floated. We nearly forgot to thank it.",
	voice: null,
};
const later = { text: "The cart, and Ilse’s dry sleeve.", voice: null };

// node:sqlite loads its native module on first use: pay that once here, outside the per-test time budget.
openPlaytestStore(":memory:").close();

test("separates rounds and unlocks each retelling link after 48 hours", () => {
	const store = openPlaytestStore(":memory:");
	try {
		const link = store.saveFirst("first", 1, story, 100);
		if (!link) throw new Error("Missing follow-up link");
		expect(store.saveFirst("first", 1, later, 200)).toBe(link);
		expect(store.saveFirst("first", 2, later, 200)).toBeUndefined();
		store.saveFirst("second", 2, story, 200);
		expect(store.saveFollowUp(link, later, 2 * day + 99)).toBe("waiting");
		expect(store.saveFollowUp(link, later, 2 * day + 100)).toBe("done");
		expect(store.saveFollowUp(link, story, 2 * day + 101)).toBe("done");
		const exported = store.exportRound(1, 3 * day);
		expect(exported).toMatchObject([
			{
				session: "first",
				immediate: { text: story.text },
				followUp: { text: later.text },
			},
		]);
		expect(JSON.stringify(exported)).not.toContain(link);
		expect(store.followUpState(link, 90 * day + 100)).toBe("gone");
		store.sweep(90 * day + 100);
		expect(store.exportRound(1, 0)).toEqual([]);
		expect(store.exportRound(2, 0)).toHaveLength(1);
	} finally {
		store.close();
	}
});

test("requires explicit consent and enforces the voice limit from PCM bytes", () => {
	function wave(bytes: number) {
		const voice = Buffer.alloc(bytes);
		voice.write("RIFF");
		voice.writeUInt32LE(bytes - 8, 4);
		voice.write("WAVEfmt ", 8);
		voice.writeUInt32LE(16, 16);
		voice.writeUInt16LE(1, 20);
		voice.writeUInt16LE(1, 22);
		voice.writeUInt32LE(voiceSampleRate, 24);
		voice.writeUInt32LE(voiceSampleRate * 2, 28);
		voice.writeUInt16LE(2, 32);
		voice.writeUInt16LE(16, 34);
		voice.write("data", 36);
		voice.writeUInt32LE(bytes - 44, 40);
		return voice.toString("base64");
	}
	expect(parseReply({ ...story, consent: false })).toBeUndefined();
	expect(parseReply({ ...story, consent: true })).toEqual(story);
	expect(
		parseReply({ text: "", consent: true, voice: wave(voiceByteLimit) })?.voice
			?.length,
	).toBe(voiceByteLimit);
	expect(
		parseReply({ text: "", consent: true, voice: wave(voiceByteLimit + 2) }),
	).toBeUndefined();
	expect(
		parseReply({ text: "", consent: true, voice: "QUJDRA==" }),
	).toBeUndefined();
});

test("accepts only fixed crash categories and strips extra telemetry fields", () => {
	expect(
		parseEvent(
			{ name: "crash", source: "promise", stack: "sample stack" },
			"0.2.0",
		),
	).toEqual({ name: "crash", source: "promise" });
	expect(
		parseEvent({ name: "crash", source: "sample stack" }, "0.2.0"),
	).toBeUndefined();
	expect(parseEvent({ name: "unlisted" }, "0.2.0")).toBeUndefined();
});
