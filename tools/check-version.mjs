import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
assert.equal(
	process.versions.node.split(".")[0],
	read(".nvmrc").trim(),
	"Use the Node major in .nvmrc",
);
const { version } = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));
const { $schema } = JSON.parse(read("biome.json"));
const biome = JSON.parse(read("node_modules/@biomejs/biome/package.json"));
assert.equal(
	$schema,
	`https://biomejs.dev/schemas/${biome.version}/schema.json`,
	"Biome schema must match the installed version",
);
assert.match(version, /^\d+\.\d+\.\d+$/);
assert.equal(lock.version, version, "Lockfile version must match package.json");
assert.equal(
	lock.packages[""].version,
	version,
	"Lockfile root version must match package.json",
);
assert.match(
	read(`changelogs/CHANGELOGS_${version.replaceAll(".", "_")}.md`).split(
		"\n",
	)[0],
	new RegExp(`^# Kinfall ${version.replaceAll(".", "\\.")}$`),
);
assert.equal(
	read("src/app/version.ts").trim(),
	`export const APP_VERSION = "${version}";`,
);
