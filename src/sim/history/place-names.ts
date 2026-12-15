import { seededRandom } from "../random";

/**
 * The name of a settlement, drawn from the world seed and the camp index (docs/design/world-history.md): two parts, a
 * stem and an ending, so a name reads as English ("Ashwick", "Wrenford"). Pure; the same world always names its camps
 * the same, and no two camps of one world share a name, because the camp index walks the whole table by a step that
 * shares no factor with its size.
 */
const stems = [
	"Ash",
	"Birch",
	"Brack",
	"Cinder",
	"Crow",
	"Dun",
	"Elder",
	"Fern",
	"Gale",
	"Hazel",
	"Iron",
	"Kestrel",
	"Lark",
	"Marl",
	"Nettle",
	"Oak",
	"Pike",
	"Quill",
	"Rook",
	"Sedge",
	"Thorn",
	"Umber",
	"Wren",
	"Yarrow",
] as const;
const endings = [
	"wick",
	"ford",
	"stead",
	"mere",
	"holt",
	"combe",
	"field",
	"bury",
	"worth",
	"hythe",
	"ley",
	"barrow",
	"dale",
	"hurst",
	"moor",
	"wold",
] as const;

const size = stems.length * endings.length;
/** Odd and not a multiple of 3, so coprime with 384 = 2^7 * 3. */
const step = 211;

export function campName(worldSeed: number, camp: number): string {
	const offset = Math.floor(
		seededRandom((worldSeed >>> 0) ^ 0x5bd1e995)() * size,
	);
	const at = (offset + (camp % size) * step) % size;
	return `${stems[at % stems.length]}${endings[Math.floor(at / stems.length)]}`;
}
