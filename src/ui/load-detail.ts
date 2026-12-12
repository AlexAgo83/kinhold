import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import {
	memberChips,
	placeName,
	playTime,
	saveBadges,
	saveDate,
	saveName,
	savePreview,
	unknownValue,
} from "./load-list";
import { type MenuSave, type SaveActions, saveHref } from "./load-menu";
import { settingButton } from "./settings-stepper";

/** What the detail panel asks of the dialog once a save is renamed or deleted. */
export type DetailEvents = {
	renamed(save: MenuSave, name: string): void;
	removed(save: MenuSave): void;
};

function fact(label: string, value: string | HTMLElement) {
	const cell = element("div", "kf-save-detail__fact");
	const term = element("dt", "", label);
	const description = element("dd");
	description.append(value);
	cell.append(term, description);
	return cell;
}

/** The selected save: its screenshot, what it holds, and load, rename and delete with an inline confirmation. */
export function saveDetail(
	translator: Translator,
	save: MenuSave,
	actions: SaveActions | undefined,
	events: DetailEvents,
) {
	const { formatMessage } = translator;
	const panel = element("section", "kf-save-detail kf-paper");
	const name = saveName(translator, save);
	panel.setAttribute("aria-label", name);
	const title = element("div", "kf-save-detail__title");
	title.append(element("h3", "", name), ...saveBadges(translator, save));
	const date = saveDate(translator.locale, save.savedAt);
	const company = element("span", "kf-save-detail__company");
	if (save.members?.length)
		company.append(
			memberChips(save.members),
			element(
				"span",
				"",
				save.members.length === 1
					? formatMessage("menuOneMember")
					: formatMessage("menuMembers", { count: save.members.length }),
			),
		);
	else company.append(unknownValue);
	const facts = element("dl", "kf-save-detail__facts");
	facts.append(
		fact(formatMessage("menuFactMoment"), formatMessage("menuSavedOn", save)),
		fact(formatMessage("menuFactPlace"), placeName(translator, save)),
		fact(formatMessage("menuFactCompany"), company),
		fact(
			formatMessage("menuFactPlayed"),
			playTime(translator, save.playSeconds),
		),
		fact(
			formatMessage("menuFactKind"),
			formatMessage(
				save.kind === "manual" ? "menuKindManual" : "menuKindAutomatic",
			),
		),
		fact(
			formatMessage("menuFactVersion"),
			formatMessage(
				save.fromVersion === undefined
					? "menuVersionCurrent"
					: "menuVersionOld",
			),
		),
	);
	const row = element("div", "kf-save-detail__actions");
	row.setAttribute("role", "group");
	row.setAttribute("aria-label", formatMessage("menuSaveActions", { name }));
	const load = element(
		"a",
		"kf-btn kf-btn--primary",
		formatMessage("menuSaveLoad"),
	);
	load.href = saveHref(save.id);
	const cancel = settingButton(formatMessage("menuSaveCancel"), () => back());
	const input = element("input", "kf-save__name");
	input.maxLength = 40;
	input.value = save.name ?? "";
	input.setAttribute("aria-label", formatMessage("menuSaveNameLabel"));
	const confirmRename = settingButton(formatMessage("menuSaveRenameOk"), () => {
		if (!actions?.rename(save.id, input.value)) return;
		events.renamed(save, input.value.trim());
	});
	input.addEventListener("keydown", (event) => {
		event.stopPropagation();
		if (event.key === "Enter") confirmRename.click();
		if (event.key === "Escape") {
			event.preventDefault();
			back();
		}
	});
	const rename = settingButton(formatMessage("menuSaveRename"), () =>
		askRename(),
	);
	const remove = settingButton(formatMessage("menuSaveDelete"), () =>
		askRemove(),
	);
	const spacer = element("span", "kf-save-detail__spacer");
	const buttons: HTMLElement[] = [load, spacer];
	if (actions && save.renamable !== false) buttons.push(rename);
	if (actions) buttons.push(remove);
	row.append(...buttons);
	function back() {
		row.dataset.mode = "";
		row.replaceChildren(...buttons);
		load.focus();
	}
	function askRename() {
		if (!buttons.includes(rename)) return;
		row.dataset.mode = "rename";
		row.replaceChildren(input, confirmRename, cancel);
		input.focus();
		input.select();
	}
	function askRemove() {
		if (!buttons.includes(remove)) return;
		row.dataset.mode = "delete";
		const yes = settingButton(formatMessage("menuSaveDeleteYes"), () => {
			if (actions?.remove(save.id)) events.removed(save);
		});
		yes.classList.add("kf-btn--danger");
		row.replaceChildren(
			element(
				"p",
				"kf-save__ask",
				formatMessage("menuSaveDeleteAsk", { name }),
			),
			yes,
			cancel,
		);
		cancel.focus();
	}
	panel.append(
		savePreview(translator, save, "kf-save-detail__shot"),
		title,
		element(
			"p",
			"kf-save-detail__saved",
			date
				? formatMessage("menuSavedWhen", { date })
				: formatMessage("menuUnknownSaveDate"),
		),
		facts,
		row,
	);
	return { panel, askRename, askRemove };
}
