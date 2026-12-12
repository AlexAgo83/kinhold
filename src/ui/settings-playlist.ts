import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { settingsSection } from "./settings-sections";
import { settingButton, stepper } from "./settings-stepper";

const playbackModes = ["cycle", "shuffle", "repeat"] as const;
export type PlaylistSettings = {
	disabledTrackIds: string[];
	mode: (typeof playbackModes)[number];
};
export type PlaylistTrack = {
	id: string;
	title: string;
	group: "home" | "ambient" | "fight";
	previewable: boolean;
};

export function loadPlaylist(
	stored?: Partial<PlaylistSettings>,
	tracks: readonly PlaylistTrack[] = [],
): PlaylistSettings {
	const editableIds = new Set(
		tracks.filter(({ group }) => group !== "fight").map(({ id }) => id),
	);
	return {
		disabledTrackIds: Array.isArray(stored?.disabledTrackIds)
			? [
					...new Set(
						stored.disabledTrackIds.filter((id) => editableIds.has(id)),
					),
				]
			: [],
		mode:
			stored?.mode && playbackModes.includes(stored.mode)
				? stored.mode
				: "cycle",
	};
}

export type PlaylistControls = {
	tracks: readonly PlaylistTrack[];
	current(): string | undefined;
	subscribe(listener: () => void): () => void;
	next(): void;
	preview(id: string, ended: () => void): void;
	stopPreview(): void;
};

const groups = [
	["home", "settingsPlaylistHome"],
	["ambient", "settingsPlaylistAmbient"],
	["fight", "settingsPlaylistFight"],
] as const;
const modeLabels = {
	cycle: "settingsPlaybackCycle",
	shuffle: "settingsPlaybackShuffle",
	repeat: "settingsPlaybackRepeat",
} as const satisfies Record<(typeof playbackModes)[number], PlainMessage>;

export function playlistControls(
	translator: Translator,
	settings: PlaylistSettings,
	controls: PlaylistControls,
	panel: HTMLElement,
	change: () => void,
) {
	const { formatMessage } = translator;
	const playlist = settingsSection(panel, translator, "settingsPlaylist");
	const status = element("div", "kf-playlist__status");
	const current = element("p");
	current.setAttribute("aria-live", "polite");
	const count = element("p");
	status.append(current, count);
	const list = element("div", "kf-playlist");
	list.setAttribute("role", "region");
	list.setAttribute("aria-label", formatMessage("settingsPlaylist"));
	list.tabIndex = 0;
	playlist.append(status, list);

	let previewing: string | undefined;
	const rows: {
		id: string;
		title: string;
		row: HTMLLIElement;
		checkbox: HTMLInputElement;
		preview: HTMLButtonElement;
	}[] = [];
	const refreshCounts: (() => void)[] = [];
	const setEnabled = (ids: readonly string[], enabled: boolean) => {
		const disabled = new Set(settings.disabledTrackIds);
		for (const id of ids) {
			if (enabled) disabled.delete(id);
			else disabled.add(id);
		}
		settings.disabledTrackIds = [...disabled];
		change();
	};
	const stopPreview = () => {
		previewing = undefined;
		controls.stopPreview();
		refreshPreview();
	};
	for (const [group, message] of groups) {
		const entries = controls.tracks.filter((track) => track.group === group);
		const header = element("div", "kf-playlist__header");
		const groupRows = element("ul", "kf-playlist__rows");
		groupRows.id = `playlist-${group}`;
		const toggle = settingButton("");
		toggle.classList.add("kf-playlist__toggle");
		toggle.setAttribute("aria-expanded", "true");
		toggle.setAttribute("aria-controls", groupRows.id);
		const groupCount = element("span", "kf-playlist__count");
		toggle.append(element("strong", "", formatMessage(message)), groupCount);
		toggle.addEventListener("click", () => {
			groupRows.hidden = !groupRows.hidden;
			toggle.setAttribute("aria-expanded", String(!groupRows.hidden));
		});
		header.append(toggle);
		const ids = entries.map(({ id }) => id);
		refreshCounts.push(() => {
			const enabled = ids.filter(
				(id) => !settings.disabledTrackIds.includes(id),
			).length;
			groupCount.textContent = formatMessage("settingsPlaylistGroupCount", {
				enabled,
				total: ids.length,
			});
		});
		if (group === "fight") {
			const hint = element(
				"small",
				"kf-playlist__hint",
				formatMessage("settingsPlaylistFightHint"),
			);
			hint.id = "playlist-fight-hint";
			toggle.setAttribute("aria-describedby", hint.id);
			header.append(hint);
		} else {
			const actions = element("div", "kf-playlist__actions");
			actions.append(
				settingButton(formatMessage("settingsPlaylistEnable"), () =>
					setEnabled(ids, true),
				),
				settingButton(formatMessage("settingsPlaylistDisable"), () =>
					setEnabled(ids, false),
				),
			);
			header.append(actions);
		}
		for (const { id, title, previewable } of entries) {
			const row = element("li", "kf-playlist__row");
			const label = element("label", "kf-playlist__track");
			const checkbox = element("input");
			checkbox.type = "checkbox";
			checkbox.disabled = group === "fight";
			checkbox.addEventListener("change", () =>
				setEnabled([id], checkbox.checked),
			);
			label.append(checkbox, element("span", "", title));
			const preview = settingButton("", () => {
				if (previewing === id) {
					stopPreview();
					return;
				}
				previewing = id;
				refreshPreview();
				controls.preview(id, () => {
					previewing = undefined;
					refreshPreview();
				});
			});
			preview.disabled = !previewable;
			row.append(label, preview);
			groupRows.append(row);
			rows.push({ id, title, row, checkbox, preview });
		}
		list.append(header, groupRows);
	}

	const playback = settingsSection(panel, translator, "settingsPlayback");
	const mode = stepper(
		translator,
		"settingsPlaybackMode",
		playbackModes.map(
			(value) => [value, formatMessage(modeLabels[value])] as const,
		),
		() => settings.mode,
		(value) => {
			settings.mode = value;
			change();
		},
	);
	playback.append(
		mode.root,
		settingButton(formatMessage("settingsPlaybackNextTrack"), controls.next),
	);

	function refreshPlayback() {
		const id = controls.current();
		const title = rows.find((row) => row.id === id)?.title;
		const message = title
			? formatMessage("settingsPlaylistCurrent", { title })
			: formatMessage("settingsPlaylistSilent");
		if (current.textContent !== message) current.textContent = message;
		for (const { row, id: trackId } of rows) {
			if (trackId === id) row.setAttribute("aria-current", "true");
			else row.removeAttribute("aria-current");
		}
	}
	function refreshPreview() {
		for (const { id, title, preview } of rows) {
			const action = formatMessage(
				id === previewing ? "settingsPlaylistStop" : "settingsPlaylistListen",
			);
			if (preview.textContent === action) continue;
			preview.textContent = action;
			preview.setAttribute(
				"aria-label",
				formatMessage("settingsPlaylistPreviewLabel", { action, title }),
			);
		}
	}
	refreshPreview();
	return {
		stopPreview,
		watch: () => controls.subscribe(refreshPlayback),
		refresh() {
			let enabled = 0;
			for (const { id, checkbox } of rows) {
				checkbox.checked = !settings.disabledTrackIds.includes(id);
				if (checkbox.checked) enabled++;
			}
			count.textContent = formatMessage("settingsPlaylistCount", {
				enabled,
				total: rows.length,
			});
			for (const update of refreshCounts) update();
			refreshPlayback();
			mode.update();
		},
	};
}
