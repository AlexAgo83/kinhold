import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import reference from "../../docs/design/kinfall-ui/tokens.json";
import { slowMotionMs, themeProperties } from "./tokens";

const themes = ["parchment", "dusk"] as const;
const tokenGroups = [
	reference.color,
	reference.radius,
	reference.shadow,
	reference.spacing,
	reference.motion,
];

test("exports every approved theme, typography and motion property", () => {
	expect(reference.color.themes.map(({ id }) => id)).toEqual([...themes]);
	for (const theme of themes) {
		const expected: Record<string, string> = {};
		for (const group of tokenGroups) {
			for (const { name, value } of group.tokens) {
				expected[`--${name}`] =
					typeof value === "string" ? value : value[theme];
			}
		}
		for (const [family, value] of Object.entries(reference.type.families))
			expected[`--font-${family}`] = value;
		for (const { family, styles } of reference.type.groups) {
			for (const style of styles) {
				expect(family === "display" || family === "text").toBe(true);
				expected[`--family-${style.name}`] = expected[`--font-${family}`] ?? "";
				expected[`--size-${style.name}`] = style.fontSize;
				expected[`--line-${style.name}`] = style.lineHeight;
				expected[`--weight-${style.name}`] = String(style.fontWeight);
				if (style.letterSpacing)
					expected[`--tracking-${style.name}`] = style.letterSpacing;
			}
		}
		expect(themeProperties(theme)).toEqual(expected);
	}
	expect(`${slowMotionMs}ms`).toBe(themeProperties("parchment")["--dur-slow"]);
});

test("keeps the approved preview motion declarations in sync with the token source", () => {
	const css = readFileSync(
		new URL("../../docs/design/kinfall-ui/components.css", import.meta.url),
		"utf8",
	);
	const motion = [...css.matchAll(/--((?:ease|dur)-[\w-]+):\s*([^;]+);/g)].map(
		([, name, value]) => ({ name, value }),
	);
	expect(motion).toEqual(reference.motion.tokens);
});

function luminance(hex: string): number {
	expect(hex).toMatch(/^#[\da-f]{6}$/i);
	const linear = (start: number) => {
		const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
		return channel <= 0.04045
			? channel / 12.92
			: ((channel + 0.055) / 1.055) ** 2.4;
	};
	return linear(1) * 0.2126 + linear(3) * 0.7152 + linear(5) * 0.0722;
}

describe.each(themes)("%s contrast", (theme) => {
	const properties = themeProperties(theme);
	function check(foreground: string, ground: string, minimum: number): void {
		const a = luminance(properties[`--${foreground}`] ?? "");
		const b = luminance(properties[`--${ground}`] ?? "");
		const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
		expect(ratio, `${foreground} on ${ground}`).toBeGreaterThanOrEqual(minimum);
	}

	test("meets 4.5:1 for text and inverted actions", () => {
		for (const surface of ["surface-100", "surface-200"]) {
			for (const text of ["ink", "ink-muted", "spill-ink"])
				check(text, surface, 4.5);
			check(surface, "ink", 4.5);
		}
		check("ink", "surface-300", 4.5);
		check("ink-on-action", "action", 4.5);
		check("action", "ink-on-action", 4.5);
	});

	test("meets 3:1 for state and spill glyphs, focus and control edges", () => {
		for (const glyph of [
			"state-calm",
			"state-shaken",
			"state-breaking",
			"spill",
		])
			check(glyph, "surface-100", 3);
		for (const surface of ["surface-100", "surface-200", "surface-300"]) {
			check("focus", surface, 3);
			check("ink", surface, 3);
		}
		for (const surface of ["surface-100", "surface-200"])
			check("ink-muted", surface, 3);
		check("spill-ink", "surface-200", 3);
		check("ink-on-action", "action", 3);
	});
});
