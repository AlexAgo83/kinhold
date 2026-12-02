import type { LocalizedText, Translator } from "../catalogs/format-message";
import type { Motion } from "../motion";
import { slowMotionMs } from "../tokens";
import { element, setLabelAttribute, setText } from "./dom";
import { spillGlyph } from "./glyph";
import { gaugeState, limitLevel } from "./state";
import "./gauge.css";

interface GaugeOptions {
	label: LocalizedText;
	value: number;
	dangerBelow?: number;
	spill?: boolean;
}

export function createGauge(
	{ locale, formatMessage }: Translator,
	motion: Motion,
	options: GaugeOptions,
) {
	const { label, dangerBelow = 30, spill = false } = options;
	const node = element("div", "kf-gauge");
	const caption = element("span", "kf-gauge__label", label);
	if (spill) caption.prepend(spillGlyph());
	const track = element("div", "kf-gauge__track");
	const fill = element("div", "kf-gauge__fill");
	const figure = element("span", "kf-gauge__value");
	const number = new Intl.NumberFormat(locale);
	const meter = element("meter");
	meter.className = "kf-visually-hidden";
	meter.min = 0;
	meter.max = 100;
	setLabelAttribute(meter, "aria-label", label);
	figure.setAttribute("aria-hidden", "true");
	track.setAttribute("aria-hidden", "true");
	track.append(fill);
	node.append(caption, track, figure, meter);

	let displayed = limitLevel(options.value);
	let frame = 0;
	let unsubscribe: (() => void) | undefined;

	function show(value: number): void {
		displayed = value;
		setText(
			figure,
			formatMessage("gaugeValue", { value: number.format(Math.round(value)) }),
		);
	}

	function stop(): void {
		cancelAnimationFrame(frame);
		unsubscribe?.();
		unsubscribe = undefined;
	}

	function setValue(value: number, animate = true): void {
		stop();
		const target = limitLevel(value);
		const state = gaugeState(target, dangerBelow, spill);
		meter.value = target;
		fill.style.setProperty("--v", `${target}%`);
		fill.classList.toggle("kf-gauge__fill--low", state.low);
		fill.classList.toggle("kf-gauge__fill--spill", state.spill);
		if (!animate || motion.reduced() || displayed === target) {
			show(target);
			return;
		}
		const from = displayed;
		const started = performance.now();
		unsubscribe = motion.subscribe((reduced) => {
			if (!reduced) return;
			stop();
			show(target);
		});
		function count(now: number): void {
			const progress = Math.min(1, (now - started) / slowMotionMs);
			show(from + (target - from) * progress);
			if (progress < 1 && node.isConnected)
				frame = requestAnimationFrame(count);
			else stop();
		}
		frame = requestAnimationFrame(count);
	}

	setValue(options.value, false);
	return { node, setValue };
}
