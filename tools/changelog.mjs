import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { pathToFileURL } from "node:url";

const missionPrefix = /^\[M-\d+\]\s*/i;
const pullRequestSuffix = /\s*\(#\d+\)$/;
const maintenance =
	/^(?:refresh|log|list|fix ci|repair|bump|docs|code map|captures|tests|apply mission|record jarvis logics batch)\b/i;

export function cleanTitle(subject) {
	const title = subject
		.trim()
		.replace(missionPrefix, "")
		.replace(pullRequestSuffix, "")
		.trim();
	return maintenance.test(title) ? "" : title;
}

export function newsTag(title) {
	if (/\b(?:world|waters?|rivers?|biomes?|terrain)\b/i.test(title))
		return "menuNewsWorld";
	if (/\b(?:camps?|residents?|hunt(?:s|ing)?|society)\b/i.test(title))
		return "menuNewsSociety";
	if (/\b(?:menus?|settings|maps?|studio|ui)\b/i.test(title))
		return "menuNewsInterface";
	return "menuNewsGame";
}

function git(...args) {
	try {
		return execFileSync("git", args, {
			cwd: new URL("..", import.meta.url),
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trimEnd();
	} catch {
		return undefined;
	}
}

function readChangelog() {
	if (git("rev-parse", "--is-shallow-repository") !== "false") return [];
	const main = git("rev-parse", "--verify", "refs/heads/main");
	const remote = git("rev-parse", "--verify", "refs/remotes/origin/main");
	const useRemote =
		remote &&
		(!main || git("merge-base", "--is-ancestor", main, remote) !== undefined);
	const revision = useRemote ? "refs/remotes/origin/main" : "refs/heads/main";
	const rows = git("log", "--first-parent", "--format=%cs%x09%s", revision);
	const entries = [];
	for (const row of rows?.split("\n") ?? []) {
		const tab = row.indexOf("\t");
		const subject = row.slice(tab + 1);
		// Older squash merges have a PR suffix, while Jarvis merges may only carry the mission prefix.
		if (!missionPrefix.test(subject) && !pullRequestSuffix.test(subject))
			continue;
		const title = cleanTitle(subject);
		if (!title) continue;
		entries.push({ date: row.slice(0, tab), title, tag: newsTag(title) });
		if (entries.length === 15) break;
	}
	return entries;
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(process.argv[1]).href
) {
	const cache = new URL("../src/ui/.cache/", import.meta.url);
	const output = new URL("changelog.generated.js", cache);
	const source = [
		"/** @type {readonly import('../news-card').NewsEntry[]} */",
		`export const changelog = ${JSON.stringify(readChangelog(), null, "\t")};`,
		"",
	].join("\n");
	mkdirSync(cache, { recursive: true });
	if (!existsSync(output) || readFileSync(output, "utf8") !== source) {
		const pending = new URL(`changelog.${process.pid}.tmp`, cache);
		writeFileSync(pending, source);
		renameSync(pending, output);
	}
}
