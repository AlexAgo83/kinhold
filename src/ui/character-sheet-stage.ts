import type { Translator } from "./catalogs/format-message";
import type { Character } from "./character-creator";
import type { Preview } from "./character-creator-families";
import type { SheetProfile } from "./character-sheet-model";
import { partLabels } from "./character-sheet-profile";
import { element } from "./dom";
import "./character-sheet-stage.css";

type Part = SheetProfile["health"][number]["part"];
// The figure's bone each body part's wound tag is pinned to (L is the character's left).
const bones: Record<Part, string> = {
	head: "head",
	torso: "spine_02",
	belly: "spine",
	leftArm: "forearm.L",
	rightArm: "forearm.R",
	leftLeg: "shin.L",
	rightLeg: "shin.R",
};
// Mind-state glyphs: a triangle when hurt, a diamond when critical, never colour alone.
const glyphs = { hurt: "▲", critical: "◆" } as const;
// Room kept between a tag and the stage's edge, in CSS pixels.
const edge = 4;
const clamp = (value: number, low: number, high: number) =>
	Math.min(Math.max(value, low), Math.max(low, high));

/** The model preview's controls the stage uses; the app layer supplies the renderer. */
type StagePreview = {
	frame(mode: "body"): void;
	hour(hour: number): void;
	show(
		id: `${Character["body"]}-average-outfit`,
	): Promise<{ drawn: Promise<boolean>; animations: string[] } | undefined>;
	proportions(values: Character["proportions"]): void;
	wear(...style: Parameters<Preview["wear"]>): void;
	colour(...tones: Parameters<Preview["colour"]>): void;
	play(name: string, holdPose?: boolean): void;
	anchors(names: readonly string[]): ({ x: number; y: number } | undefined)[];
	turn(): number;
	dispose(): void;
};
export type StageRenderer = {
	create(canvas: HTMLCanvasElement): Promise<StagePreview>;
	/** Reduced motion or low quality holds the idle pose, so the figure only redraws while it turns. */
	still: boolean;
};

/**
 * The live character for the sheet: the scene's model, garments, head and hair in a small preview
 * of its own, turned by dragging, with a tag pinned to each wounded body part. The preview's engine
 * exists only while the sheet is open.
 */
export function sheetStage(
	{ formatMessage: msg }: Translator,
	look: Character | null,
	renderer?: StageRenderer,
) {
	const root = element("div", "kf-sheet-stage");
	const canvas = element("canvas", "kf-sheet-stage__view");
	canvas.tabIndex = 0;
	canvas.setAttribute("aria-label", msg("sheetStage"));
	const tags = element("div", "kf-sheet-stage__tags");
	root.append(
		canvas,
		tags,
		element("p", "kf-sheet-stage__hint", msg("sheetTurnHint")),
	);
	let preview: StagePreview | undefined;
	let wounds: { part: Part; tag: HTMLElement }[] = [];
	let worn: string[] = [];
	let frame = 0;
	let closed = false;
	let placed = "";

	function place() {
		frame = requestAnimationFrame(place);
		if (!preview) return;
		const points = preview.anchors(wounds.map(({ part }) => bones[part]));
		const turn = preview.turn().toFixed(3);
		// Write to the page only when the figure moved: a write every frame forces a layout every frame.
		const key = `${turn} ${points.map((point) => (point ? `${Math.round(point.x)},${Math.round(point.y)}` : "-")).join(" ")}`;
		if (key === placed) return;
		placed = key;
		// Keep each centred tag inside the stage, so a part near the edge never cuts its text.
		const width = root.clientWidth;
		const height = root.clientHeight;
		const sizes = wounds.map(({ tag }) => [tag.offsetWidth, tag.offsetHeight]);
		for (const [index, { tag }] of wounds.entries()) {
			const point = points[index];
			tag.hidden = !point;
			if (!point) continue;
			const [w = 0, h = 0] = sizes[index] ?? [];
			const x = clamp(point.x, w / 2 + edge, width - w / 2 - edge);
			const y = clamp(point.y, h / 2 + edge, height - h / 2 - edge);
			tag.style.translate = `${x}px ${y}px`;
		}
		canvas.dataset.turn = turn;
	}

	async function start() {
		if (!look || !renderer || preview) return;
		const view = await renderer.create(canvas);
		if (closed) return view.dispose();
		preview = view;
		view.frame("body");
		view.hour(14);
		// Closing the sheet mid-load disposes the scene under the loader: that rejection is expected.
		const parts = await view
			.show(`${look.body}-average-outfit`)
			.catch((error: unknown) => {
				if (!closed) throw error;
			});
		if (closed || !parts) return;
		view.proportions(look.proportions);
		view.wear(worn, look.head, look.hair, look.beard, look.face);
		view.colour(look.skin ?? 1, look.hairColour, look.eyeColour);
		const idle = look.idle ?? "Idle";
		view.play(parts.animations.includes(idle) ? idle : "Idle", renderer.still);
		await parts.drawn;
		place();
	}

	return {
		root,
		start,
		/** Dresses the figure in what is equipped now. */
		dress(garments: string[]) {
			worn = garments;
			canvas.dataset.worn = garments.join(" ");
			if (look)
				preview?.wear(garments, look.head, look.hair, look.beard, look.face);
		},
		/** One tag per wounded part, with its glyph, colour and text. */
		wounds(profile: SheetProfile) {
			wounds = profile.health.flatMap(({ part, value, band }) => {
				if (band === "healthy") return [];
				const tag = element("p", "kf-sheet-stage__tag");
				tag.dataset.health = band;
				tag.append(
					element("span", "kf-sheet-stage__glyph", glyphs[band]),
					msg("sheetWoundTag", {
						part: msg(partLabels[part]),
						value: Math.round((100 * value) / profile.maxCondition),
					}),
				);
				return [{ part, tag }];
			});
			placed = "";
			tags.replaceChildren(...wounds.map(({ tag }) => tag));
		},
		dispose() {
			closed = true;
			cancelAnimationFrame(frame);
			preview?.dispose();
			preview = undefined;
		},
	};
}
