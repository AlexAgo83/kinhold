import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { fordMaterial } from "./ford-pawns";

/** A fitting sample for figures whose model has no exported hat. */
export function addStudioHat(root: TransformNode, height: number) {
	const nodes = root.getChildTransformNodes();
	const head = nodes.find(({ name }) => name === "head");
	if (!head || nodes.some(({ name }) => name === "prop-hat")) return;
	const scene = root.getScene();
	const hat = new TransformNode("prop-hat", scene);
	hat.parent = head;
	hat.position.set(0, height * 0.082, -height * 0.012);

	const felt = fordMaterial(scene, "studio-hat-felt", "#6b4935");
	const bandMaterial = fordMaterial(scene, "studio-hat-band", "#3d3027");
	hat.onDisposeObservable.addOnce(() => {
		felt.dispose();
		bandMaterial.dispose();
	});
	const brim = CreateCylinder(
		"studio-hat-brim",
		{
			diameter: height * 0.235,
			height: height * 0.009,
			tessellation: 32,
		},
		scene,
	);
	const crown = CreateCylinder(
		"studio-hat-crown",
		{
			diameterBottom: height * 0.148,
			diameterTop: height * 0.128,
			height: height * 0.058,
			tessellation: 32,
		},
		scene,
	);
	const band = CreateCylinder(
		"studio-hat-band",
		{
			diameterBottom: height * 0.15,
			diameterTop: height * 0.148,
			height: height * 0.012,
			tessellation: 32,
		},
		scene,
	);
	crown.position.y = height * 0.03;
	band.position.y = height * 0.01;
	brim.material = crown.material = felt;
	band.material = bandMaterial;
	for (const part of [brim, crown, band]) {
		part.parent = hat;
		part.scaling.x = 0.86;
		part.isPickable = false;
	}
}
