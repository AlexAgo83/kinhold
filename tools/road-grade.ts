/**
 * The steepest road segments of a seed: `npx tsx tools/road-grade.ts <seed>...`. Prints one CHECK line per seed with the
 * ten steepest segments longer than 20 m (grade in percent, length, place, height at both ends), and the median, 95th
 * percentile and maximum over all segments. Segments within 2.2 km of the cold lake are left out: its road is not routed.
 */
import { coarseHeightAt } from "../src/sim/world/coarse-field";
import { waterways } from "../src/sim/world/polylines";

for (const seed of process.argv.slice(2).map(Number)) {
	const roads = waterways(seed).roads.segments;
	const rows: { grade: number; text: string }[] = [];
	for (let k = 0; k < roads.length / 4; k++) {
		const [ax, ay, bx, by] = [
			roads[k * 4],
			roads[k * 4 + 1],
			roads[k * 4 + 2],
			roads[k * 4 + 3],
		] as number[];
		const length = Math.hypot(
			(bx as number) - (ax as number),
			(by as number) - (ay as number),
		);
		if (length < 20) continue;
		if (Math.hypot((ax as number) - 2048, (ay as number) - 13825) < 2200)
			continue;
		const ha = coarseHeightAt(seed, ax as number, ay as number);
		const hb = coarseHeightAt(seed, bx as number, by as number);
		const grade = (Math.abs(hb - ha) / length) * 100;
		rows.push({
			grade,
			text: `${grade.toFixed(0)}% ${length.toFixed(0)}m at ${Math.round(ax as number)},${Math.round(ay as number)} h${ha.toFixed(0)}->${hb.toFixed(0)}`,
		});
	}
	rows.sort((a, b) => b.grade - a.grade);
	const at = (share: number) =>
		rows[Math.floor(rows.length * (1 - share))]?.grade ?? 0;
	console.log(
		`CHECK roads seed ${seed}: median ${at(0.5).toFixed(0)} p95 ${at(0.95).toFixed(0)} max ${(rows[0]?.grade ?? 0).toFixed(0)} percent over ${rows.length} segments; steepest: ${rows
			.slice(0, 10)
			.map((r) => r.text)
			.join("; ")}`,
	);
}
