/**
 * How steeply the land rises from the waterline: `npx tsx tools/coast-grade.ts <seed>...`. Rays leave the middle of the
 * island in 360 directions; on each, the shore is the first ground under the sea level, and the grade is measured over
 * 200 m windows from there to 1.5 km inland. Prints one CHECK line per seed: the median, the 95th percentile and the
 * maximum grade in percent, and the steepest window's place. Windows within 1.4 km of a place are counted apart: land is
 * kept round a place whatever its height (island.ts), so a village on a high coast keeps its cliff until it is moved.
 */
import { coarseHeightAt } from "../src/sim/world/coarse-field";
import { seaLevel } from "../src/sim/world/island";
import { places } from "../src/sim/world/world-plan";

const centre = { x: 6144, y: 0 };
const step = 100;
const window = 200;
const inland = 1500;

for (const seed of process.argv.slice(2).map(Number)) {
	const grades: number[] = [];
	let nearPlaces = 0;
	let worst = { grade: 0, x: 0, y: 0 };
	for (let degrees = 0; degrees < 360; degrees++) {
		const dx = Math.cos((degrees * Math.PI) / 180);
		const dy = Math.sin((degrees * Math.PI) / 180);
		let r = 20000;
		while (
			r > 0 &&
			coarseHeightAt(seed, centre.x + dx * r, centre.y + dy * r) < seaLevel + 1
		)
			r -= step;
		if (r <= 0 || r >= 19900) continue;
		// r is the last land step going inward from the sea: the shore.
		let previous = coarseHeightAt(seed, centre.x + dx * r, centre.y + dy * r);
		for (let back = window; back <= inland; back += window) {
			const x = centre.x + dx * (r - back);
			const y = centre.y + dy * (r - back);
			const height = coarseHeightAt(seed, x, y);
			if (places.some((place) => Math.hypot(place.x - x, place.y - y) < 1400)) {
				nearPlaces++;
				previous = height;
				continue;
			}
			const grade = (Math.abs(height - previous) / window) * 100;
			grades.push(grade);
			if (grade > worst.grade)
				worst = { grade, x: Math.round(x), y: Math.round(y) };
			previous = height;
		}
	}
	grades.sort((a, b) => a - b);
	const at = (share: number) => grades[Math.floor(grades.length * share)] ?? 0;
	console.log(
		`CHECK coast seed ${seed}: grade median ${at(0.5).toFixed(0)} percent, p95 ${at(0.95).toFixed(0)} percent, max ${worst.grade.toFixed(0)} percent at ${worst.x},${worst.y} (${grades.length} windows, ${nearPlaces} near a place left out)`,
	);
}
