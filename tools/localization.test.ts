import { readFileSync } from "node:fs";
import { parseSync, Visitor } from "oxc-parser";
import { expect, test } from "vitest";
import english from "../src/ui/catalogs/en.json";
import french from "../src/ui/catalogs/fr.json";
import { repositoryFiles } from "./repository-files.mjs";

const displayAttributes = new Set([
	"aria-label",
	"aria-description",
	"aria-valuetext",
	"alt",
	"placeholder",
	"title",
]);
const displayProperties = new Set([
	"textContent",
	"innerText",
	"title",
	"ariaLabel",
	"ariaDescription",
	"ariaValueText",
	"placeholder",
	"alt",
]);
const markupProperties = new Set(["innerHTML", "outerHTML"]);
const catalogKeys = new Set(Object.keys(english));
const nonDisplayFiles = new Set([
	"src/render/bench-resources.ts", // GPU resource names, URL protocol and shader source.
	"src/ui/catalogs/en.json",
	"src/ui/catalogs/fr.json",
	"src/ui/catalogs/format-message.ts",
]);

// DOM structure can use literals. Text sinks still require catalog output.
function isLiteralCopy(
	node: { type: string; value?: unknown } | null | undefined,
): boolean {
	return (
		node?.type === "TemplateLiteral" ||
		(node?.type === "Literal" &&
			typeof node.value === "string" &&
			node.value.trim() !== "")
	);
}

// The repository file list is read once for the whole file, not once per test.
const files = repositoryFiles();

// Parsing every source file grows with the code: the interface folder and the renderer are read in thirds, so
// each test stays in its budget.
test.each([
	["ui", 0, 3],
	["ui", 1, 3],
	["ui", 2, 3],
	["render", 0, 3],
	["render", 1, 3],
	["render", 2, 3],
] as const)(
	"renders %s text only through catalog messages (part %i of %i)",
	(folder, part, parts) => {
		const violations: string[] = [];
		let seen = 0;
		for (const path of files) {
			if (
				!path.startsWith(`src/${folder}/`) ||
				nonDisplayFiles.has(path) ||
				path.endsWith(".test.ts")
			)
				continue;
			if (seen++ % parts !== part) continue;
			const source = readFileSync(path, "utf8");
			if (path.endsWith(".css")) {
				for (const [, value] of source.matchAll(
					/(?<![\w-])content\s*:\s*([^;{}]+)[;}]/gi,
				)) {
					if (value && !/^(?:""|''|none|normal)$/.test(value.trim())) {
						violations.push(`${path}: generated CSS content`);
					}
				}
				continue;
			}
			if (/\.(?:html|svg|json)$/.test(path)) {
				violations.push(`${path}: markup or data outside the catalogs`);
				continue;
			}
			if (!/\.[cm]?[jt]sx?$/.test(path)) continue;

			const { program } = parseSync(path, source);
			function report(offset: number) {
				const line = source.slice(0, offset).split("\n").length;
				violations.push(`${path}:${line}: literal text outside a catalog`);
			}
			new Visitor({
				AssignmentExpression(node) {
					if (node.left.type !== "MemberExpression") return;
					const property = node.left.property;
					const name =
						property.type === "Identifier"
							? property.name
							: property.type === "Literal"
								? property.value
								: undefined;
					if (typeof name !== "string") return;
					if (markupProperties.has(name)) report(node.start);
					if (displayProperties.has(name) && isLiteralCopy(node.right))
						report(node.right.start);
				},
				CallExpression(node) {
					const [first, second, third] = node.arguments;
					const callee = node.callee;
					if (callee.type === "Identifier") {
						if (callee.name === "element" && isLiteralCopy(third))
							report(third?.start ?? node.start);
						if (
							callee.name === "formatMessage" &&
							first?.type === "Literal" &&
							typeof first.value === "string" &&
							!catalogKeys.has(first.value)
						)
							report(first.start);
					}
					if (
						callee.type !== "MemberExpression" ||
						callee.property.type !== "Identifier"
					)
						return;
					const method = callee.property.name;
					if (method === "insertAdjacentHTML") report(node.start);
					if (
						method === "setAttribute" &&
						first?.type === "Literal" &&
						typeof first.value === "string" &&
						displayAttributes.has(first.value) &&
						isLiteralCopy(second)
					)
						report(node.start);
					if (method === "createTextNode" && isLiteralCopy(first))
						report(node.start);
					if (
						[
							"append",
							"prepend",
							"replaceChildren",
							"before",
							"after",
						].includes(method) &&
						node.arguments.some(isLiteralCopy)
					)
						report(node.start);
				},
				JSXAttribute(node) {
					if (
						node.name.type === "JSXIdentifier" &&
						displayAttributes.has(node.name.name) &&
						node.value?.type === "Literal"
					)
						report(node.start);
				},
				JSXText(node) {
					if (node.value.trim()) report(node.start);
				},
			}).visit(program);
		}
		expect(violations).toEqual([]);
	},
);

test("keeps catalog keys and named placeholders in sync", () => {
	expect(Object.keys(french).sort()).toEqual(Object.keys(english).sort());
	for (const key of Object.keys(english) as (keyof typeof english)[]) {
		const placeholders = (message: string) =>
			[...message.matchAll(/\{\w+\}/g)].map(([name]) => name).sort();
		expect(placeholders(french[key])).toEqual(placeholders(english[key]));
	}
});
