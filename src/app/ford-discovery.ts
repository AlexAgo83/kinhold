import type { FerrySnapshot } from "../sim/ferry-survivors";
import type { Translator } from "../ui/catalogs/format-message";
import { squadName } from "./squad-narration";

type Cue = {
	kind: "bond" | "grudge" | "need" | "chronicle";
	member?: number;
};

export function fordDiscovery(repaint: () => void) {
	const seen = new Set<Cue["kind"]>();
	const waiting: Cue[] = [];
	let current: Cue | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;

	function next() {
		current = waiting.shift();
		if (!current) return;
		timer = setTimeout(() => {
			next();
			repaint();
		}, 6000);
	}

	function notice(cue: Cue) {
		if (seen.has(cue.kind)) return;
		seen.add(cue.kind);
		waiting.push(cue);
	}

	return {
		reset() {
			clearTimeout(timer);
			seen.clear();
			waiting.length = 0;
			current = undefined;
		},
		update(view: FerrySnapshot, needsCare: boolean, enabled: boolean) {
			if (!enabled) return;
			if (needsCare || view.food <= view.memories.members.length)
				notice({ kind: "need" });
			if (view.events.length) notice({ kind: "chronicle" });
			for (const { id, relations } of view.memories.members)
				for (const { opinion } of relations)
					notice({ kind: opinion < 0 ? "grudge" : "bond", member: id });
			if (!current) next();
		},
		view({ formatMessage }: Translator) {
			if (!current) return {};
			const { kind, member } = current;
			const line =
				kind === "need"
					? formatMessage("fordDiscoveryNeed")
					: kind === "chronicle"
						? formatMessage("fordDiscoveryChronicle")
						: formatMessage("squadSays", {
								name: formatMessage(squadName(member ?? 1)),
								line: formatMessage(
									kind === "bond" ? "fordDiscoveryBond" : "fordDiscoveryGrudge",
								),
							});
			return { kind, member, line };
		},
	};
}
