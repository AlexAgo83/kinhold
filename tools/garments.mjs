/**
 * One declaration for the generated garments: tools/animation/garments.json.
 *
 *   node tools/garments.mjs check [root]   lists every place that lacks a row for a piece or an entry (exit 1)
 *   node tools/garments.mjs write [root]   inserts the missing rows next to a neighbouring generated item
 *
 * `write` never rewrites a row that exists. The figure hashes are the job of tools/update-figure-hashes.mjs;
 * `check` only reads them.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { figures } from "./update-figure-hashes.mjs";

const quote = (text) => JSON.stringify(text);
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const capital = (item) => item[0].toUpperCase() + item.slice(1);
const kebab = (item) => item.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const sheet = (e) => `sheet${capital(e.item)}`;
const bodyPart = { torso: "tunic", trousers: "trousers" };
/** The icon file, `assets/ui/items/<kebab>.webp`. */
const iconPath = (e) => `assets/ui/items/${kebab(e.item)}.webp`;
const piecePath = (e) => `tools/animation/pieces/${e.kind}-${e.variant}.glb`;

export function readGarments(root = ".") {
	return JSON.parse(
		readFileSync(join(root, "tools/animation/garments.json"), "utf8"),
	);
}

const sha = (path) =>
	createHash("sha256").update(readFileSync(path)).digest("hex");

/** The icon `new URL(...)` line the formatter keeps: one line, a broken `.href`, or broken arguments. */
function iconRow(e) {
	const url = `new URL("../../${iconPath(e)}", import.meta.url)`;
	const width = (line) => line.replaceAll("\t", "  ").length;
	const one = `\t${e.item}: ${url}.href,`;
	if (width(one) <= 80) return [one];
	const head = `\t${e.item}: ${url}`;
	if (width(head) <= 80) return [head, "\t\t.href,"];
	return [
		`\t${e.item}: new URL(`,
		`\t\t"../../${iconPath(e)}",`,
		"\t\timport.meta.url,",
		"\t).href,",
	];
}

/** A table row in a source file: its pattern, its text and, for the multi-line icon, its extent. */
function place(id, file, pattern, rows, locale) {
	return { id, file, pattern, rows, locale };
}

export const places = [
	place(
		"inventory item",
		"content/field-inventory.ts",
		(e) => new RegExp(`^\\t${e.item}: \\{ width`),
		(e) => [
			`\t${e.item}: { width: ${e.width}, height: ${e.height}, grams: ${e.grams}, slots: [${quote(e.slot)}] },`,
		],
	),
	place(
		"inventory garment",
		"content/field-inventory.ts",
		(e) => new RegExp(`^\\t${e.item}: "`),
		(e) => [`\t${e.item}: ${quote(e.garment)},`],
	),
	place(
		"protection",
		"src/sim/item-protection.ts",
		(e) => new RegExp(`^\\t${e.item}: \\{`),
		(e) => [
			`\t${e.item}: { ${Object.entries(e.protection)
				.map(([part, value]) => `${part}: ${value}`)
				.join(", ")} },`,
		],
	),
	place(
		"item label",
		"src/ui/item-labels.ts",
		(e) => new RegExp(`^\\t${e.item}: \\[`),
		(e) => [`\t${e.item}: [${quote(sheet(e))}, ${quote(`${sheet(e)}Desc`)}],`],
	),
	place(
		"item icon",
		"src/ui/item-icons.ts",
		(e) => new RegExp(`^\\t${e.item}: new URL\\(`),
		iconRow,
	),
	place(
		"wild loot",
		"src/app/region-wild-loot.ts",
		(e) => new RegExp(`^\\t"${e.item}",$`),
		(e) => [`\t${quote(e.item)},`],
	),
	...["en", "fr"].flatMap((locale) => [
		place(
			`${locale} garment name`,
			`src/ui/catalogs/${locale}.json`,
			(e) => new RegExp(`^\\t"garment_${literal(e.garment)}":`),
			(e) => [
				`\t${quote(`garment_${e.garment}`)}: ${quote(e.garmentName[locale])},`,
			],
			locale,
		),
		place(
			`${locale} item name`,
			`src/ui/catalogs/${locale}.json`,
			(e) => new RegExp(`^\\t"${sheet(e)}":`),
			(e) => [`\t${quote(sheet(e))}: ${quote(e.name[locale])},`],
			locale,
		),
		place(
			`${locale} item description`,
			`src/ui/catalogs/${locale}.json`,
			(e) => new RegExp(`^\\t"${sheet(e)}Desc":`),
			(e) => [
				`\t${quote(`${sheet(e)}Desc`)}: ${quote(e.description[locale])},`,
			],
			locale,
		),
	]),
	place(
		"third-party icon row",
		"THIRD_PARTY.md",
		(e) => new RegExp(`^\\| \`${literal(iconPath(e))}\` \\|`),
		(e, root) => [
			`| \`${iconPath(e)}\` | https://github.com/AlexAgo83/kinhold/blob/main/${piecePath(e)} | Kinhold, the illustration the ${e.name.en.toLowerCase()} model was generated from, prepared by \`tools/animation/prepare_generated_piece.py\`, under the same terms as the generated helmet, SHA-256 \`${sha(join(root, iconPath(e)))}\` |`,
		],
	),
];

/** The line range [start, end) of the entry's row in `lines`, or null. */
export function rowRange(lines, place_, e) {
	const start = lines.findIndex((line) => place_.pattern(e).test(line));
	if (start < 0) return null;
	let end = start + 1;
	if (place_.id === "item icon" && !lines[start].endsWith(","))
		while (!lines[end - 1].endsWith(".href,")) end++;
	if (place_.id === "item icon" && lines[start].endsWith(".href"))
		end = start + 2;
	return [start, end];
}

const entryProblems = (root, e, place_, read) => {
	const text = read(place_.file);
	if (!rowRange(text.split("\n"), place_, e))
		return [`${e.item}: no ${place_.id} in ${place_.file}`];
	if (place_.id === "third-party icon row") {
		const row = text.split("\n").find((line) => place_.pattern(e).test(line));
		if (!row.includes(`SHA-256 \`${sha(join(root, iconPath(e)))}\``))
			return [`${e.item}: ${place_.id} holds another hash than ${iconPath(e)}`];
	}
	return [];
};

/** Every missing or stale row, each naming its place; an empty list is a clean check. */
export function checkGarments(
	root = ".",
	{ figures: withFigures = true } = {},
) {
	const entries = readGarments(root);
	const problems = [];
	const cache = new Map();
	const read = (file) => {
		if (!cache.has(file))
			cache.set(file, readFileSync(join(root, file), "utf8"));
		return cache.get(file);
	};
	// No piece is declared since M-2022 took the five generated garments out, so the folder may be absent.
	const folder = join(root, "tools/animation/pieces");
	const pieces = (existsSync(folder) ? readdirSync(folder) : []).filter((f) =>
		/^(torso|trousers)-.+\.glb$/.test(f),
	);
	for (const file of pieces)
		if (!entries.some((e) => piecePath(e).endsWith(`/${file}`)))
			problems.push(`${file}: no entry in tools/animation/garments.json`);
	const manifest = readFileSync(
		join(root, "src/render/model-manifest.ts"),
		"utf8",
	);
	for (const e of entries) {
		for (const path of [piecePath(e), iconPath(e)])
			if (!existsSync(join(root, path)))
				problems.push(`${e.item}: ${path} is missing`);
		for (const p of places) problems.push(...entryProblems(root, e, p, read));
		for (const output of withFigures ? figures : []) {
			const glb = join(root, output);
			if (!existsSync(glb)) continue;
			const node = `garment-${bodyPart[e.kind]}-${e.variant}`;
			if (!readFileSync(glb).includes(node))
				problems.push(
					`${e.item}: ${output} has no ${node}, rebuild with tools/build-figures.sh`,
				);
		}
	}
	for (const output of withFigures ? figures : []) {
		const glb = join(root, output);
		if (
			existsSync(glb) &&
			!new RegExp(
				`output: "${literal(output)}",\\s*sha256: "${sha(glb)}"`,
			).test(manifest)
		)
			problems.push(
				`${output}: the model manifest holds another hash, run tools/update-figure-hashes.mjs`,
			);
	}
	return problems;
}

/** Inserts each missing row after the row of the nearest generated neighbour; returns what it added. */
export function writeGarments(root = ".") {
	const entries = readGarments(root);
	const added = [];
	for (const e of entries) {
		for (const p of places) {
			const path = join(root, p.file);
			const lines = readFileSync(path, "utf8").split("\n");
			if (rowRange(lines, p, e)) continue;
			const neighbours = entries.filter(
				(n) => n !== e && rowRange(lines, p, n),
			);
			const near = neighbours.at(-1);
			if (!near)
				throw new Error(
					`${e.item}: no generated neighbour in ${p.file} to place the ${p.id} next to`,
				);
			const [, end] = rowRange(lines, p, near);
			lines.splice(end, 0, ...p.rows(e, root));
			writeFileSync(path, lines.join("\n"));
			added.push(`${e.item}: ${p.id} in ${p.file}`);
		}
	}
	return added;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [mode, root = "."] = process.argv.slice(2);
	if (mode === "write") {
		const added = writeGarments(root);
		console.log(added.length ? added.join("\n") : "Nothing to add");
	}
	if (mode !== "check" && mode !== "write") {
		console.error("usage: node tools/garments.mjs check|write [root]");
		process.exit(2);
	}
	const problems = checkGarments(root);
	if (problems.length) {
		console.error(problems.join("\n"));
		process.exit(1);
	}
	console.log("Garments: every piece has its rows");
}
