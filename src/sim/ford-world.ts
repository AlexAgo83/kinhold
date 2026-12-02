import {
	createWorldMap,
	MAP_SIDE,
	type Position,
	randomIndex,
} from "./world-map.ts";

type Stock = { food: number; visible: boolean };
type Store = { position: Position; stock: Stock };

export type FordContent = {
	sideMeters: number;
	river: { maxBankWidth: number; fordRadius: number };
	ford: Position;
	village: Store;
	tollPost: Store;
	raiderCamp: { position: Position; food: number };
	ruin: Position;
	overlook: Position;
	wolfDen: Position;
	huntingGround: Position;
	villagerGroups: readonly {
		count: number;
		workplace: Position;
		harvest: number;
	}[];
	raiderCount: number;
	wolfCount: number;
};

export function createFordWorld(content: FordContent, random: () => number) {
	const { maxBankWidth, fordRadius } = content.river;
	const { x: seamX, y: fordY } = content.ford;
	const banks = Array.from({ length: MAP_SIDE }, () => ({
		west: seamX - 1 - randomIndex(random, maxBankWidth),
		east: seamX + randomIndex(random, maxBankWidth),
	}));
	const map = createWorldMap(random, ({ x, y }, cost) => {
		const bank = banks[y];
		if (!bank || x < bank.west || x > bank.east) return cost;
		return Math.abs(y - fordY) <= fordRadius ? 2 : Infinity;
	});
	return {
		map,
		cellMeters: content.sideMeters / MAP_SIDE,
		sideMeters: content.sideMeters,
	};
}
