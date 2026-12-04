import en from "./en.json";
import { type EventMessage, formatEvent, isEventMessage } from "./events";
import french from "./fr.json";

type FixedMessage = keyof typeof en;
type Message = FixedMessage | EventMessage;
type ExtraFrenchKey = Exclude<keyof typeof french, FixedMessage>;
const fr: Record<FixedMessage, string> & Record<ExtraFrenchKey, never> = french;
const catalogs = { en, fr };
type Locale = keyof typeof catalogs;
type HitParameters = {
	actor: string;
	target: string;
	limb: string;
	damage: string;
	amount: number;
};
export type SquadMemoryMessage = Extract<
	Message,
	`squadMemory_${string}` | "squadWitnessedLeave"
>;
type FerryEventParameters = Record<
	| "food"
	| "eaten"
	| "needed"
	| "wolves"
	| "stock"
	| "hunger"
	| "distance"
	| "site"
	| "hours"
	| "threat"
	| "patient"
	| "helper",
	number | string
>;
export type SquadMemoryValues = {
	other: string;
	subject: string;
	otherGender: string;
	otherKey: string;
};
type MessageParameters = Record<
	Extract<Message, `ferryLine_${string}` | `ferryCause_${string}`>,
	FerryEventParameters
> &
	Record<SquadMemoryMessage, SquadMemoryValues> &
	Record<
		Extract<Message, `squadCause_${string}` | "squadCauseWitnessedLeave">,
		SquadMemoryValues
	> & {
		squadSays: { name: string; line: string };
		squadCause: { cause: string; tick: string };
		squadFallCause: { cause: string; tick: string; fall: string };
		squadStory_return: { other: string };
		squadStory_betrayal: { other: string };
		squadRefusal_bond: { other: string };
		squadRefusal_fear: { other: string };
		squadRefusal_distrust: { other: string };
		squadHintDown: { other: string };
		combatMarker: { id: string };
		combatFighter: { weapon: string; id: string };
		combatDown_headBlow: { target: string };
		combatDown_bloodLoss: { target: string };
		combatDown_torsoTrauma: { target: string };
		failureDay: { day: string };
		failureCaptureHint: { other: string };
		failureEscape: { name: string };
		failureRescueCause: { other: string };
		failureLeaveCause: { other: string; otherGender: string };
		failureLeaveStory: { other: string };
		combatResolve: { target: string; morale: string; cause: string };
		combatMiss: { actor: string; target: string };
		combatBlock: { actor: string; target: string };
		glance: HitParameters;
		hit: HitParameters;
		critical: HitParameters;
		combatChance: { chance: string };
		combatBreakForecast: { count: string; limb: string };
		modelsTriangles: { count: string };
		modelsSource: { author: string };
		version: { version: string };
		creatorStyle: { number: number };
		creatorTone: { number: number };
		menuSavedOn: { day: number; hour: number };
		fordPace: { speed: string };
		fordSeed: { seed: string };
		ferryRations: { food: number; day: number };
		ferryCartRations: { food: number; day: number };
		ferryReputation: { standing: string };
		fordQueued: { count: number };
		fordUnread: { count: number };
		fordUnitIdentity: { name: string; faction: string };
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

/** `names` replaces fixed messages such as a squad member's name with the player's own words. */
export function createTranslator(
	preferences: readonly string[],
	names: Partial<Record<FixedMessage, string>> = {},
) {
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
			const parameters: Record<string, string | number> = args[0] ?? {};
			if (isEventMessage(key)) return formatEvent(locale, key, parameters);
			const named = names[key as FixedMessage];
			if (named !== undefined) return named;
			return catalogs[locale][key as FixedMessage].replace(
				/\{(\w+)\}/g,
				(placeholder, name: string) => {
					return String(parameters[name] ?? placeholder);
				},
			);
		},
	};
}

export type Translator = ReturnType<typeof createTranslator>;
