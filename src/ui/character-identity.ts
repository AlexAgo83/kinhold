import type { PlainMessage } from "./catalogs/format-message";
import type { SheetIdentity, SheetMember } from "./character-sheet-model";

type Labels<Key extends string> = Record<
	Key,
	Record<SheetMember["body"], PlainMessage>
>;

export const origins = {
	thistlewake: {
		man: "sheetOriginThistlewake",
		woman: "sheetOriginThistlewake",
	},
	gleaner: { man: "sheetOriginGleaner", woman: "sheetOriginGleanerWoman" },
	ferryman: { man: "sheetOriginFerryman", woman: "sheetOriginFerrymanWoman" },
} as const satisfies Labels<SheetIdentity["origin"]>;

export const trades = {
	scout: { man: "sheetTradeScout", woman: "sheetTradeScoutWoman" },
	herbalist: { man: "sheetTradeHerbalist", woman: "sheetTradeHerbalist" },
	carpenter: { man: "sheetTradeCarpenter", woman: "sheetTradeCarpenterWoman" },
	hunter: { man: "sheetTradeHunter", woman: "sheetTradeHunterWoman" },
} as const satisfies Labels<SheetIdentity["trade"]>;
