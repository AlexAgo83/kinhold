interface Window {
	/** Optional manual source for the simulation clock in browser-test builds. */
	kinfallTestClock?: {
		now: number;
		/** Draw the still portraits: off in browser tests unless one asks, as a second engine is slow on software WebGL. */
		portraits?: boolean;
		/** Start a new game with the player's two companions: off in browser tests unless one asks. */
		companions?: boolean;
	};
}
