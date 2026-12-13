import en from "./en.json";
import french from "./fr.json";

type FixedMessage = keyof typeof en;
type Message = FixedMessage;
type ExtraFrenchKey = Exclude<keyof typeof french, FixedMessage>;
const fr: Record<FixedMessage, string> & Record<ExtraFrenchKey, never> = french;
const catalogs = { en, fr };
type Locale = keyof typeof catalogs;
type MessageParameters = {
	sheetIdentity: { age: number; origin: string; trade: string };
	pauseSaved: { age: string };
	pauseWhere: { day: number; hour: number };
	sheetWound: { part: string; days: number };
	sheetWoundOneDay: { part: string; days: number };
	sheetLastUse: { effect: string; practice: string };
	sheetLevelRise: { name: string; statistic: string; level: number };
	hudEventRested: { name: string };
	cardRecruit: { loyalty: number };
	hudEventRecruitJoined: { name: string };
	residentNameAndRole: { name: string; role: string };
	residentCampStock: { wood: number; food: number };
	residentSummary: {
		doing: string;
		warmth: string;
		hunger: number;
		fatigue: number;
		morale: number;
	};
	hudEventPlaceVisited: { place: string };
	hudEventRefusesOrder: { name: string };
	hudEventBroke: { name: string };
	hudEventRallied: { name: string };
	hudEventStarving: { name: string };
	hudEventDied: { name: string };
	hudEventCampRole: { name: string; role: string };
	hudEventCampDutyRelieved: { name: string };
	hudEventCampHuntEscaped: { name: string };
	hudEventCampHuntReturned: { name: string; rations: number };
	hudEventBitten: { name: string; part: string; lost: number };
	hudEventAbsorbed: { name: string; part: string; lost: number };
	hudEventDogSlain: { name: string };
	hudEventFallen: { name: string };
	hudEventRisen: { name: string };
	hudEventHelpedUp: { helper: string; name: string };
	hudEventDisarmed: { name: string; item: string };
	hudEventTreated: { healer: string; patient: string };
	hudEventTreatBroken: { name: string };
	gameOverBody: { day: number };
	sheetLoad: { weight: string; limit: string };
	sheetCardSize: { width: number; height: number; weight: string };
	sheetNearby: { count: number };
	sheetPickUp: { item: string };
	sheetWoundTag: { part: string; value: number };
	healthWhole: { value: number };
	healthWorst: { part: string; value: number };
	sheetPercent: { value: number };
	sheetSlotItem: { slot: string; item: string };
	hudFrameSummary: { median: string; p95: string };
	hudCpuGpu: { cpu: string; gpu: string };
	hudMilliseconds: { value: string };
	hudEventHour: { hour: number };
	journalDay: { day: number };
	hudKeyHint: { label: string; key: string };
	worldMapExploredShare: { percent: string };
	worldMapHere: { biome: string };
	worldMapDistance: { state: string; distance: string };
	worldMapKm: { value: string };
	worldMapMetres: { value: string };
	worldMapHint: { key: string };
	rosterLabel: { count: number };
	rosterNext: { count: number };
	rosterMore: { count: number };
	cardSelected: { activity: string };
	cardSelectedFeminine: { activity: string };
	cardSelectedMany: { activity: string; count: number };
	cardIdle: { activity: string };
	lootLoad: { weight: string; limit: string };
	hudEventTook: { item: string };
	hudEventPackFull: { item: string };
	hudEventDropped: { item: string };
	sheetMenuLabel: { item: string };
	combatMarker: { id: string };
	failureDay: { day: string };
	combatChance: { chance: string };
	combatBreakForecast: { count: string; limb: string };
	modelsTriangles: { count: string };
	modelsOneAnimation: { count: string };
	objectItems: { count: string };
	modelsAnimationCount: { count: string };
	modelsRowMetrics: { geometry: string; animations: string };
	modelsOverBudget: { count: string };
	modelsCrowdBudget: { count: string };
	modelsMegabytes: { value: string };
	modelsSeconds: { value: string };
	modelsUnnamedClip: { index: number };
	modelsSource: { author: string };
	version: { version: string };
	creatorChoiceCount: { index: number; total: number };
	creatorStyle: { number: number };
	creatorTone: { number: number };
	menuSavedOn: { day: number; hour: number };
	menuSaveActions: { name: string };
	menuSaveDeleteAsk: { name: string };
	menuPlayMinutes: { minutes: number };
	menuPlayHours: { hours: number; minutes: string };
	menuPlayedFor: { time: string };
	menuMembers: { count: number };
	menuSavedWhen: { date: string };
	menuSortBy: { order: string };
	menuRowMoment: { moment: string; place: string };
	menuLoadSummary: { count: string; order: string };
	menuSavedGames: { count: number };
	menuContinueNote: { name: string; day: number; hour: number; place: string };
	menuSaveCount: { count: number };
	settingsPrevious: { label: string };
	settingsBinding: { label: string; value: string };
	settingsPlaylistCount: { total: number; enabled: number };
	settingsPlaylistGroupCount: { total: number; enabled: number };
	settingsPlaylistCurrent: { title: string };
	settingsPlaylistPreviewLabel: { action: string; title: string };
	settingsNext: { label: string };
	fordPace: { speed: string };
	fordSeed: { seed: string };
	ferryCartRations: { food: number; day: number };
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
