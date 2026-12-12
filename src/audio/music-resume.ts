export const musicResumeKey = "kinfall.music.resume";
export const homeThemeKey = "kinfall.music.homePlayed";
const resumeWindowMs = 10_000;

export type MusicSnapshot = { track: string; position: number };
type StoredMusic = MusicSnapshot & { savedAt: number };
type MusicStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readMusicResume(
	storage: MusicStorage | undefined,
	playlist: readonly { id: string }[],
	muted: boolean,
	now: number,
): MusicSnapshot | undefined {
	if (muted) return;
	try {
		const raw = storage?.getItem(musicResumeKey);
		if (!raw) return;
		const saved: Partial<StoredMusic> | null = JSON.parse(raw);
		if (
			!saved ||
			typeof saved.track !== "string" ||
			typeof saved.position !== "number" ||
			!Number.isFinite(saved.position) ||
			saved.position < 0 ||
			typeof saved.savedAt !== "number"
		)
			return;
		const gap = now - saved.savedAt;
		if (
			gap >= 0 &&
			gap < resumeWindowMs &&
			playlist.some(({ id }) => id === saved.track)
		)
			return { track: saved.track, position: saved.position + gap / 1000 };
	} catch {
		// Storage can be unavailable or contain an invalid record.
	}
}

export function saveMusicResume(
	storage: MusicStorage | undefined,
	snapshot: MusicSnapshot | undefined,
	now: number,
) {
	try {
		if (snapshot)
			storage?.setItem(
				musicResumeKey,
				JSON.stringify({ ...snapshot, savedAt: now }),
			);
		else storage?.removeItem(musicResumeKey);
	} catch {
		// Navigation still works when storage is disabled.
	}
}

export function homeThemePlayed(storage: MusicStorage | undefined) {
	try {
		return storage?.getItem(homeThemeKey) === "1";
	} catch {
		return false;
	}
}

export function markHomeThemePlayed(storage: MusicStorage | undefined) {
	try {
		storage?.setItem(homeThemeKey, "1");
	} catch {
		// The theme can still play when storage is disabled.
	}
}

/** Returns the offset the decoded buffer can play, or undefined to start normally. */
export function resumeOffset(duration: number, position: number | undefined) {
	if (
		Number.isFinite(duration) &&
		position !== undefined &&
		position >= 0 &&
		position < duration
	)
		return position;
}
