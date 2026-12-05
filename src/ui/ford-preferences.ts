import type { Translator } from "./catalogs/format-message";

type Preferences = {
	language: Translator["locale"];
	hints: boolean;
	automatic: boolean;
	scale: number;
	theme: "system" | "parchment" | "dusk";
};

export function fordPreferences(defaultLanguage: Preferences["language"]) {
	function read(key: keyof Preferences) {
		try {
			return localStorage.getItem(`kinfall.ford.${key}`);
		} catch {
			return null;
		}
	}
	const language = read("language");
	const scale = Number(read("scale"));
	const theme = read("theme");
	const values: Preferences = {
		language:
			language === "en" || language === "fr" ? language : defaultLanguage,
		scale: scale >= 75 && scale <= 150 ? scale : 100,
		hints: read("hints") !== "false",
		automatic: read("automatic") !== "false",
		theme: theme === "parchment" || theme === "dusk" ? theme : "system",
	};
	let gameHour: number | undefined;
	const system = matchMedia("(prefers-color-scheme: dark)");
	function apply() {
		document.documentElement.dataset.theme =
			values.theme === "system"
				? (
						gameHour === undefined
							? system.matches
							: gameHour < 6 || gameHour >= 19
					)
					? "dusk"
					: "parchment"
				: values.theme;
		document.documentElement.style.setProperty(
			"--ford-scale",
			String(values.scale / 100),
		);
	}
	system.addEventListener("change", apply);
	apply();
	return {
		values: values as Readonly<Preferences>,
		setGameHour(hour: number) {
			if (gameHour === hour) return;
			gameHour = hour;
			apply();
		},
		set<Key extends keyof Preferences>(key: Key, value: Preferences[Key]) {
			values[key] = value;
			apply();
			try {
				localStorage.setItem(`kinfall.ford.${key}`, String(value));
			} catch {
				// Changes still apply in the current session.
			}
		},
	};
}
