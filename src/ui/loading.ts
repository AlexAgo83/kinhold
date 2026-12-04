import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./design-system";
import "./loading.css";

/** A full-screen loading card over the title illustration; `done` fades it out and removes it. */
export function showLoading(
	{ formatMessage }: Translator,
	message: PlainMessage,
) {
	const root = element("div", "kf-loading");
	root.setAttribute("role", "status");
	const art = element("img", "kf-loading__art");
	art.src = new URL("../../docs/media/title.jpg", import.meta.url).href;
	art.alt = "";
	const card = element("div", "kf-loading__card kf-paper");
	card.append(
		element("p", "kf-loading__text", formatMessage(message)),
		element("span", "kf-loading__bar"),
	);
	root.append(art, card);
	document.body.append(root);
	return {
		done() {
			root.classList.add("is-done");
			setTimeout(() => root.remove(), 400);
		},
	};
}
