/**
 * Draws ambient tracks at random, never the one just played. `random` returns numbers in [0, 1), so a
 * seeded generator gives the same order every time. A track that cannot play is dropped for good.
 */
export function ambientPlaylist(
	tracks: readonly string[],
	random: () => number,
	options?: { previous?: string; repeatLast?: boolean },
) {
	const left = [...tracks];
	let last = options?.previous;
	let beforeLast: string | undefined;
	return {
		/** The next track, or undefined once none is left. */
		next() {
			const choices =
				left.length > 1 || options?.repeatLast === false
					? left.filter((track) => track !== last)
					: left;
			const track = choices[Math.floor(random() * choices.length)];
			if (track !== undefined) {
				beforeLast = last;
				last = track;
			}
			return track;
		},
		/** Leaves out a track that failed to load. */
		drop(track: string) {
			const index = left.indexOf(track);
			if (index >= 0) left.splice(index, 1);
			if (track === last) last = beforeLast;
		},
	};
}
