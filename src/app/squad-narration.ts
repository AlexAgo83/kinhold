import type { ChronicleEntry, Memory } from "../sim/squad-memory";
import type { Translator } from "../ui/catalogs/format-message";

const names = { 1: "varn", 2: "ilse", 3: "odo", 4: "ness" } as const;

export function squadName(id: number) {
	return names[id as keyof typeof names] ?? "squadMember";
}

let leadGender: "feminine" | "masculine" | undefined;

/** The player's own character leads the squad as member 1, with the body chosen in the creator. */
export function setLeadGender(gender: "feminine" | "masculine") {
	leadGender = gender;
}

export function squadGender(id: number) {
	if (id === 1 && leadGender) return leadGender;
	if (id === 2 || id === 4) return "feminine";
	if (id === 1 || id === 3) return "masculine";
	return "other";
}

export function memoryMessage({ speaker, kind, leftBehind }: Memory) {
	const voice =
		speaker % 3 === 1 ? "plain" : speaker % 3 === 2 ? "warm" : "dry";
	return leftBehind === undefined
		? (`squadMemory_${kind}_${voice}` as const)
		: "squadWitnessedLeave";
}

export function squadNarration(
	{ formatMessage }: Translator,
	entry: ChronicleEntry,
) {
	if (entry.kind === "refusal") {
		const other = formatMessage(squadName(entry.other));
		return {
			line: formatMessage("squadSays", {
				name: formatMessage(squadName(entry.speaker)),
				line: formatMessage(`squadRefusal_${entry.reason}`, { other }),
			}),
			cause: formatMessage("squadCause", {
				cause: formatMessage(`squadRefusalCause_${entry.reason}`),
				tick: String(entry.tick),
			}),
		};
	}
	const { memory, kind } = entry;
	const other = formatMessage(squadName(memory.other));
	const subject =
		memory.leftBehind === undefined
			? ""
			: formatMessage(squadName(memory.leftBehind));
	const values = {
		other,
		subject,
		otherGender: squadGender(memory.other),
		otherKey: squadName(memory.other),
	};
	const cause = memory.captivity
		? formatMessage(
				memory.kind === "savedMe" || memory.kind === "savedAlly"
					? "failureRescueCause"
					: "failureLeaveCause",
				values,
			)
		: memory.leftBehind === undefined
			? formatMessage(`squadCause_${memory.kind}`, values)
			: formatMessage("squadCauseWitnessedLeave", values);
	const quote =
		kind === "memory"
			? formatMessage(memoryMessage(memory), values)
			: kind === "betrayal" && memory.captivity
				? formatMessage("failureLeaveStory", { other })
				: kind === "return" || kind === "betrayal"
					? formatMessage(`squadStory_${kind}`, { other })
					: formatMessage(
							kind === "desertion"
								? "squadDesertion"
								: entry.kind === "warning" && entry.count === 2
									? "squadWarningFinal"
									: "squadWarning",
						);
	const tick = String(memory.tick);
	return {
		line: formatMessage("squadSays", {
			name: formatMessage(squadName(memory.speaker)),
			line: quote,
		}),
		cause:
			memory.fallTick === undefined
				? formatMessage("squadCause", { cause, tick })
				: formatMessage("squadFallCause", {
						cause,
						tick,
						fall: String(memory.fallTick),
					}),
	};
}
