import { readFileSync } from "node:fs";
import { parseSync, Visitor } from "oxc-parser";
import { expect, test } from "vitest";
import english from "../src/ui/catalogs/en.json";
import french from "../src/ui/catalogs/fr.json";
import { repositoryFiles } from "./repository-files.mjs";

const catalogFiles = new Set([
	"src/ui/catalogs/en.json",
	"src/ui/catalogs/fr.json",
	"src/ui/catalogs/format-message.ts",
]);
const localizedDom = "src/ui/components/dom.ts";
const textProperties = new Set([
	"textContent",
	"innerText",
	"outerText",
	"title",
	"ariaLabel",
	"ariaDescription",
	"ariaValueText",
	"placeholder",
	"alt",
	"label",
]);
const markupProperties = new Set(["innerHTML", "outerHTML"]);
const textAttributes = new Set([
	"aria-label",
	"aria-description",
	"aria-valuetext",
	"aria-keyshortcuts",
	"alt",
	"title",
	"placeholder",
	"label",
]);
const nodeMethods = new Set([
	"append",
	"prepend",
	"replaceChildren",
	"before",
	"after",
	"replaceWith",
]);

test("renders UI and scene text only through catalog messages", () => {
	const violations: string[] = [];
	for (const path of repositoryFiles()) {
		if (
			!/^src\/(ui|render)\//.test(path) ||
			catalogFiles.has(path) ||
			path.endsWith(".test.ts")
		)
			continue;
		const source = readFileSync(path, "utf8");
		if (path.endsWith(".css")) {
			for (const [, value] of source.matchAll(
				/(?:^|[;{])\s*content\s*:\s*([^;}]+)/gim,
			)) {
				if (!/^(?:""|'')$/.test(value?.trim() ?? ""))
					violations.push(`${path}: generated CSS content`);
			}
			continue;
		}
		if (/\.(?:html|svg|json)$/.test(path)) {
			violations.push(`${path}: markup or data outside the catalogs`);
			continue;
		}
		if (!/\.[cm]?[jt]sx?$/.test(path)) continue;

		function report(offset: number): void {
			const line = source.slice(0, offset).split("\n").length;
			violations.push(
				`${path}:${line}: use the catalog-backed DOM helpers for visible text`,
			);
		}

		const { program } = parseSync(path, source);
		new Visitor({
			AssignmentExpression({ left }) {
				if (left.type !== "MemberExpression") return;
				const property = left.property;
				const name =
					property.type === "Identifier"
						? property.name
						: property.type === "Literal"
							? property.value
							: undefined;
				if (typeof name !== "string") return;
				if (
					markupProperties.has(name) ||
					(path !== localizedDom && textProperties.has(name))
				)
					report(left.start);
			},
			CallExpression({ callee, arguments: args }) {
				if (
					callee.type !== "MemberExpression" ||
					callee.property.type !== "Identifier"
				)
					return;
				const method = callee.property.name;
				if (
					method === "createTextNode" ||
					method === "insertAdjacentHTML" ||
					method === "insertAdjacentText" ||
					method === "write" ||
					method === "writeln"
				)
					report(callee.start);
				const attribute = args[0];
				if (
					method === "setAttribute" &&
					path !== localizedDom &&
					attribute?.type === "Literal" &&
					typeof attribute.value === "string" &&
					textAttributes.has(attribute.value)
				)
					report(attribute.start);
				if (!nodeMethods.has(method)) return;
				for (const arg of args) {
					if (
						(arg.type === "Literal" && typeof arg.value === "string") ||
						arg.type === "TemplateLiteral"
					)
						report(arg.start);
				}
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
