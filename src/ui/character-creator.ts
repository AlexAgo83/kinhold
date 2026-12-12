import type { PlainMessage, Translator } from "./catalogs/format-message";
import { type SkinLayers, withColours } from "./character-colours";
import { creatorFamilies, type Preview } from "./character-creator-families";
import { creatorMembers } from "./character-creator-members";
import { creatorPreviewPane } from "./character-creator-preview";
import type { FaceSettings } from "./character-face";
import type { SheetIdentity } from "./character-sheet-model";
import {
	distinctNames,
	drawName,
	generateCompanions,
	saveCompany,
	storedCompany,
} from "./companions";
import { element } from "./dom";
import { isMotionReduced, onMotionChange } from "./motion";
import { loadSettings } from "./settings";
import { settingButton, stepper } from "./settings-stepper";
import "./design-system";
import "./character-creator.css";

const proportionKeys = [
	"build",
	"height",
	"legs",
	"arms",
	"shoulders",
	"head",
] as const;
type Proportions = Record<(typeof proportionKeys)[number], number>;

/** The player's first character, as the creator saves it for the game to read. */
export type Character = Partial<SheetIdentity> & {
	name: string;
	body: "woman" | "man";
	proportions: Proportions;
	head?: string;
	hair?: string;
	beard?: string;
	/** The face sliders, -1 to 1; a missing one is the face as modelled. */
	face?: FaceSettings;
	worn: string[];
	/** A recruit keeps the figure drawn for the raider it was: face, hair and build come from this seed. */
	seed?: number;
	/** `#rrggbb` skin, hair and iris colours, as made without one, and the skin layers. */
	skinColour?: string;
	hairColour?: string;
	eyeColour?: string;
	skinLayers?: SkinLayers;
	/** The standing pose the character holds when doing nothing. */
	idle?: string;
};

// The standing poses the figure models carry, plain standing first.
const idleNames = {
	Idle: "creatorIdleStanding",
	FoldArms: "creatorIdleFoldArms",
	Talk: "creatorIdleTalk",
	HoldLantern: "creatorIdleLantern",
	Drink: "creatorIdleDrink",
	Crouch: "creatorIdleCrouch",
	ShakeHead: "creatorIdleShakeHead",
	Nod: "creatorIdleNod",
} satisfies Record<string, PlainMessage>;
type IdlePose = keyof typeof idleNames;
const idlePoses = Object.keys(idleNames) as IdlePose[];

const characterKey = "kinfall.character";

export function savedCharacter(): Character | undefined {
	try {
		const value = JSON.parse(localStorage.getItem(characterKey) ?? "null");
		return value && typeof value.name === "string"
			? withColours(value)
			: undefined;
	} catch {
		return undefined;
	}
}

/** Edits the player's first character and passes it to the game when submitted. */
export function mountCharacterCreator(
	translator: Translator,
	createPreview: (canvas: HTMLCanvasElement) => Preview,
	onStart: (character: Character) => void,
	onReady?: () => void,
	beforeLeave?: () => void,
) {
	const { formatMessage: msg } = translator;
	const stored = storedCompany();
	const latest = stored?.members[0] ?? savedCharacter();
	const character: Character = latest
		? structuredClone(latest)
		: {
				name: msg("varn"),
				body: "man",
				proportions: {
					build: 0,
					height: 1,
					legs: 1,
					arms: 1,
					shoulders: 1,
					head: 1,
				},
				worn: [],
			};
	// The group: the player's character, edited in place, and the two companions drawn from the game's seed.
	let seed = stored?.seed ?? Math.floor(Math.random() * 2 ** 32);
	const members: Character[] = [
		character,
		...(stored?.members.slice(1).map((member) => structuredClone(member)) ??
			generateCompanions(seed, [character.name])),
	];
	let active = 0;
	const root = element("main", "kf-creator");
	root.setAttribute("aria-label", msg("creatorTitle"));
	const form = element("form", "kf-creator__form");
	root.append(form);
	document.body.append(root);
	const pane = creatorPreviewPane(translator, form, createPreview);
	const preview = pane.preview;
	const families = creatorFamilies(translator, character, preview, load);
	const group = creatorMembers(translator, members, choose, reroll);
	pane.root.append(group.root);
	// The group tabs and the companion button show only when a new game starts with three.
	const withCompanions = loadSettings(translator.locale).startWithThree;
	group.root.hidden = !withCompanions;
	group.again.hidden = !withCompanions;
	const identity = element("section", "kf-creator__identity kf-paper");
	const details = element("div", "kf-creator__details");

	const name = element("input");
	name.required = true;
	name.maxLength = 24;
	name.value = character.name;
	name.autocomplete = "off";
	name.addEventListener("input", () => {
		character.name = name.value;
		// A companion who now shares the leader's name is drawn another.
		if (active === 0) distinctNames(members);
		group.update(active);
	});
	const nameRow = element("label", "kf-creator__name");
	nameRow.append(element("span", "", msg("creatorName")), name);

	const idles: [IdlePose, string][] = [["Idle", msg(idleNames.Idle)]];
	type PreviewGait = "idle" | "Walk" | "Run";
	let previewGait: PreviewGait = "idle";
	const movementOptions: [PreviewGait, string][] = [
		["idle", msg("creatorIdleStanding")],
	];
	const movement = stepper(
		translator,
		"creatorMovement",
		movementOptions,
		() => previewGait,
		(value) => {
			previewGait = value;
			showIdle();
		},
	);
	const idle = stepper(
		translator,
		"creatorIdle",
		idles,
		() =>
			idles.find(([pose]) => pose === character.idle)?.[0] ??
			idles[0]?.[0] ??
			"Idle",
		(value) => {
			character.idle = value;
			previewGait = "idle";
			showIdle();
		},
		undefined,
		{ previous: "creatorIdlePrevious", next: "creatorIdleNext" },
	);
	function showIdle() {
		idle.update();
		movement.update();
		preview.play(
			previewGait === "idle"
				? (idles.find(([pose]) => pose === character.idle)?.[0] ??
						idles[0]?.[0])
				: previewGait,
			isMotionReduced(),
		);
	}

	let beforeRandom: Character | undefined;
	const undo = settingButton(msg("creatorUndo"), () => {
		if (beforeRandom) {
			restore(beforeRandom);
			random.focus();
		}
	});
	undo.disabled = true;
	const random = settingButton(msg("creatorRandom"), () => {
		if (loading) return;
		beforeRandom = structuredClone(character);
		undo.disabled = false;
		// A random character is a new person: a name the rest of the group does not carry.
		character.name = drawName(
			members.filter((member) => member !== character).map(({ name }) => name),
		);
		name.value = character.name;
		group.update(active);
		if (Math.random() < 0.5) {
			character.body = character.body === "man" ? "woman" : "man";
			void load(true);
		} else {
			families.randomize();
		}
	});
	const edits = element("div", "kf-creator__edits");
	edits.append(random, undo);

	details.append(nameRow, idle.root, movement.root, edits);
	details.append(
		element("p", "kf-creator__note", msg("creatorGroupNote")),
		group.again,
	);

	const actions = element("div", "kf-creator__actions");
	const start = element(
		"button",
		"kf-btn kf-btn--primary",
		msg("creatorStart"),
	);
	start.type = "submit";
	const back = element("a", "", msg("creatorBack"));
	back.href = "/";
	actions.append(start, back);
	identity.append(details, actions);
	form.append(families.rail, families.panel, pane.root, identity);

	form.addEventListener("submit", (event) => {
		event.preventDefault();
		const trimmed = name.value.trim();
		if (!trimmed || loading) return;
		character.name = trimmed;
		// The creator offers no outfit: a new group starts unclothed, whatever an older creator saved.
		for (const member of members) {
			member.name = member.name.trim() || msg("varn");
			member.worn = [];
		}
		distinctNames(members);
		saveCompany({ seed, members });
		onStart(character === members[0] ? character : (members[0] ?? character));
	});
	root.addEventListener("keydown", (event) => {
		if (event.key === "Escape") {
			beforeLeave?.();
			location.href = back.href;
		}
	});

	// A tab chosen while a figure loads is opened as soon as it is ready.
	let queued: number | undefined;
	function choose(index: number) {
		if (!members[index]) return;
		if (loading) {
			queued = index;
			return;
		}
		if (index === active) return;
		// The working copy goes back into its slot; the next member is loaded into it.
		members[active] = structuredClone(character);
		active = index;
		restore(members[index]);
		members[index] = character;
		group.update(active);
		group.focus(index);
	}
	function reroll() {
		if (loading) return;
		choose(0);
		seed = Math.floor(Math.random() * 2 ** 32);
		const [first, second] = generateCompanions(seed, [character.name]);
		if (first && second) members.splice(1, 2, first, second);
		group.update(active);
	}

	function restore(preset: Character) {
		previewGait = "idle";
		const bodyChanged = preset.body !== character.body;
		Object.assign(character, {
			origin: undefined,
			trade: undefined,
			head: undefined,
			hair: undefined,
			beard: undefined,
			skinColour: undefined,
			hairColour: undefined,
			eyeColour: undefined,
			skinLayers: undefined,
			idle: undefined,
			...structuredClone(preset),
		});
		name.value = character.name;
		beforeRandom = undefined;
		undo.disabled = true;
		if (bodyChanged || loading) {
			void load();
		} else {
			families.apply();
			showIdle();
		}
	}

	let loading = true;
	let request = 0;
	async function load(randomize = false) {
		const pending = ++request;
		loading = true;
		random.setAttribute("aria-disabled", "true");
		start.disabled = true;
		const parts = await preview.show(`${character.body}-average-outfit`);
		if (!parts || pending !== request) return;
		loading = false;
		families.offer(parts, randomize);
		random.removeAttribute("aria-disabled");
		start.disabled = false;
		const available = idlePoses.filter((pose) =>
			parts.animations.includes(pose),
		);
		idles.splice(
			0,
			idles.length,
			...(available.length ? available : (["Idle"] as const)).map(
				(pose): [IdlePose, string] => [pose, msg(idleNames[pose])],
			),
		);
		movementOptions.splice(1);
		if (parts.animations.includes("Walk"))
			movementOptions.push(["Walk", msg("creatorMovementWalk")]);
		if (parts.animations.includes("Run"))
			movementOptions.push(["Run", msg("creatorMovementRun")]);
		if (!movementOptions.some(([value]) => value === previewGait))
			previewGait = "idle";
		showIdle();
		onReady?.();
		if (queued !== undefined) {
			const next = queued;
			queued = undefined;
			choose(next);
		}
	}
	onMotionChange(showIdle);
	group.update(active);
	name.focus({ preventScroll: true });
	void load();
	return root;
}
