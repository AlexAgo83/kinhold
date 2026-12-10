import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { generatedModels } from "../src/render/model-manifest";
import { figureStyles } from "../src/ui/companions";
import { repositoryFiles } from "./repository-files.mjs";

test("requires a source and license for every asset", () => {
	const table = readFileSync("THIRD_PARTY.md", "utf8");
	const entries = new Set(
		[
			...table.matchAll(
				/^\|[ \t]+`(assets\/[^\x60]+)`[ \t]+\|[ \t]+https?:\/\/[^\s|]+[ \t]+\|[ \t]+[^\s|][^|\r\n]*[ \t]+\|$/gm,
			),
		].map((match) => match[1]),
	);
	const missing = repositoryFiles().filter(
		(path) => path.startsWith("assets/") && !entries.has(path),
	);
	expect(missing).toEqual([]);
});

test("lists every generated model", () => {
	// Models sit at the top of assets/ford; flora and ground textures in its folders have table rows only.
	expect(generatedModels.map(({ output }) => output).toSorted()).toEqual(
		repositoryFiles().filter((path) => /^assets\/ford\/[^/]+\.glb$/.test(path)),
	);
});

// One test per model: hashing both figures in one test exceeds the per-test budget.
test.each(generatedModels)(
	"verifies $id and its license",
	({ id, output, source, author, license, sha256 }) => {
		const table = readFileSync("THIRD_PARTY.md", "utf8");
		expect(output).toBe(`assets/ford/${id}.glb`);
		expect(new URL(source).protocol).toBe("https:");
		expect(author).toBeTruthy();
		// The figures are assembled from Quaternius packs released under CC0.
		expect(license).toBe("https://creativecommons.org/publicdomain/zero/1.0/");
		expect(
			createHash("sha256").update(readFileSync(output)).digest("hex"),
		).toBe(sha256);
		const row = table
			.split("\n")
			.find((line) => line.startsWith(`| \`${output}\` |`));
		expect(row).toContain(source);
		expect(row).toContain("CC0 1.0 Universal");
		expect(row).toContain(sha256);
	},
);

// The animals are used as made: only the dressed figures carry outfit pieces and fitted loops.
test.each(generatedModels.filter(({ id }) => id.endsWith("-outfit")))(
	"ships dense, closed loops and every outfit piece of $id",
	({ id, output }) => {
		const loops = [
			"Idle",
			"FoldArms",
			"Talk",
			"HoldLantern",
			"Drink",
			"Walk",
			"Run",
		];
		{
			const glb = readFileSync(output);
			const length = glb.readUInt32LE(12);
			const binary = 28 + length;
			const asset = JSON.parse(glb.toString("utf8", 20, 20 + length)) as {
				nodes: { name: string; mesh?: number }[];
				meshes: { extras?: { targetNames: string[] } }[];
				animations: {
					name: string;
					samplers: { input: number; output: number }[];
				}[];
				accessors: {
					count: number;
					type: string;
					bufferView: number;
					byteOffset?: number;
				}[];
				bufferViews: { byteOffset?: number; byteStride?: number }[];
			};
			const channel = (index: number, components: number) => {
				const accessor = asset.accessors[index];
				if (!accessor) throw Error(`Missing accessor ${index}`);
				const view = asset.bufferViews[accessor.bufferView];
				if (!view) throw Error(`Missing buffer view ${accessor.bufferView}`);
				const size = components * 4;
				const start =
					binary + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
				const stride = view.byteStride ?? size;
				return { count: accessor.count, start, stride, size };
			};
			for (const name of loops) {
				const clip = asset.animations.find((clip) => clip.name === name);
				if (!clip) throw Error(`Missing ${id} ${name}`);
				let sampled = false;
				for (const sampler of clip.samplers) {
					const input = channel(sampler.input, 1);
					if (input.count > 2) {
						sampled = true;
						for (let i = 1; i < input.count; i++) {
							const at = input.start + i * input.stride;
							const step =
								glb.readFloatLE(at) - glb.readFloatLE(at - input.stride);
							if (step > 1 / 60 + 0.00001)
								throw Error(`Sparse keys in ${id} ${name}`);
						}
					}
					const components =
						asset.accessors[sampler.output]?.type === "VEC4" ? 4 : 3;
					const data = channel(sampler.output, components);
					const end = data.start + data.stride * (data.count - 1);
					if (
						!glb
							.subarray(data.start, data.start + data.size)
							.equals(glb.subarray(end, end + data.size))
					)
						throw Error(`Open loop in ${id} ${name}`);
				}
				expect(sampled, `${id} ${name}`).toBe(true);
			}
			const names = asset.nodes.map(({ name }) => name);
			for (const piece of [
				"garment-tunic",
				"garment-trousers",
				"garment-boots",
				"garment-boots-laced",
				"garment-boots-riding",
				"garment-shirt@tunic",
				"garment-cloak",
				"garment-hood",
				"garment-gloves",
				"skin",
				"skin-tunic+shirt",
				"skin-gloves",
				"skin-trousers",
				"skin-boots",
				"skin-boots+calf",
				"skin-shins",
			])
				expect(names, `${id} ${piece}`).toContain(piece);
			// The figure files carry exactly the hairstyles the creator offers.
			expect(
				names.filter((name) => name.startsWith("hair-")).toSorted(),
			).toEqual(figureStyles.hairs.map((style) => `hair-${style}`).toSorted());
		}
	},
);
