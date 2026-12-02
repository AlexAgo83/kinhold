import en from "./en.json";
import french from "./fr.json";

type Message = keyof typeof en;
type ExtraFrenchKey = Exclude<keyof typeof french, Message>;
const fr: Record<Message, string> & Record<ExtraFrenchKey, never> = french;
const catalogs = { en, fr };
type Locale = keyof typeof catalogs;
type MessageParameters = {
	version: { version: string };
	panelMeta: { day: string; shut: string };
	shortcutHint: { key: string };
	functionKey: { number: string };
	gaugeLow: { value: string };
	portraitRole: { role: string; home: string };
	memoryTitle: { first: string; second: string };
	memorySold: { item: string };
	bondLabel: { name: string };
	grudgeLabel: { name: string };
};
export type PlainMessage = Exclude<Message, keyof MessageParameters>;

export function createTranslator(preferences: readonly string[]) {
	let locale: Locale = "en";
	for (const preference of preferences) {
		const language = new Intl.Locale(preference).language;
		if (language === "en" || language === "fr") {
			locale = language;
			break;
		}
	}

	return {
		locale,
		formatMessage<Key extends Message>(
			key: Key,
			...args: Key extends keyof MessageParameters
				? [MessageParameters[Key]]
				: []
		): string {
			const parameters: Record<string, string> = args[0] ?? {};
			return catalogs[locale][key].replace(
				/\{(\w+)\}/g,
				(placeholder, name: string) => {
					return parameters[name] ?? placeholder;
				},
			);
		},
	};
}

export type Translator = ReturnType<typeof createTranslator>;
