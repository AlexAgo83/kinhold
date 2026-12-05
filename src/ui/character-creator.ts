import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element, icon, path } from "./dom";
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
const garments = ["tunic", "trousers", "boots"] as const;

/** The player's first character, as the creator saves it for the game to read. */
export type Character = {
	name: string;
	body: "woman" | "man";
	proportions: Proportions;
	head?: string;
	hair?: string;
	beard?: string;
	worn: string[];
	/** Indices into the renderer's skin and hair tone tables. */
	skin?: number;
	hairTone?: number;
	/** The standing pose the character holds when doing nothing. */
	idle?: string;
};

type Preview = {
	show(id: "woman-average-outfit" | "man-average-outfit"): Promise<
		| {
				heads: string[];
				hairs: string[];
				beards: string[];
				garments: string[];
				animations: string[];
		  }
		| undefined
	>;
	play(name: string | undefined): void;
	proportions(values: Proportions): void;
	wear(worn: string[], head?: string, hair?: string, beard?: string): void;
	colour(skin: number, hair: number): void;
};
// Swatch colours shown for the renderer's six skin and six hair tones.
const skinSwatches = [
	"#f1d4bd",
	"#e2b89a",
	"#c99a78",
	"#a97a58",
	"#7f573e",
	"#563a2a",
];
const hairSwatches = [
	"#1d1a18",
	"#3b2a20",
	"#5a3d2a",
	"#8a4a26",
	"#c9a46a",
	"#a8a39c",
];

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
		return value && typeof value.name === "string" ? value : undefined;
	} catch {
		return undefined;
	}
}

const sliderNames: Record<(typeof proportionKeys)[number], PlainMessage> = {
	build: "creatorBuild",
	height: "creatorHeight",
	legs: "creatorLegs",
	arms: "creatorArms",
	shoulders: "creatorShoulders",
	head: "creatorHead",
};
const garmentNames: Record<(typeof garments)[number], PlainMessage> = {
	tunic: "creatorTunic",
	trousers: "creatorTrousers",
	boots: "creatorBoots",
};

/**
 * First-character creator: name, body, proportions, face, hair, beard and starting clothes, with
 * the figure turning in a live preview. `onStart` receives the saved character.
 */
export function mountCharacterCreator(
	translator: Translator,
	createPreview: (canvas: HTMLCanvasElement) => Preview,
	onStart: (character: Character) => void,
	onReady?: () => void,
) {
	const { formatMessage } = translator;
	const msg = (key: PlainMessage) => formatMessage(key);
	const character: Character = savedCharacter() ?? {
		name: "Varn",
		body: "man",
		proportions: {
			build: 0,
			height: 1,
			legs: 1,
			arms: 1,
			shoulders: 1,
			head: 1,
		},
		worn: [...garments],
	};
	const root = element("main", "kf-creator");
	const form = element("form", "kf-creator__form kf-paper");
	form.append(element("h1", "", msg("creatorTitle")));
	const canvas = element("canvas", "kf-creator__view");
	canvas.setAttribute("aria-label", msg("creatorPreview"));
	root.append(form, canvas);
	document.body.append(root);
	const preview = createPreview(canvas);

	const row = (label: PlainMessage, control: HTMLElement) => {
		const node = element("label", "kf-creator__row");
		node.append(element("span", "", msg(label)), control);
		return node;
	};
	const name = element("input");
	name.required = true;
	name.maxLength = 24;
	name.value = character.name;
	name.autocomplete = "off";
	form.append(row("creatorName", name));

	const body = element("fieldset", "kf-creator__choice");
	body.append(element("legend", "", msg("creatorBody")));
	for (const [value, label] of [
		["woman", "creatorWoman"],
		["man", "creatorMan"],
	] as const) {
		const option = element("label");
		const radio = element("input");
		radio.type = "radio";
		radio.name = "body";
		radio.value = value;
		radio.checked = character.body === value;
		radio.addEventListener("change", () => {
			character.body = value;
			void load();
		});
		option.append(radio, element("span", "", msg(label)));
		body.append(option);
	}
	form.append(body);

	const shape = element("fieldset");
	shape.append(element("legend", "", msg("creatorShape")));
	for (const key of proportionKeys) {
		const input = element("input");
		input.type = "range";
		const build = key === "build";
		input.min = build
			? "-1"
			: key === "height"
				? "0.9"
				: key === "shoulders"
					? "0.8"
					: "0.85";
		input.max = build
			? "1"
			: key === "height"
				? "1.1"
				: key === "shoulders"
					? "1.25"
					: "1.15";
		input.step = "0.01";
		input.value = String(character.proportions[key]);
		input.addEventListener("input", () => {
			character.proportions[key] = Number(input.value);
			preview.proportions(character.proportions);
		});
		shape.append(row(sliderNames[key], input));
	}
	form.append(shape);

	const looks = element("fieldset");
	looks.append(element("legend", "", msg("creatorLooks")));
	const pickers = (["head", "hair", "beard"] as const).map((part) => {
		const select = element("select");
		select.addEventListener("change", () => {
			character[part] = select.value || undefined;
			dress();
		});
		const node = row(
			part === "head"
				? "creatorFace"
				: part === "hair"
					? "creatorHair"
					: "creatorBeard",
			select,
		);
		looks.append(node);
		return { part, select, node };
	});
	for (const [part, label, swatches] of [
		["skin", "creatorSkin", skinSwatches],
		["hairTone", "creatorHairColour", hairSwatches],
	] as const) {
		const group = element("div", "kf-creator__swatches");
		group.setAttribute("role", "radiogroup");
		group.setAttribute("aria-label", msg(label));
		const current = character[part] ?? (part === "skin" ? 1 : 2);
		swatches.forEach((colour, index) => {
			const swatch = element("input", "kf-creator__swatch");
			swatch.type = "radio";
			swatch.name = part;
			swatch.checked = index === current;
			swatch.style.background = colour;
			swatch.setAttribute(
				"aria-label",
				formatMessage("creatorTone", { number: index + 1 }),
			);
			swatch.addEventListener("change", () => {
				character[part] = index;
				tint();
			});
			group.append(swatch);
		});
		const row = element("div", "kf-creator__row");
		row.append(element("span", "", msg(label)), group);
		looks.append(row);
	}
	const clothes = element("div", "kf-creator__clothes");
	for (const garment of garments) {
		const box = element("input");
		box.type = "checkbox";
		box.checked = character.worn.includes(garment);
		box.addEventListener("change", () => {
			character.worn = garments.filter((g) =>
				g === garment ? box.checked : character.worn.includes(g),
			);
			dress();
		});
		const label = element("label");
		label.append(box, element("span", "", msg(garmentNames[garment])));
		clothes.append(label);
	}
	looks.append(clothes);
	form.append(looks);

	// Cycle the standing poses with the buttons or the left and right arrows.
	let idles: IdlePose[] = ["Idle"];
	const pose = element("div", "kf-creator__row kf-creator__pose");
	pose.setAttribute("role", "group");
	pose.setAttribute("aria-label", msg("creatorIdle"));
	const previous = element("button", "kf-btn");
	const next = element("button", "kf-btn");
	previous.append(icon(12, path("M8 2 4 6l4 4")));
	next.append(icon(12, path("M4 2l4 4-4 4")));
	const poseName = element("output", "kf-creator__pose-name");
	poseName.setAttribute("aria-live", "polite");
	for (const [button, label] of [
		[previous, "creatorIdlePrevious"],
		[next, "creatorIdleNext"],
	] as const) {
		button.type = "button";
		button.setAttribute("aria-label", msg(label));
		button.addEventListener("click", () => cycle(button === next ? 1 : -1));
	}
	const stepper = element("div", "kf-creator__stepper");
	stepper.append(previous, poseName, next);
	pose.append(element("span", "", msg("creatorIdle")), stepper);
	form.insertBefore(pose, looks);
	function showIdle() {
		const current = idles.find((name) => name === character.idle) ?? "Idle";
		poseName.textContent = msg(idleNames[current]);
		preview.play(current);
	}
	function cycle(step: number) {
		const at = idles.indexOf(character.idle as IdlePose);
		character.idle =
			idles[(Math.max(at, 0) + step + idles.length) % idles.length];
		showIdle();
	}
	root.addEventListener("keydown", (event) => {
		if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
		// Text fields, sliders, lists and radio groups use the arrows themselves.
		if (
			event.target instanceof HTMLElement &&
			event.target.closest("input, select, textarea")
		)
			return;
		event.preventDefault();
		cycle(event.key === "ArrowRight" ? 1 : -1);
	});

	const actions = element("div", "kf-creator__actions");
	const back = element("a", "kf-btn", msg("creatorBack"));
	back.href = "/";
	const start = element(
		"button",
		"kf-btn kf-btn--primary",
		msg("creatorStart"),
	);
	start.type = "submit";
	actions.append(back, start);
	form.append(actions);
	form.addEventListener("submit", (event) => {
		event.preventDefault();
		character.name = name.value.trim();
		if (!character.name) return;
		try {
			localStorage.setItem(characterKey, JSON.stringify(character));
		} catch {
			// The game still starts with this character for the session.
		}
		onStart(character);
	});

	function tint() {
		preview.colour(character.skin ?? 1, character.hairTone ?? 2);
	}
	function dress() {
		preview.wear(
			character.worn,
			character.head,
			character.hair,
			character.beard,
		);
	}
	async function load() {
		const parts = await preview.show(`${character.body}-average-outfit`);
		if (!parts) return;
		const offered = {
			head: parts.heads,
			hair: parts.hairs,
			beard: parts.beards,
		};
		for (const { part, select, node } of pickers) {
			const list = offered[part];
			// A head or hairstyle is always worn; a beard may be left off.
			const choices = part === "beard" ? ["", ...list] : list;
			select.replaceChildren(
				...choices.map((value, index) => {
					const option = element(
						"option",
						"",
						value
							? formatMessage("creatorStyle", {
									number: part === "beard" ? index : index + 1,
								})
							: msg("creatorNone"),
					);
					option.value = value;
					return option;
				}),
			);
			const current = character[part];
			character[part] =
				current && list.includes(current)
					? current
					: part === "beard"
						? undefined
						: list[0];
			select.value = character[part] ?? "";
			node.hidden = list.length === 0;
		}
		preview.proportions(character.proportions);
		dress();
		tint();
		idles = idlePoses.filter((name) => parts.animations.includes(name));
		if (!idles.length) idles = ["Idle"];
		showIdle();
		onReady?.();
	}
	void load();
	name.focus();
	return root;
}
