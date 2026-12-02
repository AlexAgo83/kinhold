import reference from "../../docs/design/kinfall-ui/tokens.json";

type ReferenceColor = (typeof reference.color.tokens)[number]["value"];
export type Theme = keyof Extract<ReferenceColor, object>;

type Token = {
	name: string;
	value: string | Record<Theme, string>;
};

export function themeProperties(theme: Theme): Record<string, string> {
	const properties: Record<string, string> = {};
	const tokens: readonly Token[] = [
		...reference.color.tokens,
		...reference.spacing.tokens,
		...reference.radius.tokens,
		...reference.shadow.tokens,
		...reference.motion.tokens,
	];
	for (const { name, value } of tokens) {
		properties[`--${name}`] = typeof value === "string" ? value : value[theme];
	}
	for (const [family, value] of Object.entries(reference.type.families)) {
		properties[`--font-${family}`] = value;
	}
	for (const { family, styles } of reference.type.groups) {
		for (const style of styles) {
			properties[`--family-${style.name}`] =
				properties[`--font-${family}`] ?? family;
			properties[`--size-${style.name}`] = style.fontSize;
			properties[`--line-${style.name}`] = style.lineHeight;
			properties[`--weight-${style.name}`] = String(style.fontWeight);
			if ("letterSpacing" in style && style.letterSpacing) {
				properties[`--tracking-${style.name}`] = style.letterSpacing;
			}
		}
	}
	return properties;
}

export function applyTheme(element: HTMLElement, theme: Theme): void {
	element.classList.add("kf-theme");
	element.style.colorScheme = theme === "dusk" ? "dark" : "light";
	for (const [name, value] of Object.entries(themeProperties(theme))) {
		element.style.setProperty(name, value);
	}
}

function motionValue(name: string): string {
	return (
		reference.motion.tokens.find((token) => token.name === name)?.value ?? ""
	);
}

export const slowMotionMs = Number.parseFloat(motionValue("dur-slow"));
