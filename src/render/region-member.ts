import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { FieldEvent, fieldOrders } from "../sim/field-orders";
import type { MapPoint } from "../sim/point";
import type { CombatCue } from "./combat-poses";
import { bodyOnScreen, type Project, selectionRing } from "./field-picking";
import { turnToward } from "./figure-facing";
import {
	type ChosenLook,
	fordMaterial,
	type fordPawnModels,
} from "./ford-pawns";
import { joinCrowd, partFigure } from "./member-spread";

type Ground = {
	height(x: number, z: number): number;
	surface(x: number, z: number): number;
	depth(x: number, z: number): number;
	walkable(x: number, z: number): boolean;
};

/** One member of the company in the region: where the simulation puts it, and the figure drawn there. */
export function regionMember(
	scene: Scene,
	makePawn: ReturnType<typeof fordPawnModels>,
	index: number,
	look: ChosenLook | undefined,
	start: MapPoint,
	heading: number,
	orders: ReturnType<typeof fieldOrders>,
	ground: Ground,
	/** Draws the figure (face, hair, build) where no look was chosen: a recruit keeps the raider it was. */
	seed = index + 1,
) {
	const player = new TransformNode(`member-${index}`, scene);
	player.position.set(start.x, ground.height(start.x, start.y), start.y);
	player.rotation.y = heading;
	// Interpolate the displayed model between the movement simulation's ticks.
	// Animation follows the distance this model actually moves on screen.
	const figure = new TransformNode(`member-${index}-figure`, scene);
	figure.position.copyFrom(player.position);
	figure.rotation.y = player.rotation.y;
	const pawn = makePawn("company", figure, seed, look);
	const crowd = joinCrowd(scene, figure);
	const ring = selectionRing(scene, figure);
	ring.material = fordMaterial(scene, "selected", "#f7e5b3", false);
	ring.setEnabled(false);
	let pose = "idle";
	/** A combat pose held for a while (a swing, a block, a blow taken) or until cleared (down). */
	let cue: { pose: CombatCue; left: number } | undefined;
	/** The heading a fight holds the member to, until their next step. */
	let aim: number | undefined;
	const position = () => ({ x: player.position.x, y: player.position.z });
	return {
		orders,
		player,
		figure,
		pawn,
		ring,
		position,
		placement: () => ({ position: position(), heading: player.rotation.y }),
		/** Where the member is on screen: a point over the belly for labels and box selection, and the body to pick. */
		// shortcut: a member down on the ground is still picked standing; lay the capsule down if that misleads.
		marker: (project: Project) => ({
			// The figure as drawn, not the order's point: the figure eases after it and steps aside in a crowd.
			...project(figure.position.add(new Vector3(0, 0.92, 0))),
			body: bodyOnScreen(
				scene,
				project,
				figure.position,
				figure.rotation.y,
				"man",
			),
		}),
		get pose() {
			return pose;
		},
		/** Whether the member lies on the ground. */
		down: () => pose === "down",
		/**
		 * Plays a combat pose for `ms` milliseconds (forever when infinite); no pose clears it, and a member
		 * cleared from the ground gets up first. A swing plays to its end: only a fall cuts it short.
		 */
		/** Holds the member facing `heading` (toward the hostile they strike) on their next step, walking or not. */
		face(heading: number) {
			aim = heading;
		},
		cue(next?: CombatCue, ms = 800) {
			if (!next)
				cue = cue?.pose === "down" ? { pose: "rise", left: 1500 } : undefined;
			else if (
				!cue ||
				next === "down" ||
				!(cue.pose === "strike" || cue.pose === "stab" || cue.pose === "punch")
			)
				cue = { pose: next, left: ms };
		},
		/** Advances orders and cue timers on the simulation clock. */
		advance(
			elapsed: number,
			event: (event: FieldEvent, point: MapPoint) => void,
		) {
			const { goals } = orders;
			// Getting down and up runs on the game clock too, standing in place.
			if (elapsed > 0 && (goals.length || orders.rising || orders.settling)) {
				const next = orders.advance(
					elapsed,
					position(),
					ground.walkable,
					event,
					ground.depth,
				);
				if (next.heading !== undefined) player.rotation.y = next.heading;
				const { x, y } = next.point;
				player.position.x = x;
				player.position.z = y;
			}
			if (aim !== undefined) player.rotation.y = aim;
			aim = undefined;
			if (cue) {
				cue.left -= elapsed;
				if (cue.left <= 0) cue = undefined;
			}
		},
		/** Puts the member on a point at once, dropping any walk: the developer's teleport. */
		place(point: MapPoint) {
			player.position.x = point.x;
			player.position.z = point.y;
			player.position.y = ground.height(point.x, point.y);
			figure.position.copyFrom(player.position);
			orders.add(point, "move", false);
		},
		/** Moves and animates the figure once per draw. */
		paint(elapsed: number, reduced: boolean) {
			const { goals } = orders;
			const priorX = figure.position.x;
			const priorZ = figure.position.z;
			// The terrain streams in after the member is made, and a loaded game places them early: keep the body on the ground it stands on so picking and the marker follow.
			player.position.y = ground.height(player.position.x, player.position.z);
			const task = orders.task;
			const weight = reduced ? 1 : 1 - Math.exp(-Math.max(0, elapsed) / 32);
			figure.position.x += (player.position.x - priorX) * weight;
			figure.position.z += (player.position.z - priorZ) * weight;
			// Two members sent to one spot (a fight, a formation squeezed by the ground) stand side by side.
			partFigure(figure, crowd);
			const { x, z } = figure.position;
			const afloat = orders.afloat(ground.depth(x, z));
			// The swim clips are made around the water line: their origin goes on the surface.
			figure.position.y = afloat ? ground.surface(x, z) : ground.height(x, z);
			figure.rotation.y = turnToward(
				figure.rotation.y,
				player.rotation.y,
				elapsed,
				reduced,
			);
			const distance = Math.hypot(x - priorX, z - priorZ);
			const rest = orders.restPose;
			const settling = orders.settling;
			const rising = orders.rising;
			pose = orders.down
				? "down"
				: rising
					? rising === "lie"
						? "rise"
						: "sitUp"
					: settling
						? settling === "sit"
							? "sitDown"
							: "lieDown"
						: afloat
							? goals.length
								? "swim"
								: "tread"
							: goals.length
								? orders.gait
								: (rest ??
									(task === "working" || task === "gathering"
										? "work"
										: "idle"));
			if (cue && (!goals.length || cue.pose === "down")) pose = cue.pose;
			pawn.pose(
				pose as Parameters<typeof pawn.pose>[0],
				elapsed,
				reduced,
				distance,
			);
		},
	};
}
