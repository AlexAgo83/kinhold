/**
 * Draws ambient tracks at random, never the one just played. `random` returns numbers in [0, 1), so a
 * seeded generator gives the same order every time. A track that cannot play is dropped for good.
 */
export function ambientPlaylist(
	tracks: readonly string[],
	random: () => number,
) {
	const left = [...tracks];
	let last: string | undefined;
	return {
		/** The next track, or undefined once none is left. */
		next() {
			const choices = left.length > 1 ? left.filter((t) => t !== last) : left;
			last = choices[Math.floor(random() * choices.length)];
			return last;
		},
		/** Leaves out a track that failed to load. */
		drop(track: string) {
			const index = left.indexOf(track);
			if (index >= 0) left.splice(index, 1);
		},
	};
}
