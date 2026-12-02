import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

type Token = { name: string; value: string | Record<string, string> };

const { color, type, spacing, radius, shadow, motion } = JSON.parse(
	readFileSync("docs/design/kinfall-ui/tokens.json", "utf8"),
) as {
	color: { themes: { id: string }[]; tokens: Token[] };
	type: {
		families: Record<string, string>;
		groups: {
			family: string;
			styles: {
				name: string;
				fontWeight: number;
				fontSize: string;
				lineHeight: string;
				letterSpacing?: string;
			}[];
		}[];
	};
	spacing: { tokens: Token[] };
	radius: { tokens: Token[] };
	shadow: { tokens: Token[] };
	motion: { tokens: Token[] };
};

test("keeps the emitted CSS variables in parity with the design tokens", () => {
	const blocks = [
		...readFileSync("src/ui/tokens.css", "utf8").matchAll(
			/([^{}]+)\{([^{}]*)\}/g,
		),
	];
	const parse = (body: string) =>
		Object.fromEntries(
			[...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
				name,
				value,
			]),
		);
	const shared = Object.fromEntries(
		Object.entries(type.families).map(([name, value]) => [
			`font-${name}`,
			value,
		]),
	);
	for (const group of type.groups) {
		for (const {
			name,
			fontWeight,
			fontSize,
			lineHeight,
			letterSpacing,
		} of group.styles) {
			shared[`type-${name}`] =
				`${fontWeight} ${fontSize} / ${lineHeight} var(--font-${group.family})`;
			if (letterSpacing) shared[`tracking-${name}`] = letterSpacing;
		}
	}
	const tokens = [color, spacing, radius, shadow, motion].flatMap(
		(group) => group.tokens,
	);
	for (const token of tokens) {
		if (typeof token.value === "string") shared[token.name] = token.value;
	}
	expect(blocks).toHaveLength(1 + color.themes.length);
	expect(parse(blocks[0]?.[2] ?? "")).toEqual(shared);
	color.themes.forEach(({ id }, index) => {
		expect(blocks[index + 1]?.[1]).toContain(`[data-theme="${id}"]`);
		expect(parse(blocks[index + 1]?.[2] ?? "")).toEqual(
			Object.fromEntries(
				tokens.flatMap(({ name, value }) =>
					typeof value === "string" ? [] : [[name, value[id]]],
				),
			),
		);
	});
});

function luminance(hex: string): number {
	return [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
		const channel =
			Number.parseInt(hex.slice(1 + 2 * index, 3 + 2 * index), 16) / 255;
		return (
			sum +
			weight *
				(channel <= 0.04045
					? channel / 12.92
					: ((channel + 0.055) / 1.055) ** 2.4)
		);
	}, 0);
}

const textPairs = [
	["ink", "surface-100"],
	["ink", "surface-200"],
	["ink-muted", "surface-100"],
	["ink-muted", "surface-200"],
	["spill-ink", "surface-100"],
	["ink-on-action", "action"],
];
const graphicPairs = [
	["ink", "surface-100"],
	["ink-muted", "surface-100"],
	["ink-muted", "surface-200"],
	["focus", "surface-100"],
	["focus", "surface-200"],
	["focus", "surface-300"],
	["spill-ink", "surface-300"],
	["state-calm", "surface-100"],
	["state-shaken", "surface-100"],
	["state-breaking", "surface-100"],
	["state-breaking", "surface-300"],
	["spill", "surface-100"],
	["ink", "surface-300"],
];
test.each(color.themes)(
	"meets the documented contrast pairs in $id",
	({ id }) => {
		const colors = new Map(
			color.tokens.map(({ name, value }) => [
				name,
				typeof value === "string" ? value : value[id],
			]),
		);
		for (const [pairs, minimum] of [
			[textPairs, 4.5],
			[graphicPairs, 3],
		] as const) {
			for (const [foreground = "", ground = ""] of pairs) {
				const a = luminance(colors.get(foreground) ?? "");
				const b = luminance(colors.get(ground) ?? "");
				expect(
					(Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
					`${foreground} on ${ground}`,
				).toBeGreaterThanOrEqual(minimum);
			}
		}
	},
);
