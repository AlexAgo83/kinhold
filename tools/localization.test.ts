import { readFileSync } from "node:fs";
import { FluentBundle, FluentResource } from "@fluent/bundle";
import { parseSync, Visitor } from "oxc-parser";
import { expect, test } from "vitest";
import { telemetryNames } from "../src/net/playtest-protocol";
import english from "../src/ui/catalogs/en.json";
import { eventKeys } from "../src/ui/catalogs/event-keys";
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
const catalogKeys = new Set([...Object.keys(english), ...eventKeys]);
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

// One test per folder: parsing every source file grows with the code and each half stays in budget.
test.each(["ui", "render"])(
	"renders %s text only through catalog messages",
	(folder) => {
		const violations: string[] = [];
		for (const path of repositoryFiles()) {
			if (
				!path.startsWith(`src/${folder}/`) ||
				nonDisplayFiles.has(path) ||
				path.endsWith(".test.ts")
			)
				continue;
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

test("keeps all Fluent IDs and references valid in English and French", () => {
	const helpers = ["ferrySiteAt", "ferrySiteFrom", "ferrySiteTo"];
	const sample = {
		otherGender: "feminine",
		otherKey: "ilse",
		other: "Ilse",
		subject: "Varn",
		name: "Ilse",
		faction: "Company",
		line: "A",
		cause: "A",
		tick: "2",
		fall: "1",
		actor: "A",
		target: "B",
		limb: "C",
		damage: "D",
		amount: 1,
		weapon: "A",
		id: "1",
		morale: "A",
		food: 1,
		eaten: 1,
		needed: 2,
		wolves: 1,
		stock: 1,
		hunger: 50,
		distance: 2,
		site: "village",
		hours: 1,
		threat: "A",
		patient: "B",
		helper: "C",
		day: 1,
		standing: "A",
		count: 1,
	};
	const coverage = [];
	for (const locale of ["en", "fr"]) {
		const source = readFileSync(`src/ui/catalogs/${locale}.ftl`, "utf8");
		const resource = new FluentResource(source);
		const ids = [...source.matchAll(/^([\w-]+) =/gm)].map(([, id]) => id);
		expect(ids.toSorted()).toEqual([...eventKeys, ...helpers].sort());
		expect(resource.body.map((message) => message.id).sort()).toEqual(
			ids.toSorted(),
		);
		const bundle = new FluentBundle(locale);
		expect(bundle.addResource(resource)).toEqual([]);
		const argumentsById: Record<string, string[]> = {};
		for (const [, id, value] of source.matchAll(
			/^([\w-]+) = ([\s\S]*?)(?=\n\n|(?![\s\S]))/gm,
		)) {
			if (id && value)
				argumentsById[id] = [
					...new Set(
						[...value.matchAll(/\$([\w-]+)/g)]
							.map((match) => match[1])
							.filter(
								(name): name is string =>
									!!name && name !== "otherGender" && name !== "otherKey",
							),
					),
				].sort();
		}
		coverage.push(argumentsById);
		for (const key of eventKeys) {
			const pattern = bundle.getMessage(key)?.value;
			expect(pattern, key).toBeDefined();
			if (!pattern) continue;
			const errors: Error[] = [];
			for (const variant of [
				sample,
				{
					...sample,
					wolves: 3,
					food: 3,
					stock: 3,
					hours: 3,
					site: "toll",
					otherGender: "masculine",
				},
				{ ...sample, otherGender: "other" },
			])
				expect(bundle.formatPattern(pattern, variant, errors), key).not.toBe(
					"",
				);
			expect(errors, key).toEqual([]);
		}
	}
	expect(coverage[0]).toEqual(coverage[1]);
});

test("names every accepted playtest event in both privacy notices", () => {
	for (const catalog of [english, french]) {
		expect(
			Object.keys(catalog)
				.filter((key) => key.startsWith("playtestEvent_"))
				.sort(),
		).toEqual(telemetryNames.map((name) => `playtestEvent_${name}`).sort());
	}
});
