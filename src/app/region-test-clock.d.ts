interface Window {
	/** Optional manual source for the simulation clock in browser-test builds. */
	kinfallTestClock?: {
		now: number;
		/** Draw the still portraits: off in browser tests unless one asks, as a second engine is slow on software WebGL. */
		portraits?: boolean;
		/** Start a new game with the player's two companions: off in browser tests unless one asks. */
		companions?: boolean;
		/** The hour a new game starts at, so a test can reach dawn or dusk without crossing the day. */
		hour?: number;
		/** No scripted dusk pack and no scripted raiders: a scenario about something else is not paused by a fight. */
		calm?: boolean;
		/** The world seed of a new game's wandering bands: without one, browser tests keep the scripted pack and raiders. */
		roamSeed?: number;
		/** The world seed of a new game's generated Broad: without one it is drawn, so a test can compare two worlds. */
		worldSeed?: number;
		/** Turns where a new game arrives (`chooseArrival`), so a capture can show two arrivals. */
		arrivalSeed?: number;
		/** Once the history has run, the lead steps to the settlement nearest to where the game began: the history playthrough. */
		atHistory?: boolean | "camp" | "hamlet" | "village" | "ruin" | "far";
		/** A new game starts at the region's start by the river, as before arrivals were chosen: the map tests. */
		atStart?: boolean;
		/** A new game starts on dry ground 40 m west of the deep water of the start river: the swim test. */
		byWater?: boolean;
	};
}
