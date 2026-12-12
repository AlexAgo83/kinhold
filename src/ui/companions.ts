import {
	hairColours,
	randomSkinLayers,
	skinColours,
	withColours,
} from "./character-colours";
import type { Character } from "./character-creator";

/** First names for the two companions; they are proper names, the same in every language. */
const companionNames = [
	"Isaure",
	"Brann",
	"Maëlle",
	"Corentin",
	"Ysolde",
	"Aubin",
	"Tiphaine",
	"Gwenn",
	"Lowen",
	"Perrin",
];

/** The face, hair and beard styles the figure files carry; both bodies share their names. */
export const figureStyles = {
	heads: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"].map(
		(letter) => `face-${letter}`,
	),
	hairs: [
		"buzz",
		"parted",
		"long",
		"buns",
		"tail",
		"braid",
		"topknot",
		"fringe",
		"crest",
		"undercut",
		"plaits",
	],
	beards: ["full"],
};

const origins = ["thistlewake", "gleaner", "ferryman"] as const;
const trades = ["scout", "herbalist", "carpenter", "hunter"] as const;

/** Small deterministic generator: the same seed always gives the same company. */
function generator(seed: number) {
	let state = (seed * 2654435761) >>> 0 || 1;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A stable seed from a text, for a game that has none yet. */
export function seedFrom(text: string) {
	let hash = 2166136261;
	for (const character of text)
		hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0;
	return hash;
}

/**
 * The player's two companions, drawn from the game's seed: body, name, face, build, tone, origin and
 * trade, with the starting garments. They stay editable in the creator.
 */
export function generateCompanions(seed: number, taken: string[] = []) {
	const next = generator(seed);
	const pick = <T>(list: readonly T[]) =>
		list[Math.floor(next() * list.length)] as T;
	const around = (spread: number) => 1 + (next() * 2 - 1) * spread;
	const used = new Set(taken);
	return [0, 1].map((): Character => {
		const body = next() < 0.5 ? "man" : "woman";
		const free = companionNames.filter((name) => !used.has(name));
		const name = pick(free.length ? free : companionNames);
		used.add(name);
		const hair = pick(figureStyles.hairs);
		return {
			name,
			body,
			proportions: {
				build: Math.round((next() * 1.2 - 0.6) * 100) / 100,
				height: Math.round(around(0.06) * 100) / 100,
				legs: Math.round(around(0.04) * 100) / 100,
				arms: Math.round(around(0.04) * 100) / 100,
				shoulders: Math.round(around(0.05) * 100) / 100,
				head: Math.round(around(0.04) * 100) / 100,
			},
			head: pick(figureStyles.heads),
			hair,
			beard:
				body === "man" && next() < 0.4 ? pick(figureStyles.beards) : undefined,
			worn: [],
			skinColour: skinColours[Math.floor(next() * skinColours.length)],
			hairColour: hairColours[Math.floor(next() * hairColours.length)],
			origin: pick(origins),
			trade: pick(trades),
			skinLayers: randomSkinLayers(next, body === "man"),
		};
	});
}

/** A first name from the pool that nobody in `taken` carries, drawn with `next` (chance unless a test seeds it). */
export function drawName(
	taken: readonly string[],
	next: () => number = Math.random,
) {
	const used = new Set(taken.map((name) => name.toLowerCase()));
	const free = companionNames.filter((name) => !used.has(name.toLowerCase()));
	const pool = free.length ? free : companionNames;
	return pool[Math.floor(next() * pool.length)] as string;
}

/** Gives a companion who ended up with a name already taken in the group a free one from the pool. */
export function distinctNames(members: Character[]) {
	const taken = new Set(members.map(({ name }) => name.toLowerCase()));
	const seen = new Set<string>();
	for (const member of members) {
		if (seen.has(member.name.toLowerCase())) {
			const free = companionNames.find(
				(name) => !taken.has(name.toLowerCase()),
			);
			if (free) {
				member.name = free;
				taken.add(free.toLowerCase());
			}
		}
		seen.add(member.name.toLowerCase());
	}
}

const companyKey = "kinfall.company";
const characterKey = "kinfall.character";

type StoredCompany = { seed: number; members: Character[] };

const isCharacter = (value: unknown): value is Character =>
	typeof (value as Character | null)?.name === "string";

function read(key: string): unknown {
	try {
		return JSON.parse(localStorage.getItem(key) ?? "null");
	} catch {
		return null;
	}
}

/** The player's character and the seeded companions, as the creator last saved them or as they would be drawn now. */
export function storedCompany(): StoredCompany | undefined {
	const stored = read(companyKey) as StoredCompany | null;
	if (
		stored &&
		Number.isSafeInteger(stored.seed) &&
		Array.isArray(stored.members) &&
		stored.members.length === 3 &&
		stored.members.every(isCharacter)
	)
		return { ...stored, members: stored.members.map(withColours) };
	const stale = read(characterKey);
	if (!isCharacter(stale)) return undefined;
	const leader = withColours(stale);
	const seed = seedFrom(leader.name);
	return {
		seed,
		members: [leader, ...generateCompanions(seed, [leader.name])],
	};
}

export function saveCompany(company: StoredCompany) {
	try {
		localStorage.setItem(companyKey, JSON.stringify(company));
		localStorage.setItem(characterKey, JSON.stringify(company.members[0]));
	} catch {
		// The game can still start in the current session.
	}
}
