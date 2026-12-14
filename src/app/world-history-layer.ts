import {
	advanceFields,
	createFieldState,
	type FieldKind,
	type FieldState,
	fieldCell,
	fieldKinds,
	fieldSide,
	levelAt,
	type ResourceFields,
	resourceFields,
	seasonOf,
	stepsPerYear,
	takeFrom,
	targetAt,
	yearOf,
} from "../sim/world/resource-fields";
import { planMinX, planMinY } from "../sim/world/world-plan";
import type { PlainMessage, Translator } from "../ui/catalogs/format-message";
import { element } from "../ui/dom";
import { settingButton } from "../ui/settings-stepper";
import { studioSegments } from "../ui/studio-controls";
import { campsPanel } from "./world-history-camps";
import { peoplePanel } from "./world-history-people";
import { toPixels, type View } from "./world-map";

/**
 * The History layer of the Studio's World tab (docs/design/world-history.md): the resource fields of the world
 * over the years 0 to 1000, one step per season, with a year slider, play and pause, and a hunting-pressure test.
 * Later slices of the history add their layers (people, camps, ruins, factions) over the same slider.
 */

type Message = PlainMessage;

const colours: Record<FieldKind, readonly [number, number, number]> = {
	game: [205, 105, 40],
	berries: [170, 40, 90],
	herbs: [60, 150, 70],
	water: [50, 120, 200],
	wood: [90, 70, 30],
	stone: [120, 120, 130],
};
const speeds = [1, 10, 50] as const;
const years = 1000;

export function historyLayer(translator: Translator, redraw: () => void) {
	const msg = (key: Message) => translator.formatMessage(key);
	const number = new Intl.NumberFormat(translator.locale, {
		maximumFractionDigits: 0,
	});
	const root = element("div", "kf-world__history");
	let seed = 0;
	let fields: ResourceFields | undefined;
	let state: FieldState | undefined;
	let kind: FieldKind = "game";
	let year = 0;
	let season = 0;
	let hunters = false;
	let focus: number | undefined;
	let speed: (typeof speeds)[number] = 10;
	let timer: ReturnType<typeof setInterval> | undefined;
	let active = false;
	// What the replayed state stands for, so a repaint on the same step costs nothing.
	let replayed = {
		step: -1,
		hunters: false,
		focus: -1,
		kind: "game" as FieldKind,
	};
	let surface: HTMLCanvasElement | undefined;
	let surfaceKey = "";
	let maxima: Partial<Record<FieldKind, number>> = {};
	// The cell the pointer last read, kept so the reading follows the slider.
	let lastCell: number | undefined;

	const reading = element("p", "kf-world__note");
	const people = peoplePanel(translator);
	const camps = campsPanel(translator, redraw, () => fields);
	const slider = element("input");
	slider.type = "range";
	slider.min = "0";
	slider.max = String(years);
	slider.value = "0";
	slider.setAttribute("aria-label", msg("historyYear"));
	const yearOutput = element("output");
	const play = settingButton(msg("historyPlay"), () => {
		if (timer) stop();
		else start();
	});

	const kinds = studioSegments<FieldKind>(
		translator,
		"historyField",
		fieldKinds.map((id) => [id, msg(`historyField_${id}` as Message)]),
		kind,
		(value) => {
			kind = value;
			redraw();
		},
	);
	const seasons = studioSegments<number>(
		translator,
		"historySeason",
		[0, 1, 2, 3].map((id) => [id, msg(`historySeason_${id}` as Message)]),
		season,
		(value) => {
			season = value;
			redraw();
		},
	);
	const speedChoice = studioSegments<(typeof speeds)[number]>(
		translator,
		"historySpeed",
		speeds.map((value) => [value, `×${value}`]),
		speed,
		(value) => {
			speed = value;
		},
	);
	const huntToggle = settingButton(msg("historyHunters"), () => {
		hunters = !hunters;
		huntToggle.setAttribute("aria-pressed", String(hunters));
		redraw();
	});
	huntToggle.setAttribute("aria-pressed", "false");

	slider.addEventListener("input", () => {
		year = Number(slider.value);
		redraw();
	});

	function start() {
		if (timer) return;
		play.textContent = msg("historyPause");
		timer = setInterval(() => {
			year += speed / 10;
			if (year >= years) {
				year = years;
				stop();
			}
			slider.value = String(Math.floor(year));
			redraw();
		}, 100);
	}
	function stop() {
		if (timer) clearInterval(timer);
		timer = undefined;
		play.textContent = msg("historyPlay");
	}

	root.append(
		element("h4", "", msg("worldLayerHistory")),
		element("p", "kf-world__note", msg("historyNote")),
		kinds.root,
		slider,
		yearOutput,
		seasons.root,
		play,
		speedChoice.root,
		huntToggle,
		element("p", "kf-world__note", msg("historyHint")),
		reading,
		camps.root,
		people.root,
	);
	root.hidden = true;

	function targetStep() {
		return Math.floor(year) * stepsPerYear + season;
	}

	/** The cells the test hunters lean on: the chosen one and its eight neighbours. */
	function pressure(current: FieldState) {
		if (!hunters || focus === undefined || kind === "water") return;
		const centre = current.fields.capacity[kind][focus] as number;
		const column = focus % fieldSide;
		const row = Math.floor(focus / fieldSide);
		for (let dy = -1; dy <= 1; dy++)
			for (let dx = -1; dx <= 1; dx++) {
				const x = column + dx;
				const y = row + dy;
				if (x < 0 || y < 0 || x >= fieldSide || y >= fieldSide) continue;
				takeFrom(
					current,
					kind,
					y * fieldSide + x,
					dx === 0 && dy === 0 ? centre / 3 : centre / 24,
				);
			}
	}

	function replay() {
		if (!fields) return;
		const goal = targetStep();
		const same =
			replayed.hunters === hunters &&
			replayed.focus === (focus ?? -1) &&
			replayed.kind === kind;
		if (!state || !same || state.step > goal) state = createFieldState(fields);
		// Advance to the step before the goal in whole steps, then show the season of the goal itself.
		while (state.step < goal) {
			pressure(state);
			advanceFields(state);
		}
		replayed = { step: goal, hunters, focus: focus ?? -1, kind };
	}

	function ensureFields() {
		if (fields && fields.seed === seed) return;
		fields = resourceFields(seed);
		state = undefined;
		surface = undefined;
		surfaceKey = "";
		maxima = {};
	}

	function showReading() {
		if (lastCell === undefined || !state || !fields) {
			reading.textContent = "";
			return;
		}
		const cell = lastCell;
		const capacity = fields.capacity[kind][cell] as number;
		reading.textContent = `${msg("historyReadCell")} ${cell % fieldSide}, ${Math.floor(cell / fieldSide)} · ${msg("historyReadLevel")} ${number.format(levelAt(state, kind, cell))} / ${number.format(targetAt(state, kind, cell))} · ${msg("historyReadCapacity")} ${number.format(capacity)}`;
	}

	function maximum(which: FieldKind) {
		const known = maxima[which];
		if (known !== undefined) return known;
		let best = 1;
		for (const value of (fields as ResourceFields).capacity[which])
			if (value > best) best = value;
		maxima[which] = best;
		return best;
	}

	function image() {
		if (!fields || !state) return undefined;
		const key = `${seed}:${kind}:${state.step}:${hunters}:${focus}`;
		if (surface && key === surfaceKey) return surface;
		surface ??= element("canvas");
		surface.width = fieldSide;
		surface.height = fieldSide;
		const context = surface.getContext("2d");
		if (!context) return undefined;
		const data = context.createImageData(fieldSide, fieldSide);
		const [red, green, blue] = colours[kind];
		const top = maximum(kind);
		for (let row = 0; row < fieldSide; row++)
			for (let column = 0; column < fieldSide; column++) {
				const cell = row * fieldSide + column;
				const capacity = fields.capacity[kind][cell] as number;
				const at = ((fieldSide - 1 - row) * fieldSide + column) * 4;
				if (capacity === 0) continue;
				const level = levelAt(state, kind, cell) / top;
				data.data[at] = red;
				data.data[at + 1] = green;
				data.data[at + 2] = blue;
				// An empty cell of a living place stays faintly outlined, a full one is dense.
				data.data[at + 3] = 28 + Math.round(210 * Math.min(1, level));
			}
		context.putImageData(data, 0, 0);
		surfaceKey = key;
		return surface;
	}

	return {
		root,
		/** Shown only while the History layer is selected. */
		setActive(on: boolean) {
			active = on;
			root.hidden = !on;
			if (!on) stop();
		},
		isActive: () => active,
		/** The cell of a point of the plan, or undefined outside it. */
		cellOf(x: number, y: number) {
			const column = Math.floor((x - planMinX) / fieldCell);
			const row = Math.floor((y - planMinY) / fieldCell);
			if (column < 0 || row < 0 || column >= fieldSide || row >= fieldSide)
				return undefined;
			return row * fieldSide + column;
		},
		choose(x: number, y: number) {
			focus = this.cellOf(x, y);
			redraw();
		},
		paint(
			context: CanvasRenderingContext2D,
			view: View,
			worldSeed: number,
			dusk = false,
		) {
			if (!active) return;
			if (seed !== worldSeed) seed = worldSeed;
			ensureFields();
			replay();
			showReading();
			camps.update(seed, targetStep());
			people.update(seed, targetStep());
			yearOutput.textContent = `${msg("historyYear")} ${number.format(Math.floor(year))} · ${msg(`historySeason_${seasonOf(targetStep())}` as Message)}`;
			const picture = image();
			if (!picture) return;
			const side = fieldSide * fieldCell * view.scale;
			const corner = toPixels(view, planMinX, planMinY + fieldSide * fieldCell);
			context.save();
			// A wash over the relief, so the field reads on any ground colour.
			context.fillStyle = dusk
				? "rgba(21,26,38,0.55)"
				: "rgba(233,223,198,0.6)";
			context.fillRect(corner.px, corner.py, side, side);
			context.imageSmoothingEnabled = false;
			context.drawImage(picture, corner.px, corner.py, side, side);
			const marks = camps.marks();
			const at = (cell: number) =>
				toPixels(
					view,
					planMinX + ((cell % fieldSide) + 0.5) * fieldCell,
					planMinY + (Math.floor(cell / fieldSide) + 0.5) * fieldCell,
				);
			// Territories first (faction view), then lines, ruins and the camps themselves.
			for (const camp of marks.camps)
				if (camp.territory) {
					const place = at(camp.cell);
					context.globalAlpha = 0.22;
					context.fillStyle = camp.colour;
					context.beginPath();
					context.arc(
						place.px,
						place.py,
						(3 + Math.sqrt(camp.size) * 0.7) * fieldCell * view.scale,
						0,
						Math.PI * 2,
					);
					context.fill();
					context.globalAlpha = 1;
				}
			for (const [list, colour, width] of [
				[marks.tributes, "#6b4e16", 1.5],
				[marks.wars, "#b3261e", 2],
				[marks.raids, "#222222", 1],
			] as const) {
				context.strokeStyle = colour;
				context.lineWidth = width;
				for (const [from, to] of list) {
					const a = at(from);
					const b = at(to);
					context.beginPath();
					context.moveTo(a.px, a.py);
					context.lineTo(b.px, b.py);
					context.stroke();
				}
			}
			context.strokeStyle = "#4a4a4a";
			context.lineWidth = 2;
			for (const cell of marks.ruins) {
				const ruin = at(cell);
				context.beginPath();
				context.moveTo(ruin.px - 3, ruin.py - 3);
				context.lineTo(ruin.px + 3, ruin.py + 3);
				context.moveTo(ruin.px + 3, ruin.py - 3);
				context.lineTo(ruin.px - 3, ruin.py + 3);
				context.stroke();
			}
			context.lineWidth = 1;
			context.strokeStyle = "#2a2118";
			for (const camp of marks.camps) {
				const place = at(camp.cell);
				context.fillStyle = camp.colour;
				context.beginPath();
				context.arc(
					place.px,
					place.py,
					3 + Math.sqrt(camp.size),
					0,
					Math.PI * 2,
				);
				context.fill();
				context.stroke();
			}
			if (focus !== undefined) {
				const centre = toPixels(
					view,
					planMinX + ((focus % fieldSide) + 0.5) * fieldCell,
					planMinY + (Math.floor(focus / fieldSide) + 0.5) * fieldCell,
				);
				context.strokeStyle = "#ffffff";
				context.lineWidth = 2;
				context.strokeRect(centre.px - 6, centre.py - 6, 12, 12);
			}
			context.restore();
		},
		read(x: number, y: number) {
			lastCell = this.cellOf(x, y);
			showReading();
		},
		dataset() {
			return `${seed}:${kind}:${yearOf(targetStep())}:${seasonOf(targetStep())}`;
		},
	};
}
