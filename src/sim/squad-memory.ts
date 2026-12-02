const strengths = {
	savedMe: 48,
	dressedWreckWound: 48,
	savedAlly: 40,
	abandonedMe: -48,
	leftAlly: -36,
	tookShare: -36,
	sharedRations: 32,
	sawAllyFall: -12,
	setOutToRescue: 32,
	ralliedMe: 16,
} as const;

type MemoryKind = keyof typeof strengths;
export type Memory = {
	kind: MemoryKind;
	speaker: number;
	other: number;
	tick: number;
	fallTick?: number;
	captivity?: boolean;
	leftBehind?: number;
};

export type SquadNotice =
	| { kind: "warning"; memory: Memory; count: number }
	| { kind: "desertion"; memory: Memory }
	| {
			kind: "refusal";
			speaker: number;
			other: number;
			reason: "bond" | "fear" | "distrust";
			tick: number;
	  };

export type ChronicleEntry =
	| { kind: "memory"; memory: Memory }
	| { kind: "return"; memory: Memory }
	| { kind: "betrayal"; memory: Memory }
	| SquadNotice;

const clamp = (value: number, min: number, max: number) =>
	Math.max(min, Math.min(max, value));

export function createSquadMemory(
	roster: readonly { id: number; resolve: number; leader?: boolean }[],
) {
	const members = new Map(
		roster.map(({ id, resolve, leader }) => [
			id,
			{
				id,
				courage: resolve,
				obedience: leader ? 65 : 48,
				loyalty: 55,
				protectiveness: leader ? 65 : 50,
				warnings: [] as Memory[],
				deserted: false,
				fleeting: [] as Memory[],
				lasting: [] as Memory[],
			},
		]),
	);
	const chronicle: ChronicleEntry[] = [];

	function decay(memory: Memory, tick: number) {
		const strength = strengths[memory.kind];
		return (
			Math.sign(strength) *
			Math.max(0, Math.abs(strength) - Math.floor((tick - memory.tick) / 5))
		);
	}

	function observe(memory: Memory) {
		const member = members.get(memory.speaker);
		if (!member || member.deserted) return;
		member.fleeting = member.fleeting.filter((event) =>
			decay(event, memory.tick),
		);
		const matching = member.fleeting.filter(
			(event) => event.kind === memory.kind && event.other === memory.other,
		);
		const weight = matching.reduce<number>(
			(total, event) => total + decay(event, memory.tick),
			strengths[memory.kind],
		);
		if (Math.abs(weight) < 30) {
			member.fleeting.push(memory);
			return;
		}
		member.fleeting = member.fleeting.filter(
			(event) => !matching.includes(event),
		);
		for (const event of [...matching, memory]) {
			member.lasting.push(event);
			chronicle.push({ kind: "memory", memory: event });
		}
	}

	function opinion(speaker: number, other: number, tick: number) {
		const member = members.get(speaker);
		if (!member) return 0;
		const lasting = member.lasting.reduce(
			(total, memory) =>
				total +
				(memory.other === other &&
				(memory.kind !== "leftAlly" || memory.leftBehind !== undefined)
					? strengths[memory.kind]
					: 0),
			0,
		);
		const recent = member.fleeting.reduce(
			(total, memory) =>
				total + (memory.other === other ? decay(memory, tick) : 0),
			0,
		);
		return clamp(lasting + recent, -100, 100);
	}

	return {
		observe,
		opinion,
		story(kind: "return" | "betrayal", memory: Memory) {
			chronicle.push({ kind, memory });
		},
		refuse(notice: Extract<SquadNotice, { kind: "refusal" }>) {
			chronicle.push(notice);
		},
		warn(memory: Memory) {
			const member = members.get(memory.speaker);
			if (!member || member.deserted) return;
			member.loyalty = Math.max(0, member.loyalty - 20);
			member.warnings.push(memory);
			chronicle.push({
				kind: "warning",
				memory,
				count: member.warnings.length,
			});
			if (member.warnings.length === 2) {
				member.deserted = true;
				chronicle.push({ kind: "desertion", memory });
			}
		},
		member(id: number) {
			return members.get(id);
		},
		snapshot(tick: number) {
			return {
				chronicle: [...chronicle],
				members: [...members.values()].map(
					({ fleeting: _fleeting, lasting, warnings, ...member }) => ({
						...member,
						warnings: [...warnings],
						relations: [...new Set(lasting.map((memory) => memory.other))]
							.map((other) => ({
								other,
								opinion: opinion(member.id, other, tick),
								memories: lasting
									.filter((memory) => memory.other === other)
									.map((memory) => ({
										...memory,
										strength: strengths[memory.kind],
									})),
							}))
							.filter(({ opinion }) => Math.abs(opinion) >= 30),
					}),
				),
			};
		},
	};
}
