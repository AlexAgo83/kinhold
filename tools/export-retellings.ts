import { realpathSync, writeFileSync } from "node:fs";
import { openPlaytestStore } from "../server/playtest-store.ts";

const [round, output] = process.argv.slice(2);
const path = process.env.PLAYTEST_DATABASE_PATH;
if (!round || !/^[1-3]$/.test(round) || !output || !path)
	throw new Error("Usage: npm run playtest:export -- <1-3> <new-output.json>");
const store = openPlaytestStore(
	realpathSync(path),
	process.env.PLAYTEST_REGION === "frankfurt",
);
try {
	writeFileSync(
		output,
		JSON.stringify(store.exportRound(Number(round), Date.now()), null, 2),
		{
			flag: "wx",
			mode: 0o600,
		},
	);
} finally {
	store.close();
}
