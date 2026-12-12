import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { type MenuSave, saveHref, savePlace } from "./load-menu";

export type SaveOrder = "recent" | "oldest" | "name";
export const saveOrders: readonly SaveOrder[] = ["recent", "oldest", "name"];

/** Shown wherever a save does not know a value, such as an old save's play time. */
export const unknownValue = "–";

export function saveName({ formatMessage }: Translator, save: MenuSave) {
	return save.name ?? formatMessage("varn");
}

/** The saves in the chosen order; saves without a date go last. */
export function sortSaves(
	saves: readonly MenuSave[],
	order: SaveOrder,
	translator: Translator,
) {
	const sorted = [...saves];
	if (order === "name")
		return sorted.sort((a, b) =>
			saveName(translator, a).localeCompare(
				saveName(translator, b),
				translator.locale,
			),
		);
	const sign = order === "recent" ? -1 : 1;
	return sorted.sort((a, b) =>
		a.savedAt === null || b.savedAt === null
			? Number(a.savedAt === null) - Number(b.savedAt === null)
			: sign * (a.savedAt - b.savedAt),
	);
}

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);

/** "aujourd'hui, 13:55", "hier, 21:40", a weekday within the week, then the date; null when unknown. */
export function saveDate(
	locale: string,
	timestamp: number | null,
	now = Date.now(),
) {
	if (timestamp === null) return null;
	const days = Math.max(
		0,
		Math.round((startOfDay(now) - startOfDay(timestamp)) / 86_400_000),
	);
	const time = new Intl.DateTimeFormat(locale, {
		hour: "2-digit",
		minute: "2-digit",
	}).format(timestamp);
	const day =
		days < 2
			? new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
					-days,
					"day",
				)
			: new Intl.DateTimeFormat(
					locale,
					days < 7
						? { weekday: "long" }
						: {
								day: "numeric",
								month: "long",
								year:
									new Date(timestamp).getFullYear() ===
									new Date(now).getFullYear()
										? undefined
										: "numeric",
							},
				).format(timestamp);
	return `${day}, ${time}`.toLocaleLowerCase(locale);
}

export const capitalized = (text: string) =>
	text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** "6 h 05" or "48 min"; a dash when the save does not know it. */
export function playTime(
	{ formatMessage }: Translator,
	seconds: number | undefined,
) {
	if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0)
		return unknownValue;
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return formatMessage("menuPlayMinutes", { minutes });
	return formatMessage("menuPlayHours", {
		hours: Math.floor(minutes / 60),
		minutes: String(minutes % 60).padStart(2, "0"),
	});
}

export function placeName(translator: Translator, save: MenuSave) {
	return save.placeName ?? savePlace(translator, save, true);
}

/** The screenshot of a save, or a plain parchment block tinted by its place. */
export function savePreview(
	translator: Translator,
	save: MenuSave,
	className: string,
) {
	const frame = element("div", `kf-save-shot ${className}`);
	frame.dataset.place = save.place;
	if (save.preview) {
		const image = element("img");
		image.src = save.preview;
		image.alt = "";
		frame.append(image);
	} else {
		frame.append(element("span", "", placeName(translator, save)));
	}
	return frame;
}

export function memberChips(members: readonly string[] | undefined) {
	const chips = element("span", "kf-save-chips");
	for (const initial of members ?? [])
		chips.append(element("span", "kf-save-chip", initial));
	return chips;
}

export function saveBadges({ formatMessage }: Translator, save: MenuSave) {
	const badges = [];
	if (save.kind === "automatic")
		badges.push(element("span", "kf-badge", formatMessage("menuBadgeAuto")));
	if (save.fromVersion !== undefined)
		badges.push(
			element(
				"span",
				"kf-badge kf-badge--old",
				formatMessage("menuBadgeOldVersion"),
			),
		);
	return badges;
}

/** One row of the save list: a link that loads the save with Enter, a click only selects it. */
export function saveRow(translator: Translator, save: MenuSave) {
	const { formatMessage } = translator;
	const row = element("a", "kf-save-row");
	row.href = saveHref(save.id);
	row.dataset.id = save.id;
	const text = element("div", "kf-save-row__text");
	const top = element("div", "kf-save-row__top");
	const date = saveDate(translator.locale, save.savedAt);
	top.append(
		element("h3", "", saveName(translator, save)),
		element(
			"span",
			"kf-save-row__date",
			date
				? capitalized(date)
				: capitalized(formatMessage("menuUnknownSaveDate")),
		),
	);
	const middle = element("div", "kf-save-row__top");
	const clock = element(
		"span",
		"kf-save-row__clock",
		formatMessage("menuRowMoment", {
			moment: formatMessage("menuSavedOn", save),
			place: placeName(translator, save),
		}),
	);
	clock.dataset.day = String(save.day);
	clock.dataset.hour = String(save.hour);
	middle.append(
		clock,
		element(
			"span",
			"kf-save-row__played",
			save.playSeconds === undefined
				? ""
				: formatMessage("menuPlayedFor", {
						time: playTime(translator, save.playSeconds),
					}),
		),
	);
	const tags = element("div", "kf-save-row__tags");
	tags.append(memberChips(save.members), ...saveBadges(translator, save));
	text.append(top, middle, tags);
	row.append(savePreview(translator, save, "kf-save-row__shot"), text);
	return row;
}
