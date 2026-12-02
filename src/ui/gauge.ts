import type { PlainMessage, Translator } from "./catalogs/format-message";
import { gaugeState, level } from "./component-state";
import { element, icon, uiId } from "./dom";
import { sentimentGlyph, spillGlyph } from "./glyph";
import { initializeMotion, isMotionReduced, watchMotion } from "./motion";
import "./design-system";

type GaugeOptions = {
	label: PlainMessage;
	value: number;
	max?: number;
	danger?: number;
	spill?: boolean;
};

export function gauge(
	{ formatMessage, locale }: Translator,
	options: GaugeOptions,
) {
	initializeMotion();
	const root = element("div", "kf-gauge");
	const label = element(
		"span",
		"kf-gauge__label",
		formatMessage(options.label),
	);
	label.id = uiId();
	if (options.spill) label.prepend(spillGlyph());
	const track = element("div", "kf-gauge__track");
	const fill = element("div", "kf-gauge__fill");
	const reading = element("span", "kf-gauge__reading");
	const danger = icon(12, sentimentGlyph(false));
	const display = element("span", "kf-gauge__value");
	reading.append(danger, display);
	const max =
		options.max && Number.isFinite(options.max) && options.max > 0
			? options.max
			: 100;
	const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });

	track.setAttribute("role", "meter");
	track.setAttribute("aria-labelledby", label.id);
	track.setAttribute("aria-valuemin", "0");
	track.setAttribute("aria-valuemax", String(max));
	display.setAttribute("aria-hidden", "true");
	track.append(fill);
	root.append(label, track, reading);

	let shown = 0;
	let frame = 0;
	let motion: AbortController | undefined;
	function paint(value: number) {
		shown = value;
		display.textContent = numbers.format(value);
	}
	function setValue(value: number, animate = true) {
		const target = level(value, max);
		const state = gaugeState(target, options.danger, Boolean(options.spill));
		fill.classList.toggle("kf-gauge__fill--low", state === "low");
		fill.classList.toggle("kf-gauge__fill--spill", state === "spill");
		fill.style.setProperty("--v", `${(target / max) * 100}%`);
		danger.toggleAttribute("hidden", state !== "low");
		track.setAttribute("aria-valuenow", String(target));
		if (state === "low")
			track.setAttribute(
				"aria-valuetext",
				formatMessage("gaugeLow", { value: numbers.format(target) }),
			);
		else track.removeAttribute("aria-valuetext");

		cancelAnimationFrame(frame);
		motion?.abort();
		if (
			!animate ||
			isMotionReduced() ||
			!root.isConnected ||
			shown === target
		) {
			paint(target);
			return;
		}

		const timing = getComputedStyle(fill).getPropertyValue("--dur-slow").trim();
		const duration =
			Number.parseFloat(timing) * (timing.endsWith("ms") ? 1 : 1000);
		const from = shown;
		const start = performance.now();
		motion = new AbortController();
		const finish = () => {
			cancelAnimationFrame(frame);
			motion?.abort();
			paint(target);
		};
		watchMotion(() => {
			if (isMotionReduced()) finish();
		}, motion.signal);
		function count(now: number) {
			const progress = (now - start) / duration;
			if (progress >= 1 || !root.isConnected) finish();
			else {
				const value = from + (target - from) * Math.max(0, progress);
				paint(Number.isInteger(target) ? Math.round(value) : value);
				frame = requestAnimationFrame(count);
			}
		}
		frame = requestAnimationFrame(count);
	}
	setValue(options.value, false);
	return { root, setValue };
}
