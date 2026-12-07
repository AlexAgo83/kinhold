import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { swayWithWind } from "./flora-sway";

test("a material with the sway plugin can be cloned, and the clone is told its gusts again", () => {
	const scene = new Scene(new NullEngine());
	const material = new PBRMaterial("leaf", scene);
	swayWithWind([material], false);
	const clone = material.clone("leaf-copy");
	expect(clone).toBeTruthy();
	if (!clone) return;
	swayWithWind([clone], true);
	const plugin = clone.pluginManager?.getPlugin("FloraSway") as unknown as {
		gusts: boolean;
	};
	expect(plugin.gusts).toBe(true);
});
