import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { PlaytestEvent } from "../src/net/playtest-protocol.ts";

const day = 86_400_000;
const followUpDelay = 2 * day;
type Reply = { text: string; voice: Uint8Array | null };

export function openPlaytestStore(path: string, renderSnapshots = false) {
	// Render retains seven days of snapshots. Leave a day of margin for the sweep.
	const snapshotMargin = renderSnapshots ? 8 * day : 0;
	const retellingAge = 90 * day - snapshotMargin;
	const crashAge = 30 * day - snapshotMargin;
	const db = new DatabaseSync(path);
	db.exec(`
		PRAGMA busy_timeout = 5000;
		PRAGMA secure_delete = ON;
		CREATE TABLE IF NOT EXISTS retellings (
			session TEXT PRIMARY KEY, round INTEGER NOT NULL, link TEXT UNIQUE NOT NULL,
			created INTEGER NOT NULL, first_text TEXT NOT NULL, first_voice BLOB,
			later_text TEXT, later_voice BLOB, later_at INTEGER
		);
		CREATE TABLE IF NOT EXISTS events (
			install TEXT NOT NULL, session TEXT NOT NULL, round INTEGER NOT NULL,
			received INTEGER NOT NULL, name TEXT NOT NULL, event TEXT NOT NULL
		);
		CREATE TABLE IF NOT EXISTS totals (
			round INTEGER NOT NULL, name TEXT NOT NULL, count INTEGER NOT NULL,
			PRIMARY KEY (round, name)
		);
	`);

	function followUpState(link: string, now: number) {
		const row = db
			.prepare("SELECT created, later_at FROM retellings WHERE link = ?")
			.get(link);
		if (!row || now >= Number(row.created) + retellingAge) return "gone";
		if (row.later_at !== null) return "done";
		return now >= Number(row.created) + followUpDelay ? "ready" : "waiting";
	}

	return {
		close: () => db.close(),
		followUpState,
		saveFirst(session: string, round: number, reply: Reply, now: number) {
			db.prepare(`
				INSERT INTO retellings (session, round, link, created, first_text, first_voice)
				VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (session) DO NOTHING
			`).run(session, round, randomUUID(), now, reply.text, reply.voice);
			const row = db
				.prepare(`
				SELECT link FROM retellings WHERE session = ? AND round = ? AND created > ?
			`)
				.get(session, round, now - retellingAge);
			return typeof row?.link === "string" ? row.link : undefined;
		},
		saveFollowUp(link: string, reply: Reply, now: number) {
			const state = followUpState(link, now);
			if (state !== "ready") return state;
			db.prepare(`
				UPDATE retellings SET later_text = ?, later_voice = ?, later_at = ?
				WHERE link = ? AND later_at IS NULL
			`).run(reply.text, reply.voice, now, link);
			return "done";
		},
		addEvent(
			install: string,
			session: string,
			round: number,
			event: PlaytestEvent,
			now: number,
		) {
			db.prepare("INSERT INTO events VALUES (?, ?, ?, ?, ?, ?)").run(
				install,
				session,
				round,
				now,
				event.name,
				JSON.stringify(event),
			);
		},
		deleteEvents(install: string) {
			db.prepare("DELETE FROM events WHERE install = ?").run(install);
		},
		sweep(now: number) {
			db.exec("BEGIN IMMEDIATE");
			try {
				db.prepare(`
					INSERT INTO totals SELECT round, name, COUNT(*) FROM events
					WHERE received <= ? AND name != 'crash' GROUP BY round, name
					ON CONFLICT (round, name) DO UPDATE SET count = count + excluded.count
				`).run(now - retellingAge);
				db.prepare(
					"DELETE FROM events WHERE received <= ? OR (name = 'crash' AND received <= ?)",
				).run(now - retellingAge, now - crashAge);
				db.prepare("DELETE FROM retellings WHERE created <= ?").run(
					now - retellingAge,
				);
				db.exec("COMMIT");
			} catch (error) {
				db.exec("ROLLBACK");
				throw error;
			}
		},
		exportRound(round: number, now: number) {
			return db
				.prepare(`
				SELECT session, created, first_text, first_voice, later_text, later_voice, later_at
				FROM retellings WHERE round = ? AND created > ? ORDER BY created, session
			`)
				.all(round, now - retellingAge)
				.map((row) => ({
					session: row.session,
					expiresAt: Number(row.created) + retellingAge,
					immediate: {
						at: row.created,
						text: row.first_text,
						voiceWavBase64: encodeVoice(row.first_voice),
					},
					followUp:
						row.later_at === null
							? null
							: {
									at: row.later_at,
									text: row.later_text,
									voiceWavBase64: encodeVoice(row.later_voice),
								},
				}));
		},
	};
}

function encodeVoice(voice: unknown) {
	return voice instanceof Uint8Array
		? Buffer.from(voice).toString("base64")
		: null;
}
