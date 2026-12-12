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

const homeCycle = [...ambientAll, ...placeTracks];

/** Continues a playlist after a track ends, skipping any track that fails to load. */
export function playAmbient(
	music: ReturnType<typeof musicPlayer>,
	playlist: ReturnType<typeof ambientPlaylist>,
	cycle: boolean,
) {
	const track = playlist.next();
	if (!track) return;
	music.play(track, false, (played) => {
		if (!played) playlist.drop(track);
		if (!played || cycle) playAmbient(music, playlist, cycle);
	});
}

export function startAmbientMusic(
	music: ReturnType<typeof musicPlayer>,
	storage: Parameters<typeof readMusicResume>[0],
	resume: MusicSnapshot | undefined,
	home: boolean,
	random = Math.random,
	pool: readonly { id: string; file: string }[] = home ? homeCycle : ambientAll,
	prefer?: (choices: readonly string[]) => readonly string[],
) {
	const theme = home && !homeThemePlayed(storage) ? homeTracks[0] : undefined;
	const first =
		theme ?? pool.find(({ id, file }) => file && id === resume?.track);
	const playlist = ambientPlaylist(
		pool.map(({ file }) => file).filter(Boolean),
		random,
		{ previous: first?.file, repeatLast: false, prefer },
	);
	const cycle = (continuous = true) => playAmbient(music, playlist, continuous);
	if (first)
		music.play(
			first.file,
			false,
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
	music: ReturnType<typeof musicPlayer>,
	resume: MusicSnapshot | undefined,
	biome: string,
	hour: () => number,
	random = Math.random,
) {
	const pool = regionTracks(biome);
	return startAmbientMusic(
		music,
		undefined,
		resume,
		false,
		random,
		pool,
		(choices) =>
			preferredRegionTracks(
				pool.filter(({ file }) => choices.includes(file)),
				biome,
				musicMoment(hour()),
			).map(({ file }) => file),
	);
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
) {
	const audio = audioEngine(levels);
	const music = musicPlayer(audio);
	const storage = sessionMusicStorage();
	const muted = () => {
		const { master, music } = levels();
		return master === 0 || music === 0;
	};
	const pool = screen === "home" ? homeCycle : ambientAll;
	const resume = readMusicResume(storage, pool, muted(), Date.now());
	if (screen !== "region")
		startAmbientMusic(music, storage, resume, screen === "home");
	function save() {
		const now = Date.now();
		if (muted()) {
			saveMusicResume(storage, undefined, now);
			return;
		}
		const playing = music.snapshot();
		const track = tracks.find(({ file }) => file === playing?.track);
		if (playing && track)
			saveMusicResume(
				storage,
				{ track: track.id, position: playing.position },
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
		startRegion: (biome: string, hour: () => number) =>
			startRegionMusic(music, resume, biome, hour),
		save,
	};
}
