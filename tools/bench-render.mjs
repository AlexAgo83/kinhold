import { execFileSync } from "node:child_process";
import { appendFile, mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const presets = ["low", "default", "high"];
const requested = process.argv[2] ?? "default";
const qualities = requested === "all" ? presets : [requested];
if (
	!qualities.every((quality) => quality === "ford" || presets.includes(quality))
) {
	throw new Error("Usage: npm run bench:render -- [low|default|high|all|ford]");
}

execFileSync(process.execPath, ["tools/fetch-render-assets.mjs"], {
	stdio: "inherit",
});
const server = await createServer({ server: { host: "localhost", port: 0 } });
try {
	await server.listen(0);
	const url = server.resolvedUrls?.local[0];
	if (!url) throw new Error("Vite did not provide a benchmark URL.");
	await mkdir("perf", { recursive: true });
	for (const quality of qualities) {
		const browser = await chromium.launch({
			args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
		});
		try {
			const page = await browser.newPage({
				viewport: { width: 1280, height: 800 },
			});
			page.on("pageerror", (error) => console.error(error));
			page.on("console", (message) => {
				if (message.type() === "error") console.error(message.text());
			});

			await page.goto(
				new URL(
					quality === "ford" ? "?bench=ford" : `?bench=1&quality=${quality}`,
					url,
				).href,
			);
			await page.waitForFunction(
				() => {
					const status = window.kinfallRenderBench?.status;
					return status === "complete" || status === "refused";
				},
				undefined,
				{ timeout: 120_000 },
			);
			const state = await page.evaluate(() => window.kinfallRenderBench);
			if (
				state?.status !== "complete" ||
				(quality === "ford"
					? !state.result?.models
					: state.result?.characters?.min !== 300)
			) {
				throw new Error(`Benchmark refused: ${JSON.stringify(state)}`);
			}
			if (state.result.gpuClass !== "software") {
				throw new Error(
					"Headless benchmark did not identify a software renderer.",
				);
			}
			const record = JSON.stringify({
				at: new Date().toISOString(),
				...state.result,
			});
			if (quality === "ford") {
				await mkdir(".jarvis-artifacts", { recursive: true });
				await appendFile(".jarvis-artifacts/ford-render.jsonl", `${record}\n`);
			} else {
				await appendFile("perf/render.jsonl", `${record}\n`);
			}
			console.log(record);
		} finally {
			await browser.close();
		}
	}
} finally {
	await server.close();
}
