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
import { ambientAll, homeTracks, tracks } from "../audio/tracks";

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
) {
	const theme = home && !homeThemePlayed(storage) ? homeTracks[0] : undefined;
	const first = theme ?? ambientAll.find(({ id }) => id === resume?.track);
	const playlist = ambientPlaylist(
		ambientAll.map(({ file }) => file),
		random,
		{ previous: first?.file, repeatLast: false },
	);
	const cycle = () => playAmbient(music, playlist, true);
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

function sessionMusicStorage() {
	try {
		return window.sessionStorage;
	} catch {
		return undefined;
	}
}

/** Queues music for the first input and saves its position on navigation. */
export function screenAudio(levels: () => SoundLevels, home: boolean) {
	const audio = audioEngine(levels);
	const music = musicPlayer(audio);
	const storage = sessionMusicStorage();
	const muted = () => {
		const { master, music } = levels();
		return master === 0 || music === 0;
	};
	const resume = readMusicResume(storage, ambientAll, muted(), Date.now());
	const cycle = startAmbientMusic(music, storage, resume, home);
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
	return { audio, music, cycle, save };
}
