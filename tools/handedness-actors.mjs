/**
 * Slice 3 of the world handedness flip (docs/design/world-handedness.md): loads a company figure the way a region
 * member is placed, in the mirrored and the standard handedness, and prints `CHECK` lines for its left and right
 * hands as seen on screen, its facing against the movement bearing, and its grounded feet.
 * `npm run handedness:actors` exits 1 on a miss. Set KH_DUMP=1 to list the node names of the figure.
 */
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const check = (line) => console.log(`CHECK ${line}`);
let failed = false;
const vite = await createServer({
	root: fileURLToPath(new URL("../", import.meta.url)),
	configFile: false,
	logLevel: "silent",
	server: { port: 0, host: "localhost" },
});
await vite.listen();
const base = vite.resolvedUrls?.local[0];
const browser = await chromium.launch({
	args: ["--use-gl=angle", "--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"],
});
try {
	const page = await browser.newPage();
	await page.goto(base);
	for (const id of ["man-average-outfit"]) {
		for (const standard of [false, true]) {
			const label = standard ? "standard" : "mirrored";
			// Screen right is +x in the standard scene and -x in the mirrored one.
			const side = standard ? 1 : -1;
			for (const [bearing, heading] of [["north", 0], ["east", 90], ["south", 180], ["west", -90]]) {
				const radians = (heading * Math.PI) / 180;
				const { names, at } = await page.evaluate(
					async ({ standard, radians, id }) =>
						(await import("/tools/handedness-actors-page.ts")).figureAnchors(standard, radians, id),
					{ standard, radians, id },
				);
				if (process.env.KH_DUMP && bearing === "north" && !standard)
					console.log(names.filter((name) => /hand|foot|toe|head|hip|root|pelvis/i.test(name)).join(", "));
				if (process.env.KH_DUMP && bearing === "east")
					console.log(label, JSON.stringify({ L: at["hand.L"], R: at["hand.R"], hips: at.hips, root: at.root, fL: at["foot.L"], fR: at["foot.R"] }));
				const handL = at["hand.L"];
				const handR = at["hand.R"];
				const footL = at["foot.L"];
				const footR = at["foot.R"];
				const toeL = at["toe.L"] ?? at["toes.L"];
				// Facing north the character shows its back: its left hand is on the left of the screen. For another
				// bearing the screen axis is the figure's right vector (cos h, -sin h in plan x, z for a standard scene).
				const rightPlan = [Math.cos(radians), -Math.sin(radians)];
				const along = (a, b) => ((a[0] - b[0]) * rightPlan[0] + (a[2] - b[2]) * rightPlan[1]) * side;
				const handsApart = along(handR, handL);
				check(`${label} ${id} facing ${bearing}: right hand minus left hand along the screen right of a figure seen from behind ${handsApart.toFixed(3)} m ${bearing === "north" ? (handsApart > 0 ? "ok" : "MISS") : ""}`);
				if (bearing === "north" && !(handsApart > 0)) failed = true;
				if (footL && toeL) {
					const forward = [toeL[0] - footL[0], toeL[2] - footL[2]];
					const length = Math.hypot(...forward) || 1;
					const dot = (forward[0] / length) * Math.sin(radians) + (forward[1] / length) * Math.cos(radians);
					const ok = dot > 0.9;
					if (!ok) failed = true;
					check(`${label} ${id} facing ${bearing}: foot direction against the movement bearing, dot ${dot.toFixed(3)} ${ok ? "ok" : "MISS"}`);
				}
				if (bearing === "north" && footL && footR)
					check(`${label} ${id} grounded feet: heights ${footL[1].toFixed(4)} and ${footR[1].toFixed(4)} m`);
			}
		}
	}
} finally {
	await browser.close();
	await vite.close();
}
if (failed) process.exitCode = 1;
