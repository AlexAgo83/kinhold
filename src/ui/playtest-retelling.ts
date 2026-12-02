import { button } from "./button";
import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element, uiId } from "./dom";
import { encodeVoice, recordVoice } from "./playtest-voice";
import "./playtest.css";

type Reply = { text: string; voice: string | null; consent: true };

export function retellingScreen(
	translator: Translator,
	options: {
		followUp: boolean;
		build: string;
		textLimit: number;
		seconds: number;
		sampleRate: number;
		send(reply: Reply): Promise<string | undefined>;
	},
) {
	const { formatMessage } = translator;
	const root = element(
		options.followUp ? "main" : "dialog",
		"kf-playtest kf-paper",
	);
	const title = element(
		"h1",
		"",
		formatMessage(
			options.followUp ? "playtestLaterTitle" : "playtestRetellTitle",
		),
	);
	title.id = uiId();
	root.setAttribute("aria-labelledby", title.id);
	const form = element("form");
	const text = element("textarea");
	text.rows = 5;
	text.maxLength = options.textLimit;
	text.id = uiId();
	const textLabel = element("label", "", formatMessage("playtestText"));
	textLabel.htmlFor = text.id;
	const consent = element("input");
	consent.type = "checkbox";
	const consentLabel = element("label", "kf-playtest-check");
	consentLabel.append(consent, formatMessage("playtestRetellConsent"));
	const status = element("p");
	status.setAttribute("role", "status");
	const audio = element("audio");
	audio.controls = true;
	audio.hidden = true;
	audio.setAttribute("aria-label", formatMessage("playtestVoicePreview"));
	let clip: Blob | undefined;
	let url: string | undefined;
	let stop: (() => void) | undefined;
	let recording = false;
	let sending = false;
	let closed = false;

	function announce(key: PlainMessage) {
		status.textContent = formatMessage(key);
	}

	function clearVoice() {
		clip = undefined;
		audio.hidden = true;
		audio.removeAttribute("src");
		if (url) URL.revokeObjectURL(url);
		url = undefined;
	}

	const record = button(translator, {
		label: "playtestVoiceStart",
		async onPress() {
			if (stop) {
				stop();
				stop = undefined;
				record.control.disabled = true;
				return;
			}
			clearVoice();
			recording = true;
			record.control.disabled = true;
			try {
				const stopRecording = await recordVoice({
					seconds: options.seconds,
					sampleRate: options.sampleRate,
					ready(blob) {
						if (closed) return;
						clip = blob;
						url = URL.createObjectURL(blob);
						audio.src = url;
						audio.hidden = false;
						discard.control.hidden = false;
						resetRecording("playtestVoiceReady");
					},
					error: () => resetRecording("playtestVoiceError"),
				});
				if (closed) stopRecording();
				else {
					stop = stopRecording;
					record.control.disabled = false;
					record.control.textContent = formatMessage("playtestVoiceStop");
					announce("playtestVoiceRecording");
				}
			} catch {
				resetRecording("playtestVoiceError");
			}
		},
	});
	const discard = button(translator, {
		label: "playtestVoiceDiscard",
		onPress() {
			clearVoice();
			discard.control.hidden = true;
			status.textContent = "";
		},
	});
	discard.control.hidden = true;

	function resetRecording(key: PlainMessage) {
		recording = false;
		stop = undefined;
		record.control.disabled = false;
		record.control.textContent = formatMessage("playtestVoiceStart");
		announce(key);
	}

	const send = button(translator, {
		label: "playtestSend",
		primary: true,
		async onPress() {
			if (sending) return;
			if (!consent.checked) return announce("playtestConsentNeeded");
			if (recording) return announce("playtestVoiceStillRecording");
			if (!text.value.trim() && !clip) return announce("playtestReplyNeeded");
			sending = true;
			send.control.disabled = true;
			record.control.disabled = true;
			discard.control.disabled = true;
			try {
				const path = await options.send({
					text: text.value.trim(),
					voice: clip ? await encodeVoice(clip) : null,
					consent: true,
				});
				clearVoice();
				form.remove();
				root.append(status);
				announce("playtestThanks");
				if (path) {
					const link = element("a", "", formatMessage("playtestFollowLink"));
					link.href = path;
					const address = element("input", "kf-playtest-address");
					address.readOnly = true;
					address.value = link.href;
					address.setAttribute(
						"aria-label",
						formatMessage("playtestFollowLink"),
					);
					address.addEventListener("focus", () => address.select());
					root.append(
						element("p", "", formatMessage("playtestSaveLink")),
						link,
						address,
					);
					address.focus();
				}
			} catch {
				announce("playtestTryAgain");
			} finally {
				sending = false;
				send.control.disabled = false;
				record.control.disabled = false;
				discard.control.disabled = false;
			}
		},
	});
	const voice = element("div", "kf-playtest-actions");
	voice.append(record.control, discard.control);
	form.append(
		textLabel,
		text,
		voice,
		audio,
		consentLabel,
		send.control,
		status,
	);
	form.addEventListener("submit", (event) => event.preventDefault());
	const version = element(
		"p",
		"kf-playtest-version",
		formatMessage("version", { version: options.build }),
	);
	root.append(
		title,
		element(
			"p",
			"",
			formatMessage(
				options.followUp ? "playtestLaterPrompt" : "playtestRetellPrompt",
			),
		),
		form,
		version,
	);
	if (root instanceof HTMLDialogElement) {
		const leave = element("a", "", formatMessage("playtestLeave"));
		leave.href = "/";
		root.append(leave);
		root.addEventListener("cancel", (event) => event.preventDefault());
	}
	window.addEventListener(
		"pagehide",
		() => {
			closed = true;
			stop?.();
			clearVoice();
		},
		{ once: true },
	);
	document.body.append(root);
	if (root instanceof HTMLDialogElement) root.showModal();
}
