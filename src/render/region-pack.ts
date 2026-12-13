import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { Dog } from "../sim/pack";
import { bodyAt } from "./body-shapes";
import { type CombatCue, hop, strikeCue } from "./combat-poses";
import { bodyOnScreen, type Project, selectionRing } from "./field-picking";
import { fordMaterial, type fordPawnModels } from "./ford-pawns";
import { crowdOf } from "./member-spread";
import { regionBlood } from "./region-blood";
import { swimmerHeight, swimPose, swimSink, type Water } from "./swimmers";

const mange = Color3.FromHexString("#6b5238");

/** The ditchdog pack on the field: wolf models tinted mangy brown, one per dog, following the pack's state. */
export function regionPack(
	canvas: HTMLCanvasElement,
	scene: Scene,
	makePawn: ReturnType<typeof fordPawnModels>,
	height: (x: number, y: number) => number,
	/** Deep water: a hostile or a deer in it swims at the surface (see `swimmers.ts`). */
	water?: Water,
) {
	const bodies: {
		node: TransformNode;
		pawn: ReturnType<typeof makePawn>;
		seed?: number;
		deer?: boolean;
		/** The garments a raider was last dressed in, as one string, so it is dressed again only when they change. */
		dressed?: string;
		/** A blow met (a stagger, a block, a dodge) held over the dog's own state for a while. */
		cue?: { pose: CombatCue; left: number };
		/** Milliseconds since the dog last moved: the simulation steps in bursts, so a walker keeps walking between them. */
		still?: number;
	}[] = [];
	const blood = regionBlood(scene, height);
	let last = 0;
	let current: readonly Dog[] = [];
	// The hostile under inspection wears a ring like a selected member's, in a warning red.
	// It hangs on its own node, which follows the dog, so a dog's body can be replaced under it.
	const anchor = new TransformNode("inspected", scene);
	const ring = selectionRing(scene, anchor);
	ring.material = fordMaterial(scene, "inspected", "#d9573b", false);
	ring.setEnabled(false);
	function add(index: number, seed?: number, deer = false) {
		const node = new TransformNode(`ditchdog-${index}`, scene);
		if (deer) {
			bodies[index] = {
				node,
				pawn: makePawn("deer", node, 7000 + index),
				deer,
			};
			return;
		}
		if (seed !== undefined) {
			// A raider is a man drawn from the seed (face, hair, skin), dressed in what it wears.
			bodies[index] = { node, pawn: makePawn("raider", node, seed), seed };
			return;
		}
		const pawn = makePawn("wolf", node, 7000 + index);
		for (const mesh of node.getChildMeshes()) {
			if (!(mesh instanceof Mesh) || !mesh.material) continue;
			const tinted = mesh.material.clone(`${mesh.material.name}-mange`);
			if (tinted && "albedoColor" in tinted)
				(tinted as { albedoColor: Color3 }).albedoColor = mange;
			else if (tinted && "diffuseColor" in tinted)
				(tinted as { diffuseColor: Color3 }).diffuseColor = mange;
			if (tinted) mesh.material = tinted;
		}
		bodies[index] = { node, pawn };
	}
	/** A hostile's head on screen and its body as drawn, where its model stands along its heading; none once dead or gone. */
	const outline = (project: Project, dog: Dog, index: number) => {
		const body = bodies[index];
		const at =
			body?.node.position ?? new Vector3(dog.x, height(dog.x, dog.y), dog.y);
		return {
			// Over the body as drawn: a lunge or a leap moves it off the pack's point.
			...project(at.add(new Vector3(0, 1.1, 0))),
			body:
				dog.state === "dead" || dog.state === "gone"
					? undefined
					: bodyOnScreen(
							scene,
							project,
							at,
							dog.heading,
							dog.kind === "deer"
								? "deer"
								: dog.seed === undefined
									? "wolf"
									: "man",
						),
		};
	};
	return {
		blood,
		/** Places the dogs and plays the clip of their state; `elapsed` is game milliseconds. */
		/** Where each hostile is on screen, in pack order: its head, for labels, and its body, to pick it. */
		markers: (project: Project) =>
			current.map((dog, index) => outline(project, dog, index)),
		/** The living hostile under a screen point, the nearest when several overlap, or -1; `slack` in pixels. */
		at: (project: Project, point: { x: number; y: number }, slack: number) =>
			bodyAt(
				point,
				current.map((dog, index) => outline(project, dog, index).body),
				slack,
			),
		/** The meshes of one dog, for the hover outline. */
		meshes: (index: number) => bodies[index]?.node.getChildMeshes() ?? [],
		/** `inspected` is the hostile the player looks at, ringed until it is cleared. */
		sync(
			dogs: readonly Dog[],
			elapsed: number,
			reduced: boolean,
			inspected?: number,
			cues: readonly { dog: number; pose: CombatCue; ms: number }[] = [],
			/** Each raider's garments and carried blades, as the members' are named; none for a dog. */
			worn: readonly (readonly string[] | undefined)[] = [],
		) {
			current = dogs;
			// The dogs' states let the browser tests follow a fight, and the captures read what each raider wears.
			canvas.dataset.pack = JSON.stringify(dogs.map(({ state }) => state));
			canvas.dataset.packWorn = JSON.stringify(worn);
			const step = Math.max(0, elapsed - last);
			last = elapsed;
			for (const { dog, pose, ms } of cues) {
				const body = bodies[dog];
				if (body) body.cue = { pose, left: ms };
			}
			const poses: string[] = [];
			dogs.forEach((dog, index) => {
				const deer = dog.kind === "deer";
				const stale = (found = bodies[index]) =>
					!found || found.seed !== dog.seed || Boolean(found.deer) !== deer;
				if (stale()) {
					bodies[index]?.node.dispose();
					add(index, dog.seed, deer);
				}
				const body = bodies[index];
				if (!body) return;
				const garments = worn[index];
				const key = garments?.join(" ");
				if (garments && key !== body.dressed) {
					body.pawn.dress(new Set(garments));
					body.dressed = key;
				}
				body.node.setEnabled(dog.state !== "gone");
				const before = body.node.position.clone();
				const swim = swimmerHeight(
					dog.state === "dead" ? undefined : water,
					height,
					dog.x,
					dog.y,
					body.seed !== undefined
						? swimSink.figure
						: body.deer
							? swimSink.deer
							: swimSink.wolf,
				);
				body.node.position.set(dog.x, swim.y, dog.y);
				body.node.rotation.y = dog.heading;
				const moved = Math.hypot(
					body.node.position.x - before.x,
					body.node.position.z - before.z,
				);
				body.still = moved > 1e-4 ? 0 : (body.still ?? 0) + step;
				if (body.cue) body.cue.left -= step;
				if (!body.cue || body.cue.left <= 0 || dog.state === "dead")
					body.cue = undefined;
				// A wolf that dodges hops back off its feet and lands where it stood.
				if (body.cue?.pose === "dodge" && body.seed === undefined && !reduced) {
					const { back, up } = hop(body.cue.left);
					body.node.position.x -= Math.sin(dog.heading) * back;
					body.node.position.z -= Math.cos(dog.heading) * back;
					body.node.position.y += up;
				}
				const pose =
					dog.state === "dead"
						? "down"
						: swim.afloat && body.cue?.pose !== "stagger"
							? swimPose(moved > 1e-4 || (body.still ?? 0) < 500)
							: body.cue
								? body.cue.pose
								: dog.state === "bite"
									? strikeCue(
											dog.seed === undefined ? "bite" : (dog.weapon ?? "knife"),
										)
									: dog.circling
										? "walk"
										: dog.state === "graze"
											? "work"
											: dog.state === "chase" || dog.state === "flee"
												? "run"
												: dog.state === "roam" && (body.still ?? 0) < 500
													? "walk"
													: "idle";
				// A raider has its blade out while it hunts, and sheathes it when it is beaten or has run.
				if (dog.seed !== undefined)
					body.pawn.draw(
						"rightHand",
						dog.state === "chase" || dog.state === "bite",
					);
				// A swing held by the state alone, with no blow met, replays for as long as the hostile keeps fighting.
				body.pawn.pose(
					pose,
					step,
					reduced,
					moved,
					!body.cue && dog.state === "bite",
				);
				poses[index] = pose;
			});
			// The captures read which clip each hostile plays.
			canvas.dataset.packPoses = JSON.stringify(poses);
			// Where each hostile is drawn, for the captures that measure overlap on screen: a wolf by the bones
			// of its head and tail as the clip moves them, so a lunge or a turn shows.
			canvas.dataset.packBodies = JSON.stringify(
				dogs.map((dog, index) => {
					const node = bodies[index]?.node;
					const bone = (name: string) =>
						node
							?.getChildTransformNodes(false)
							.find((child) => child.name === name)
							?.getAbsolutePosition();
					const head = dog.seed === undefined ? bone("Head") : undefined;
					const tail = dog.seed === undefined ? bone("Tail1") : undefined;
					const ahead = (from: Vector3 | undefined, metres: number) =>
						from && {
							x: from.x + Math.sin(dog.heading) * metres,
							y: from.z + Math.cos(dog.heading) * metres,
						};
					// The joints as the clip leaves them: the captures check that the sum keeps changing while a hostile moves or fights.
					const pulse = node
						?.getChildTransformNodes(false)
						.reduce(
							(sum, child) =>
								sum +
								Math.round(
									(Math.abs(child.rotationQuaternion?.x ?? 0) +
										Math.abs(child.rotationQuaternion?.y ?? 0) +
										Math.abs(child.rotationQuaternion?.z ?? 0)) *
										1000,
								),
							0,
						);
					return {
						x: node?.position.x ?? dog.x,
						y: node?.position.z ?? dog.y,
						state: dog.state,
						pulse,
						// The snout is 0.3 m past the head joint, the haunches 0.25 m behind the tail's root.
						snout: ahead(head, 0.3),
						rump: ahead(tail, -0.25),
					};
				}),
			);
			canvas.dataset.crowd = JSON.stringify(
				crowdOf(scene).map(({ position }) => ({
					x: position.x,
					y: position.z,
				})),
			);
			const marked = inspected === undefined ? undefined : bodies[inspected];
			if (marked) anchor.position.copyFrom(marked.node.position);
			ring.setEnabled(Boolean(marked));
			if (inspected === undefined) delete canvas.dataset.inspected;
			else canvas.dataset.inspected = String(inspected);
		},
	};
}
