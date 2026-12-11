/** What the flora builder knows, for the `data-flora-pending` signal of the canvas. */
export type FloraProgress = {
	/** The plant models are still loading. */
	preparing: boolean;
	/** Vegetation is on (a finish of zero draws none). */
	enabled: boolean;
	/** The ground revision the last plan was made for, if any. */
	planned: number | undefined;
	/** The current ground revision. */
	revision: number;
	/** Batches still waiting to be built. */
	queued: number;
};

/**
 * True while plants are still to appear: the models load, no plan covers the current ground yet, or a
 * batch waits to be built. False once the queue is empty for the ground as it stands, and for good when
 * vegetation is off.
 */
export function floraPending({
	preparing,
	enabled,
	planned,
	revision,
	queued,
}: FloraProgress) {
	if (!enabled) return false;
	return preparing || planned !== revision || queued > 0;
}
