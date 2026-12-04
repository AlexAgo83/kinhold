import type { CombatSnapshot } from "../sim/combat";
import type { CombatEvent } from "../sim/combat-types";

type Unit = CombatSnapshot["fighters"][number];
type Hit = Extract<CombatEvent, { type: "hit" }>;

export function combatField(
	canvas: HTMLCanvasElement,
	label: (id: number) => string,
) {
	canvas.width = 880;
	canvas.height = 480;
	const context = canvas.getContext("2d");
	const terrain = document.createElement("canvas");
	terrain.width = canvas.width;
	terrain.height = canvas.height;
	const ground = terrain.getContext("2d");
	if (!context || !ground) return () => {};
	const ctx = context;
	let previous: Pick<CombatSnapshot, "width" | "height" | "rise"> | undefined;

	function line(
		x: number,
		y: number,
		toX: number,
		toY: number,
		color: string,
		width: number,
	) {
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(toX, toY);
		ctx.strokeStyle = color;
		ctx.lineWidth = width;
		ctx.stroke();
	}

	function ellipse(
		x: number,
		y: number,
		rx: number,
		ry: number,
		color: string,
	) {
		ctx.beginPath();
		ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
		ctx.fillStyle = color;
		ctx.fill();
	}

	function unit(
		fighter: Unit,
		scene: CombatSnapshot,
		x: number,
		y: number,
		hit?: Hit,
	) {
		const { side, phase, facing, morale, id } = fighter;
		const stance = scene.groups[side].stance;
		const color = side === "company" ? "#a5d9c4" : "#fbc087";
		const subdued = phase === "down" || morale === "yield";
		const forward = facing.x || (side === "company" ? 1 : -1);
		const pose =
			{ aggressive: 7, hold: 0, guard: -4, skirmish: -8 }[stance] * forward;
		ctx.save();
		ctx.globalAlpha = subdued ? 0.62 : 1;
		ellipse(x, y + 9, 15, 7, "#253e36");
		ellipse(x, y + 8, 12, 5, color);
		if (scene.groups.company.focus === id && !subdued) {
			ctx.beginPath();
			ctx.arc(x, y - 11, 23, 0, Math.PI * 2);
			ctx.strokeStyle = "#fff1c9";
			ctx.lineWidth = 2;
			ctx.stroke();
		}
		if (morale === "yield") {
			line(x, y + 4, x + forward * 5, y - 5, color, 8);
			ellipse(x + forward * 7, y - 8, 4, 4, "#fff1d2");
		} else if (subdued) {
			line(x - 9, y + 2, x + 7, y + 2, color, 8);
			ellipse(x - 11, y + 2, 4, 4, "#fff1d2");
		} else {
			const low = phase === "stagger" ? 8 : 0;
			line(x, y + 4, x + pose, y - 16 + low, "#1c342d", 14);
			line(x, y + 1, x + pose, y - 16 + low, color, 9);
			ellipse(x + pose, y - 22 + low, 5, 5, "#fff1d2");
			if (fighter.hand === "woodenHook") {
				const tip = x + pose + 11 * forward;
				line(x + pose, y - 10 + low, tip, y - 5 + low, "#d4a36a", 4);
				line(tip, y - 5 + low, tip, y - 12 + low, "#d4a36a", 3);
			} else if (!fighter.disarmed) {
				const reach = { spear: 22, hatchet: 15, cudgel: 13, sling: 9 }[
					fighter.weapon
				];
				const lift = phase === "windUp" ? -20 : phase === "strike" ? 1 : -9;
				line(
					x + pose,
					y - 10 + low,
					x + pose + reach * forward,
					y + lift,
					"#fff1d2",
					3,
				);
			}
			if (phase === "windUp") {
				const target = scene.fighters.find(
					(other) => other.id === fighter.target,
				);
				if (target) {
					const angle = Math.atan2(target.y - fighter.y, target.x - fighter.x);
					ctx.beginPath();
					ctx.arc(x, y - 6, 27, angle - 0.7, angle + 0.7);
					ctx.strokeStyle = "#ffe4a0";
					ctx.lineWidth = 3;
					ctx.stroke();
				}
			}
			if (morale === "shaken" || morale === "breaking" || morale === "rout") {
				const flee = morale !== "shaken";
				line(x - 7, y - 33, x + 7, y - 33, "#ffe4a0", 3);
				if (flee) {
					line(x - 7 * forward, y - 33, x - 2 * forward, y - 38, "#ffe4a0", 3);
					line(x - 7 * forward, y - 33, x - 2 * forward, y - 28, "#ffe4a0", 3);
				}
			}
		}
		if (hit?.target === id) {
			const offset = {
				head: [pose, -22],
				torso: [0, -11],
				weaponArm: [8 * forward, -12],
				offArm: [-8 * forward, -12],
				leftLeg: [-4, 1],
				rightLeg: [4, 1],
			}[hit.limb];
			const [dx = 0, dy = 0] = offset;
			const mark = { cut: "#fda88f", blunt: "#f8dea0", pierce: "#d8d0ff" }[
				hit.damage
			];
			ellipse(x + dx, y + dy, 6, 6, mark);
		}
		ctx.font = "600 16px system-ui";
		ctx.textAlign = "center";
		ctx.fillStyle = "#fff7e2";
		ctx.fillText(label(id), x, y + 25);
		ctx.restore();
	}

	return (scene: CombatSnapshot, hit?: Hit) => {
		const cell = canvas.width / scene.width;
		const { width, height, rise } = scene;
		if (
			!previous ||
			previous.width !== width ||
			previous.height !== height ||
			previous.rise !== rise
		) {
			ground.fillStyle = "#354e3e";
			ground.fillRect(0, 0, terrain.width, terrain.height);
			ground.fillStyle = "#5b7050";
			for (const { x, y } of rise)
				ground.fillRect(x * cell, y * cell, cell, cell);
			ground.fillStyle = "#bdbb862a";
			for (let x = 0; x < width; x++) {
				for (let y = 0; y < height; y++) {
					ground.beginPath();
					ground.arc((x + 0.5) * cell, (y + 0.5) * cell, 1, 0, Math.PI * 2);
					ground.fill();
				}
			}
			previous = { width, height, rise };
		}
		ctx.drawImage(terrain, 0, 0);
		if (scene.camp) {
			const x = (scene.camp.x + 0.5) * cell;
			const y = (scene.camp.y + 0.5) * cell;
			ctx.fillStyle = "#735640";
			ctx.fillRect(x - cell / 2, y - cell, cell, cell * 2);
			line(x - cell / 2, y - cell, x + cell / 2, y + cell, "#d4a36a", 3);
			line(x - cell / 2, y + cell, x + cell / 2, y - cell, "#d4a36a", 3);
		}
		for (const fighter of [...scene.fighters].sort((a, b) => a.y - b.y)) {
			unit(
				fighter,
				scene,
				(fighter.x + 0.5) * cell,
				(fighter.y + 0.5) * cell,
				hit,
			);
		}
	};
}
