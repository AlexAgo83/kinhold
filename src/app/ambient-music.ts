import { audioEngine, type SoundLevels } from "../audio/audio-engine";
import { musicPlayer } from "../audio/music";
import {
	homeThemePlayed,
	type MusicSnapshot,
	markHomeThemePlayed,
	readMusicResume,
	saveMusicResume,
} from "../audio/music-resume";
import { ambientPlaylist } from "../audio/playlist";
import {
	ambientAll,
	homeTracks,
	musicMoment,
	placeTracks,
	preferredRegionTracks,
	regionTracks,
	tracks,
} from "../audio/tracks";
import type {
	PlaylistControls,
	PlaylistSettings,
	PlaylistTrack,
} from "../ui/settings-playlist";

export const playlistTracks: readonly PlaylistTrack[] = tracks.map(
	({ id, title, file, group }) => ({
		id,
		title,
		group: group === "place" ? "home" : group,
		previewable: Boolean(file),
	}),
);
const homeCycle = [...ambientAll, ...placeTracks, ...homeTracks.slice(1)];
type Music = ReturnType<typeof musicPlayer>;
type TrackFile = { id: string; file: string };
type PlaylistOptions = {
	random?: () => number;
	settings?: () => PlaylistSettings;
	pool?: readonly TrackFile[];
	prefer?: (choices: readonly string[]) => readonly string[];
};

/** Continues a playlist after a track ends, skipping any track that fails to load. */
export function playAmbient(
	music: Music,
	playlist: ReturnType<typeof ambientPlaylist>,
	cycle: boolean,
	advance = false,
) {
	const track = playlist.next(advance);
	if (!track) {
		if (music.busy && !music.target) music.stop(2);
		return false;
	}
	music.play(track, playlist.repeat, (played) => {
		if (!played) playlist.drop(track);
		if (!played || cycle) playAmbient(music, playlist, cycle);
	});
	return true;
}

export function startAmbientMusic(
	music: Music,
	storage: Parameters<typeof readMusicResume>[0],
	resume: MusicSnapshot | undefined,
	home: boolean,
	{
		random = Math.random,
		settings,
		pool = home ? homeCycle : ambientAll,
		prefer,
	}: PlaylistOptions = {},
) {
	const enabled = ({ id, file }: TrackFile) =>
		Boolean(file) && !settings?.().disabledTrackIds.includes(id);
	const [homeTheme] = homeTracks;
	const theme =
		home && homeTheme && !homeThemePlayed(storage) && enabled(homeTheme)
			? homeTheme
			: undefined;
	const first =
		theme ?? pool.find((track) => track.id === resume?.track && enabled(track));
	const byFile = new Map(pool.map((track) => [track.file, track]));
	const playlist = ambientPlaylist([...byFile.keys()].filter(Boolean), random, {
		previous: first?.file,
		mode: () => settings?.().mode ?? "cycle",
		enabled: (file) =>
			!settings?.().disabledTrackIds.includes(byFile.get(file)?.id ?? ""),
		prefer,
	});
	const cycle = (continuous = true, advance = false) =>
		playAmbient(music, playlist, continuous, advance);
	if (first)
		music.play(
			first.file,
			playlist.repeat,
			(played) => {
				if (!played) playlist.drop(first.file);
				cycle();
			},
			theme
				? { started: () => markHomeThemePlayed(storage) }
				: { offset: resume?.position },
		);
	else cycle();
	return cycle;
}

export function startRegionMusic(
	music: Music,
	resume: MusicSnapshot | undefined,
	biome: string,
	hour: () => number,
	options?: Pick<PlaylistOptions, "random" | "settings">,
) {
	const pool = regionTracks(biome);
	return startAmbientMusic(music, undefined, resume, false, {
		...options,
		pool,
		prefer: (choices) =>
			preferredRegionTracks(
				pool.filter(({ file }) => choices.includes(file)),
				biome,
				musicMoment(hour()),
			).map(({ file }) => file),
	});
}

function sessionMusicStorage() {
	try {
		return window.sessionStorage;
	} catch {
		return undefined;
	}
}

/** Queues music for the first input and saves its position on navigation. */
export function screenAudio(
	levels: () => SoundLevels,
	screen: "home" | "region" | "other",
	settings: () => PlaylistSettings,
) {
	const audio = audioEngine(levels);
	const listeners = new Set<() => void>();
	const music = musicPlayer(audio, () => {
		for (const listener of listeners) listener();
	});
	const preview = musicPlayer(audio);
	const storage = sessionMusicStorage();
	const enabled = ({ id }: TrackFile) =>
		!settings().disabledTrackIds.includes(id);
	const muted = () => {
		const { master, music } = levels();
		return master === 0 || music === 0;
	};
	const pool = screen === "home" ? homeCycle : ambientAll;
	const resume = readMusicResume(
		storage,
		pool.filter(enabled),
		muted(),
		Date.now(),
	);
	let cycle: ReturnType<typeof startAmbientMusic> | undefined;
	let inEncounter = () => false;
	if (screen !== "region")
		cycle = startAmbientMusic(music, storage, resume, screen === "home", {
			settings,
		});
	let disabled = settings().disabledTrackIds;
	const trackAt = (file: string | undefined) =>
		tracks.find((track) => track.file && track.file === file);
	function apply() {
		audio.apply();
		const previousDisabled = disabled;
		disabled = settings().disabledTrackIds;
		if (!cycle || inEncounter()) return;
		const target = trackAt(music.target);
		if (target && !enabled(target)) {
			if (!cycle()) music.stop(2);
		} else if (target) {
			music.setLoop(settings().mode === "repeat");
		} else if (previousDisabled.some((id) => !disabled.includes(id))) {
			cycle();
		}
	}
	function save() {
		const now = Date.now();
		if (muted()) {
			saveMusicResume(storage, undefined, now);
			return;
		}
		const playing = music.snapshot();
		const track = trackAt(playing?.track);
		if (playing && track)
			saveMusicResume(
				storage,
				enabled(track)
					? { track: track.id, position: playing.position }
					: undefined,
				now,
			);
	}
	addEventListener("pagehide", save);
	document.addEventListener("click", (event) => {
		if (
			event.defaultPrevented ||
			event.button !== 0 ||
			event.altKey ||
			event.ctrlKey ||
			event.metaKey ||
			event.shiftKey
		)
			return;
		const link =
			event.target instanceof Element && event.target.closest("a[href]");
		if (
			link instanceof HTMLAnchorElement &&
			link.origin === location.origin &&
			(!link.target || link.target === "_self") &&
			!link.hasAttribute("download")
		)
			save();
	});
	return {
		audio,
		music,
		apply,
		startRegion(biome: string, hour: () => number, encounter: () => boolean) {
			inEncounter = encounter;
			cycle = startRegionMusic(music, resume, biome, hour, { settings });
			return cycle;
		},
		playlist: {
			tracks: playlistTracks,
			current: () => trackAt(music.snapshot()?.track)?.id,
			subscribe(listener: () => void) {
				listeners.add(listener);
				return () => {
					listeners.delete(listener);
				};
			},
			next() {
				if (!inEncounter()) cycle?.(true, true);
			},
			preview(id: string, ended: () => void) {
				preview.stop(0);
				const file = tracks.find((track) => track.id === id)?.file;
				if (file) preview.play(file, false, ended, { fadeIn: 0.1 });
				else ended();
			},
			stopPreview: () => preview.stop(0),
		} satisfies PlaylistControls,
		save,
	};
}
