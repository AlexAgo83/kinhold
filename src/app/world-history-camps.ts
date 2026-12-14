import {
	campsAt,
	createRegion,
	type Region,
	ruinsOf,
	stepRegion,
	tierOf,
} from "../sim/history/camp";
import {
	fieldSide,
	resourceFields,
	stepsPerYear,
} from "../sim/world/resource-fields";
import type { PlainMessage, Translator } from "../ui/catalogs/format-message";
import { element } from "../ui/dom";

/**
 * The camps layer of the Studio's History view (slice 3 of docs/design/world-history.md): a region near the centre of the
 * map is lived through in slices while the page stays responsive, and its map shows the camps (a disc a camp, sized
 * by its people, coloured by its tier), the ties between a camp and the one it split from, and the ruins.
 */

type Message = PlainMessage;
const years = 1000;
const side = 280;
const area = { column: 60, row: 108, size: 41 };
const tierColour = { camp: "#c9a24a", hamlet: "#d9742e", village: "#a8301e" };
/** Steps run per slice of work, so the page can paint between slices. */
const slice = 100;

export function campsPanel(translator: Translator, redraw: () => void) {
	const msg = (key: Message) => translator.formatMessage(key);
	const root = element("div", "kf-world__camps");
	const map = element("canvas", "kf-world__chart");
	map.width = side;
	map.height = side;
	map.style.height = "auto";
	map.setAttribute("role", "img");
	map.setAttribute("aria-label", msg("historyCampsMap"));
	const summary = element("p", "kf-world__note");
	const legend = element("p", "kf-world__note");
	for (const tier of ["camp", "hamlet", "village"] as const) {
		const dot = element("span", "", "● ");
		dot.style.color = tierColour[tier];
		legend.append(dot, `${msg(`historyTier_${tier}` as Message)} · `);
	}
	legend.append(`✕ ${msg("historyRuins")} · ┄ ${msg("historyTie")}`);
	root.append(element("h4", "", msg("historyCamps")), map, summary, legend);
	let seed = -1;
	let region: Region | undefined;
	let background: HTMLCanvasElement | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let step = 0;

	function build(forSeed: number) {
		seed = forSeed;
		if (timer) clearTimeout(timer);
		const fields = resourceFields(seed, area);
		region = createRegion(seed, fields, area, years);
		background = undefined;
		const run = () => {
			if (!region || region.step >= years * stepsPerYear) return;
			for (let i = 0; i < slice && region.step < years * stepsPerYear; i++)
				stepRegion(region, area);
			redraw();
			timer = setTimeout(run, 0);
		};
		timer = setTimeout(run, 0);
	}

	const centre = (cell: number) => {
		const cell2 = side / area.size;
		return {
			x: ((cell % fieldSide) - area.column + 0.5) * cell2,
			y: (Math.floor(cell / fieldSide) - area.row + 0.5) * cell2,
		};
	};

	function ground() {
		if (background || !region) return background;
		background = element("canvas");
		background.width = side;
		background.height = side;
		const context = background.getContext("2d");
		if (!context) return background;
		const size = side / area.size;
		const { capacity } = region.fields;
		for (let y = 0; y < area.size; y++)
			for (let x = 0; x < area.size; x++) {
				const cell = (area.row + y) * fieldSide + area.column + x;
				const water = capacity.water[cell] as number;
				const game = capacity.game[cell] as number;
				if (water >= 3000) context.fillStyle = "#6fa0c8";
				else if (game === 0) context.fillStyle = "#c9c2b0";
				else
					context.fillStyle = `rgba(106, 143, 58, ${0.15 + Math.min(1, game / 1800) * 0.55})`;
				context.fillRect(x * size, y * size, size + 0.5, size + 0.5);
			}
		return background;
	}

	function draw() {
		const context = map.getContext("2d");
		if (!context || !region) return;
		const shown = Math.min(step, region.step);
		context.clearRect(0, 0, side, side);
		const base = ground();
		if (base) context.drawImage(base, 0, 0);
		const camps = campsAt(region, shown);
		context.strokeStyle = "#5a4a30";
		context.setLineDash([3, 3]);
		for (const camp of camps) {
			if (camp.parent < 0) continue;
			const from = centre(camp.cell);
			const to = centre(
				(region.camps[camp.parent]?.cell ?? camp.cell) as number,
			);
			context.beginPath();
			context.moveTo(from.x, from.y);
			context.lineTo(to.x, to.y);
			context.stroke();
		}
		context.setLineDash([]);
		const ruins = ruinsOf(region).filter((ruin) => ruin.endStep <= shown);
		context.strokeStyle = "#4a4a4a";
		context.lineWidth = 2;
		for (const ruin of ruins) {
			const at = centre(ruin.cell);
			context.beginPath();
			context.moveTo(at.x - 4, at.y - 4);
			context.lineTo(at.x + 4, at.y + 4);
			context.moveTo(at.x + 4, at.y - 4);
			context.lineTo(at.x - 4, at.y + 4);
			context.stroke();
		}
		context.lineWidth = 1;
		let people = 0;
		for (const camp of camps) {
			people += camp.size;
			const at = centre(camp.cell);
			context.fillStyle = tierColour[tierOf(camp.size)];
			context.strokeStyle = "#2a2118";
			context.beginPath();
			context.arc(at.x, at.y, 2.5 + Math.sqrt(camp.size) * 0.9, 0, Math.PI * 2);
			context.fill();
			context.stroke();
		}
		const computed = Math.floor(region.step / stepsPerYear);
		summary.textContent = `${msg("historyCamps")} ${camps.length} · ${msg("historyInhabitants")} ${people} · ${msg("historyRuins")} ${ruins.length}${computed < years ? ` · ${msg("historyComputed")} ${computed}` : ""}`;
		map.dataset.camps = `${camps.length}:${people}:${ruins.length}:${computed}`;
	}

	return {
		root,
		update(forSeed: number, forStep: number) {
			if (seed !== forSeed) build(forSeed);
			step = forStep;
			draw();
		},
	};
}
