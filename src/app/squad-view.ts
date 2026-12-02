import type { CombatSnapshot } from "../sim/combat";
import type { SquadSnapshot } from "../sim/combat-squad";
import type { Translator } from "../ui/catalogs/format-message";
import type { SquadView } from "../ui/squad-panel";
import { memoryMessage, squadName, squadNarration } from "./squad-narration";

const identities = {
	1: { role: "scout", homeKey: "lanternfell", color: "#5b6b3a" },
	2: { role: "mender", homeKey: "saltmeadow", color: "#a75d49" },
	3: { role: "porter", homeKey: "furrow", color: "#527279" },
	4: { role: "scout", homeKey: "furrow", color: "#876a47" },
} as const;

export function squadView(
	translator: Translator,
	squad: SquadSnapshot,
	fighters: CombatSnapshot["fighters"],
): SquadView {
	const { formatMessage } = translator;
	const name = (id: number) => formatMessage(squadName(id));
	const hints: SquadView["hints"][number][] = [];
	const speak = (key: string, speaker: number, line: string) =>
		hints.push({
			key,
			line: formatMessage("squadSays", { name: name(speaker), line }),
		});
	if (squad.options.length && squad.fallen.length === 0)
		speak("orders", 2, formatMessage("squadHintOrders"));
	const fallen = squad.fallen[0];
	if (fallen !== undefined) {
		const witness = squad.members.find(({ id }) => !squad.fallen.includes(id));
		if (witness)
			speak(
				"down",
				witness.id,
				formatMessage("squadHintDown", { other: name(fallen) }),
			);
	}
	const bond = squad.chronicle.find((entry) => entry.kind === "return");
	if (bond) speak("bond", bond.memory.speaker, formatMessage("squadHintBond"));
	const warning = squad.chronicle.find((entry) => entry.kind === "warning");
	if (warning)
		speak("warning", warning.memory.speaker, formatMessage("squadHintWarning"));

	return {
		hints,
		options: squad.options.map(({ id, injured, share, companions }) => ({
			id,
			label: name(id),
			share,
			injured: injured.map((id) => ({ id, label: name(id) })),
			companions: companions.map((companion) => ({
				...companion,
				label: name(companion.id),
			})),
		})),
		chronicle: squad.chronicle.map((entry) =>
			squadNarration(translator, entry),
		),
		portraits: squad.members.flatMap(({ id, relations, deserted }) => {
			const fighter = fighters.find((entry) => entry.id === id);
			const identity = identities[id as keyof typeof identities];
			if (!fighter || !identity) return [];
			const outcome = squad.resolved.find(([target]) => target === id)?.[1];
			const state =
				deserted || (fighter.phase === "down" && outcome !== "rescued")
					? "breaking"
					: fighter.morale === "steady"
						? "calm"
						: fighter.morale === "shaken"
							? "shaken"
							: "breaking";
			return [
				{
					id,
					...identity,
					name: squadName(id),
					status: deserted
						? "squadDeserted"
						: outcome === "rescued"
							? "squadRescued"
							: outcome === "left"
								? "squadLeft"
								: fighter.phase === "down"
									? "squadDown"
									: undefined,
					state,
					composure:
						state === "breaking" && (deserted || fighter.phase === "down")
							? 0
							: fighter.resolve,
					bonds: relations.map(({ other, opinion, memories }) => ({
						name: squadName(other),
						strength: Math.abs(opinion),
						grudge: opinion < 0,
						note: {
							first: squadName(id),
							second: squadName(other),
							relation: opinion < 0 ? "resentment" : "squadTrust",
							state: opinion < 0 ? "breaking" : "calm",
							memories: memories.map((memory) => ({
								strength: Math.abs(memory.strength),
								helped: memory.strength > 0,
								message: memoryMessage(memory),
								values: {
									other: name(other),
									subject:
										memory.leftBehind === undefined
											? ""
											: name(memory.leftBehind),
								},
							})),
						},
					})),
				},
			];
		}),
	};
}
