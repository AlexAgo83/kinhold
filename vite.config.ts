import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { APP_VERSION } from "./src/app/version.ts";

function sourceCommit() {
	for (const revision of [
		process.env.RENDER_GIT_COMMIT,
		process.env.GITHUB_SHA,
	]) {
		if (revision && /^[a-f0-9]{40}$/i.test(revision)) return revision;
	}
	try {
		return execFileSync("git", ["rev-parse", "HEAD"], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
	} catch {
		return "unknown";
	}
}

export const onDemand = /^\/assets\/.*\.(?:glb|hdr|bin|jpg|png|opus)$/;

function releaseOutput(commit: string): Plugin {
	const version = {
		version: APP_VERSION,
		commit,
		build: `kinfall-${randomUUID()}`,
	};
	return {
		name: "kinfall-release",
		writeBundle: {
			order: "post",
			handler({ dir }) {
				if (!dir) throw new Error("The client build needs an output directory");
				const files = readdirSync(dir, { recursive: true, withFileTypes: true })
					.filter((entry) => entry.isFile())
					.map(
						({ parentPath, name }) =>
							`/${relative(dir, join(parentPath, name)).replaceAll("\\", "/")}`,
					)
					.filter(
						(file) => file !== "/version.json" && file !== "/service-worker.js",
					)
					// Models, sky and textures are most of the build: fetch them when a scene needs them, not at install.
					.filter((file) => !onDemand.test(file))
					.sort();
				const worker = readFileSync(
					new URL("./tools/service-worker.js", import.meta.url),
					"utf8",
				);
				writeFileSync(
					join(dir, "version.json"),
					`${JSON.stringify(version)}\n`,
				);
				writeFileSync(
					join(dir, "service-worker.js"),
					`const BUILD = ${JSON.stringify(version.build)};\nconst FILES = ${JSON.stringify(files)};\n${worker}`,
				);
			},
		},
	};
}

export default defineConfig(({ command }) => {
	const commit = sourceCommit();
	return {
		define: {
			"import.meta.env.KINFALL_COMMIT": JSON.stringify(commit.slice(0, 7)),
		},
		plugins: command === "build" ? [releaseOutput(commit)] : [],
	};
});
