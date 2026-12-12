type PlaybackMode = "cycle" | "shuffle" | "repeat";

/** Selects eligible tracks in manifest order or at random, dropping files that cannot play. */
export function ambientPlaylist(
	tracks: readonly string[],
	random: () => number,
	options?: {
		previous?: string;
		mode?: () => PlaybackMode;
		enabled?: (track: string) => boolean;
		prefer?: (choices: readonly string[]) => readonly string[];
	},
) {
	const left = [...tracks];
	let last = options?.previous;
	let beforeLast: string | undefined;
	const mode = () => options?.mode?.() ?? "cycle";
	return {
		get repeat() {
			return mode() === "repeat";
		},
		/** The next track, or undefined once none is left. */
		next(advance = false) {
			const playback = mode();
			const eligible = left.filter(options?.enabled ?? (() => true));
			if (playback === "repeat" && !advance && last && eligible.includes(last))
				return last;
			const available =
				playback === "shuffle" || eligible.length > 1
					? eligible.filter((track) => track !== last)
					: eligible;
			const choices = options?.prefer?.(available) ?? available;
			const previousIndex = last ? tracks.indexOf(last) : -1;
			const track =
				playback === "shuffle"
					? choices[Math.floor(random() * choices.length)]
					: (choices.find((file) => tracks.indexOf(file) > previousIndex) ??
						choices[0]);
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
