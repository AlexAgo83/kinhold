import { closeSync, openSync, readFileSync, readSync } from "node:fs";
import { posix } from "node:path";
import { parseSync, Visitor } from "oxc-parser";
import { expect, test } from "vitest";
import { repositoryFiles } from "./repository-files.mjs";

const files = repositoryFiles();
const sourceFiles = files.filter(
	(path) =>
		/^(src|server|content)\//.test(path) && /\.[cm]?[jt]sx?$/.test(path),
);
const programs = sourceFiles.map((path) => {
	const parsed = parseSync(path, readFileSync(path, "utf8"));
	return { path, program: parsed.program, errors: parsed.errors };
});

function layer(path: string): string {
	const [root, child] = path.split("/");
	return root === "src" ? (child ?? "") : (root ?? "");
}

const dependencies: Record<string, readonly string[]> = {
	sim: [],
	net: ["sim"],
	render: ["sim"],
	ui: [],
	audio: [],
	app: ["ui", "render", "net", "sim", "content", "audio"],
	server: ["sim", "net", "content"],
	content: ["sim"],
};

function allowsImport(
	path: string,
	specifier: string,
	typeOnly: boolean,
): boolean {
	const from = layer(path);
	if (!specifier.startsWith(".")) {
		if (
			/\.test\.[jt]sx?$/.test(path) &&
			(specifier === "vitest" || specifier.startsWith("node:"))
		) {
			return true;
		}
		return (
			(from === "render" &&
				/^@babylonjs\/(core|loaders|materials)(\/|$)/.test(specifier)) ||
			(from === "ui" && specifier === "@fluent/bundle") ||
			(from === "server" && specifier.startsWith("node:"))
		);
	}
	const target = posix.normalize(posix.join(posix.dirname(path), specifier));
	const to = layer(target);
	if (path === "src/main.ts") return specifier === "./app/bootstrap";
	if (from === to) return true;
	return (
		(dependencies[from]?.includes(to) ?? false) &&
		(to !== "sim" || from === "app" || from === "server" || typeOnly)
	);
}

// Walked at load time like the parse above: the full AST walk alone is near the per-test time budget.
const layerViolations = (() => {
	const violations: string[] = [];
	for (const { path, program, errors } of programs) {
		if (path !== "src/main.ts" && !Object.hasOwn(dependencies, layer(path))) {
			violations.push(`${path} is outside a source layer`);
		}
		for (const error of errors) violations.push(`${path}: ${error.message}`);
		function check(specifier: string, typeOnly = false) {
			if (!allowsImport(path, specifier, typeOnly))
				violations.push(`${path} imports ${specifier}`);
		}
		new Visitor({
			ImportDeclaration(node) {
				check(node.source.value, node.importKind === "type");
			},
			ExportNamedDeclaration(node) {
				if (node.source) check(node.source.value, node.exportKind === "type");
			},
			ExportAllDeclaration(node) {
				check(node.source.value, node.exportKind === "type");
			},
			ImportExpression(node) {
				if (
					node.source.type === "Literal" &&
					typeof node.source.value === "string"
				) {
					check(node.source.value);
				} else {
					violations.push(`${path} uses a computed import`);
				}
			},
			TSImportType(node) {
				check(node.source.value, true);
			},
			TSImportEqualsDeclaration() {
				violations.push(`${path} uses TypeScript import assignment`);
			},
			CallExpression(node) {
				if (
					node.callee.type === "Identifier" &&
					node.callee.name === "require"
				) {
					violations.push(`${path} uses CommonJS require`);
				}
				// Vite expands this static URL glob into imports of the music assets.
				if (
					node.callee.type === "MemberExpression" &&
					node.callee.object.type === "MetaProperty" &&
					!(
						path === "src/audio/tracks.ts" &&
						!node.callee.computed &&
						node.callee.property.type === "Identifier" &&
						node.callee.property.name === "glob" &&
						node.arguments[0]?.type === "Literal" &&
						node.arguments[0].value === "../../assets/audio/*.opus"
					)
				) {
					violations.push(`${path} uses an import.meta helper`);
				}
			},
		}).visit(program);
	}
	return violations;
})();

test("enforces layer import directions", () => {
	expect(layerViolations).toEqual([]);
});

test("keeps simulation free of random globals, clocks, DOM and network", () => {
	const forbidden = new Set([
		"Date",
		"Temporal",
		"performance",
		"globalThis",
		"global",
		"process",
		"setTimeout",
		"setInterval",
		"setImmediate",
		"requestAnimationFrame",
		"document",
		"window",
		"navigator",
		"self",
		"location",
		"localStorage",
		"sessionStorage",
		"fetch",
		"WebSocket",
		"XMLHttpRequest",
		"EventSource",
		"Worker",
		"eval",
		"Function",
	]);
	const violations: string[] = [];
	for (const { path, program } of programs) {
		if (layer(path) !== "sim" || path.endsWith(".test.ts")) continue;
		function check(name: string) {
			if (forbidden.has(name)) violations.push(`${path} uses ${name}`);
		}
		const safeMathReferences = new Set<number>();
		new Visitor({
			MemberExpression(node) {
				if (node.object.type !== "Identifier" || node.object.name !== "Math")
					return;
				const property = node.property;
				if (
					!node.computed &&
					property.type === "Identifier" &&
					property.name !== "random"
				) {
					safeMathReferences.add(node.object.start);
				}
			},
		}).visit(program);
		new Visitor({
			Identifier(node) {
				if (node.name === "Math" && !safeMathReferences.has(node.start)) {
					violations.push(
						`${path} uses Math.random or an unrestricted Math reference`,
					);
				}
				check(node.name);
			},
			MemberExpression(node) {
				if (
					node.property.type === "Literal" &&
					typeof node.property.value === "string"
				) {
					check(node.property.value);
				}
			},
			WithStatement: () => violations.push(`${path} uses with`),
		}).visit(program);
	}
	expect(violations).toEqual([]);
});

test("keeps main limited to importing and calling bootstrap", () => {
	const program = programs.find(({ path }) => path === "src/main.ts")?.program;
	expect(program?.body).toHaveLength(2);
	expect(program?.body[0]).toMatchObject({
		type: "ImportDeclaration",
		source: { value: "./app/bootstrap" },
		specifiers: [
			{
				type: "ImportSpecifier",
				imported: { name: "bootstrap" },
				local: { name: "bootstrap" },
			},
		],
	});
	expect(program?.body[1]).toMatchObject({
		type: "ExpressionStatement",
		expression: {
			type: "CallExpression",
			callee: { type: "Identifier", name: "bootstrap" },
			arguments: [],
		},
	});
});

test("requires a written reason for files longer than 500 lines", () => {
	const reasonLines = readFileSync(
		"docs/file-length-exceptions.md",
		"utf8",
	).split("\n");
	const hasReason = (path: string) =>
		reasonLines.some(
			(line) =>
				line.startsWith(`- \`${path}\`: `) &&
				line.slice(path.length + 6).trim().length > 0,
		);
	// Count line breaks on the bytes: decoding and splitting every source file is what made this slow.
	const lineCount = (buffer: Buffer) => {
		let lines = 1;
		for (
			let at = buffer.indexOf(10);
			at !== -1;
			at = buffer.indexOf(10, at + 1)
		)
			if (at < buffer.length - 1) lines++;
		return lines;
	};
	const violations = files.filter((path) => {
		// Sniff the first 8 KB for a NUL like git does: reading the large binary assets whole is too slow.
		const head = Buffer.alloc(8000);
		const fd = openSync(path, "r");
		const read = readSync(fd, head, 0, head.length, 0);
		closeSync(fd);
		if (head.subarray(0, read).includes(0)) return false;
		return lineCount(readFileSync(path)) > 500 && !hasReason(path);
	});
	expect(violations).toEqual([]);
	expect(
		readFileSync("AGENTS.md", "utf8").trimEnd().split("\n").length,
	).toBeLessThan(200);
	expect(readFileSync("CLAUDE.md", "utf8")).toBe("@AGENTS.md\n");
});
