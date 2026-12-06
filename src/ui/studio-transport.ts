import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element, icon, path } from "./dom";
import { settingButton } from "./settings-stepper";
import { studioSegments, studioStepper } from "./studio-controls";

export type StudioFrame = { frame: number; length: number; elapsed: number };

const clipNames: Record<string, PlainMessage> = {
	Idle: "modelsIdle",
	Walk: "modelsWalk",
	Run: "modelsRun",
	Strike: "modelsStrike",
	Stagger: "modelsStagger",
	Death: "modelsDeath",
	CarryWalk: "modelsCarryWalk",
	FoldArms: "creatorIdleFoldArms",
	Talk: "creatorIdleTalk",
	HoldLantern: "creatorIdleLantern",
	Drink: "creatorIdleDrink",
	Crouch: "creatorIdleCrouch",
	ShakeHead: "creatorIdleShakeHead",
	Nod: "creatorIdleNod",
	Sit: "modelsSit",
	KneelWork: "modelsKneelWork",
	HoldTorch: "modelsHoldTorch",
	Interact: "modelsInteract",
	PickUp: "modelsPickUp",
	Push: "modelsPush",
	Sprint: "modelsSprint",
	OpenChest: "modelsOpenChest",
	Harvest: "modelsHarvest",
	Plant: "modelsPlant",
	Water: "modelsWater",
	Knockback: "modelsKnockback",
	GetUp: "modelsGetUp",
	Block: "modelsBlock",
	Chop: "modelsChop",
	Sneak: "modelsSneak",
	Swim: "modelsSwim",
	Tread: "modelsTread",
};

const featured = [
	"Idle",
	"Walk",
	"Run",
	"FoldArms",
	"Talk",
	"HoldLantern",
	"Drink",
	"Crouch",
	"ShakeHead",
	"Nod",
];

export function studioTransport(
	translator: Translator,
	canvas: HTMLCanvasElement,
	getPreview: () => {
		play(name: string | undefined): void;
		speed(ratio: number): void;
		step(): void;
	},
	reduced: boolean,
) {
	const { formatMessage: msg, locale } = translator;
	const root = element("div", "kf-models__transport kf-paper");
	const clips = element("div", "kf-models__clips");
	const playback = element("div", "kf-models__playback");
	const timeline = element("div", "kf-models__timeline");
	const progress = element("progress");
	progress.setAttribute("aria-label", msg("modelsTimeline"));
	const time = element("span");
	const duration = element("span");
	timeline.append(progress, time, duration);
	let speed = 1;
	let playing = !reduced;
	let clipButtons: HTMLButtonElement[] = [];

	function setPlaying(value: boolean) {
		playing = value;
		getPreview().speed(playing && animation.current ? speed : 0);
		const label = msg(
			playing && animation.current ? "modelsPause" : "modelsPlay",
		);
		play.setAttribute("aria-label", label);
		play.title = label;
		play.replaceChildren(
			icon(
				24,
				path(
					playing && animation.current ? "M9 6v12m6-12v12" : "M8 5l11 7-11 7z",
				),
			),
		);
	}

	const animation = studioStepper(translator, "modelsAnimation", (name) => {
		getPreview().play(name || undefined);
		setPlaying(playing);
		for (const button of clipButtons) {
			button.setAttribute("aria-pressed", String(button.dataset.clip === name));
		}
	});
	const play = settingButton("", () => setPlaying(!playing));
	const step = settingButton("", () => {
		setPlaying(false);
		getPreview().step();
	});
	step.title = msg("modelsStep");
	step.setAttribute("aria-label", step.title);
	step.append(icon(24, path("M7 6l7 6-7 6m10-12v12")));
	const speeds = studioSegments<number>(
		translator,
		"modelsSpeed",
		[
			[0.25, msg("modelsQuarterSpeed")],
			[0.5, msg("modelsHalfSpeed")],
			[1, msg("modelsNormalSpeed")],
		],
		speed,
		(ratio) => {
			speed = ratio;
			setPlaying(playing);
		},
	);

	playback.append(play, step);
	root.append(animation.root, playback, timeline, speeds.root);
	const format = new Intl.NumberFormat(locale, {
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	});
	function frame(state: StudioFrame | undefined) {
		const elapsed = Math.min(state?.elapsed ?? 0, state?.length ?? 0);
		const length = state?.length ?? 0;
		progress.max = length || 1;
		progress.value = elapsed;
		timeline.style.setProperty(
			"--playhead",
			`${length ? (100 * elapsed) / length : 0}%`,
		);
		const current = msg("modelsSeconds", { value: format.format(elapsed) });
		if (time.textContent !== current) time.textContent = current;
		const end = msg("modelsSeconds", { value: format.format(length) });
		if (duration.textContent !== end) duration.textContent = end;
		if (state) canvas.dataset.frame = String(state.frame);
		else delete canvas.dataset.frame;
	}
	frame(undefined);

	return {
		root,
		clips,
		frame,
		pause: () => setPlaying(false),
		show(names: readonly string[]) {
			const ordered = [
				...featured.filter((name) => names.includes(name)),
				...names.filter((name) => !featured.includes(name)),
			];
			const choices = [
				["", msg("modelsStill")] as const,
				...ordered.map(
					(name, index) =>
						[
							name,
							Object.hasOwn(clipNames, name)
								? msg(clipNames[name] as PlainMessage)
								: msg("modelsUnnamedClip", { index: index + 1 }),
						] as const,
				),
			];
			clipButtons = choices.map(([name, text]) => {
				const button = settingButton(text, () => animation.select(name));
				button.dataset.clip = name;
				return button;
			});
			clips.replaceChildren(
				...(names.length
					? clipButtons
					: [element("p", "", msg("modelsNoAnimations"))]),
			);
			play.disabled = step.disabled = !names.length;
			for (const button of speeds.buttons) button.disabled = !names.length;
			const initial = names.includes("Idle") ? "Idle" : (names[0] ?? "");
			animation.options(choices, initial);
			animation.select(initial);
			frame(undefined);
		},
	};
}
