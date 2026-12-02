import type { CombatSnapshot } from "../sim/combat";
import type { SquadSnapshot } from "../sim/combat-squad";
import type { Translator } from "../ui/catalogs/format-message";
import type { SquadView } from "../ui/squad-panel";
import {
	memoryMessage,
	squadGender,
	squadName,
	squadNarration,
} from "./squad-narration";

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
	const casualties = new Map(squad.casualties);
	const hints: SquadView["hints"][number][] = [];
	const speak = (key: string, speaker: number, line: string) =>
		hints.push({
			key,
			line: formatMessage("squadSays", { name: name(speaker), line }),
		});
	if (squad.options.length && squad.fallen.length === 0)
		speak("orders", 2, formatMessage("squadHintOrders"));
	const captive = squad.casualties.find(
		([, state]) => state === "captured",
	)?.[0];
	const witness = squad.members.find(({ id }) => !squad.fallen.includes(id));
	const fallen = squad.fallen[0];
	if (captive !== undefined && witness) {
		speak(
			"capture",
			witness.id,
			formatMessage("failureCaptureHint", { other: name(captive) }),
		);
	} else if (captive === undefined && fallen !== undefined && witness) {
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
		day: squad.day,
		waiting: squad.waiting,
		escapees: squad.escapees.map((id) => ({ id, label: name(id) })),
		options: squad.options.map(({ id, injured, share, companions, care }) => ({
			id,
			label: name(id),
			share,
			injured: injured.map((id) => ({
				id,
				label: name(id),
				captured: casualties.get(id) === "captured",
			})),
			care: care.map((patient) => ({ ...patient, label: name(patient.id) })),
			companions: companions.map((companion) => ({
				...companion,
				label: name(companion.id),
			})),
		})),
		chronicle: squad.chronicle.map((entry) =>
			squadNarration(translator, entry),
		),
		portraits: squadPortraitView(translator, squad, fighters),
	};
}

export function squadPortraitView(
	{ formatMessage }: Translator,
	squad: Pick<SquadSnapshot, "members"> &
		Partial<Pick<SquadSnapshot, "casualties" | "resolved" | "health">>,
	fighters: CombatSnapshot["fighters"],
): SquadView["portraits"] {
	const name = (id: number) => formatMessage(squadName(id));
	const casualties = new Map(squad.casualties);
	return squad.members.flatMap(({ id, relations, deserted }) => {
		const fighter = fighters.find((entry) => entry.id === id);
		const identity = identities[id as keyof typeof identities];
		if (!identity) return [];
		const casualty = casualties.get(id);
		const outcome = squad.resolved?.find(([target]) => target === id)?.[1];
		const down = fighter?.phase === "down";
		const helpless =
			deserted ||
			casualty === "captured" ||
			casualty === "dead" ||
			casualty === "left" ||
			(down && casualty === undefined) ||
			casualty === "down";
		const state = helpless
			? "breaking"
			: fighter?.morale === "shaken"
				? "shaken"
				: !fighter || fighter.morale === "steady" || casualty
					? "calm"
					: "breaking";
		const hand =
			squad.health?.find((member) => member.id === id)?.hand ?? fighter?.hand;
		const status = {
			down: "squadDown",
			captured: outcome === "left" ? "failureCaptiveLeft" : "failureCaptured",
			left: "squadLeft",
			rescued: "squadRescued",
			escaped: "failureEscaped",
			recovered: "failureRecovered",
			dead: "failureDead",
		} as const;
		return [
			{
				id,
				...identity,
				name: squadName(id),
				status:
					deserted && casualty !== "dead"
						? "squadDeserted"
						: casualty
							? status[casualty]
							: down
								? "squadDown"
								: undefined,
				condition:
					hand === "lostHand"
						? "failureLostHand"
						: hand === "woodenHook"
							? "failureWoodenHook"
							: undefined,
				state,
				composure: helpless ? 0 : (fighter?.resolve ?? 80),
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
								otherGender: squadGender(other),
								otherKey: squadName(other),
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
	});
}
