import { FluentBundle, FluentResource } from "@fluent/bundle";
import englishEvents from "./en.ftl?raw";
import { eventKeys } from "./event-keys";
import frenchEvents from "./fr.ftl?raw";

export type EventMessage = (typeof eventKeys)[number];

const keys = new Set<string>(eventKeys);
const bundles = {
	en: bundle("en", englishEvents),
	fr: bundle("fr", frenchEvents),
};

function bundle(locale: string, source: string) {
	const result = new FluentBundle(locale, { useIsolating: false });
	const errors = result.addResource(new FluentResource(source));
	if (errors.length) throw new AggregateError(errors);
	return result;
}

export function isEventMessage(key: string): key is EventMessage {
	return keys.has(key);
}

export function formatEvent(
	locale: keyof typeof bundles,
	key: EventMessage,
	values: Record<string, string | number>,
) {
	const bundle = bundles[locale];
	const pattern = bundle.getMessage(key)?.value;
	if (!pattern) throw new Error(`Missing Fluent message: ${key}`);
	return bundle.formatPattern(pattern, values);
}
