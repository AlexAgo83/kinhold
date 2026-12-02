import { readFileSync } from "node:fs";
import { parseSync, Visitor } from "oxc-parser";
import { expect, test } from "vitest";
import english from "../src/ui/catalogs/en.json";
import french from "../src/ui/catalogs/fr.json";
import { repositoryFiles } from "./repository-files.mjs";

const htmlTags = new Set(["canvas", "p"]);
const attributes = new Set(["aria-label"]);
const catalogKeys = new Set(Object.keys(english));
const nonDisplayFiles = new Set([
	"src/render/bench-resources.ts", // GPU resource names, URL protocol and shader source.
	"src/ui/catalogs/en.json",
	"src/ui/catalogs/fr.json",
	"src/ui/catalogs/format-message.ts",
]);

test("renders UI and scene text only through catalog messages", () => {
	const violations: string[] = [];
	for (const path of repositoryFiles()) {
		if (
			!/^src\/(ui|render)\//.test(path) ||
			nonDisplayFiles.has(path) ||
			path.endsWith(".test.ts")
		)
			continue;
		const source = readFileSync(path, "utf8");
		if (path.endsWith(".css")) {
			if (/\bcontent\s*:/i.test(source))
				violations.push(`${path}: generated CSS content`);
			continue;
		}
		if (/\.(?:html|svg|json)$/.test(path)) {
			violations.push(`${path}: markup or data outside the catalogs`);
			continue;
		}
		if (!/\.[cm]?[jt]sx?$/.test(path)) continue;

		const { program } = parseSync(path, source);
		const allowed = new Set<number>();
		new Visitor({
			ImportDeclaration: (node) => allowed.add(node.source.start),
			ImportExpression: (node) => allowed.add(node.source.start),
			ExportNamedDeclaration(node) {
				if (node.source) allowed.add(node.source.start);
			},
			ExportAllDeclaration: (node) => allowed.add(node.source.start),
			CallExpression(node) {
				const first = node.arguments[0];
				if (first?.type !== "Literal" || typeof first.value !== "string")
					return;
				const callee = node.callee;
				if (
					callee.type === "Identifier" &&
					callee.name === "formatMessage" &&
					catalogKeys.has(first.value)
				) {
					allowed.add(first.start);
				}
				if (
					callee.type !== "MemberExpression" ||
					callee.property.type !== "Identifier"
				)
					return;
				const method = callee.property.name;
				if (
					(method === "createElement" && htmlTags.has(first.value)) ||
					(method === "setAttribute" && attributes.has(first.value)) ||
					(method === "addEventListener" && first.value === "resize")
				)
					allowed.add(first.start);
			},
		}).visit(program);

		function report(offset: number) {
			const line = source.slice(0, offset).split("\n").length;
			violations.push(`${path}:${line}: literal text outside a catalog`);
		}
		new Visitor({
			Literal(node) {
				if (
					typeof node.value === "string" &&
					node.value.length &&
					!allowed.has(node.start)
				)
					report(node.start);
			},
			TemplateElement(node) {
				if (node.value.raw.length) report(node.start);
			},
			JSXText(node) {
				if (node.value.trim()) report(node.start);
			},
		}).visit(program);
	}
	expect(violations).toEqual([]);
});

test("keeps catalog keys and named placeholders in sync", () => {
	expect(Object.keys(french).sort()).toEqual(Object.keys(english).sort());
	for (const key of Object.keys(english) as (keyof typeof english)[]) {
		const placeholders = (message: string) =>
			[...message.matchAll(/\{\w+\}/g)].map(([name]) => name).sort();
		expect(placeholders(french[key])).toEqual(placeholders(english[key]));
	}
});
