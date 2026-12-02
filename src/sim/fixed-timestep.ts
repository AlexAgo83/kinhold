/** Advance in whole ticks using caller-supplied elapsed microseconds. */
export function createFixedTimestep(
	stepMicroseconds: number,
	step: (tick: number) => void,
): (elapsedMicroseconds: number) => void {
	if (!Number.isSafeInteger(stepMicroseconds) || stepMicroseconds <= 0) {
		throw new RangeError(
			"Step must be a positive whole number of microseconds.",
		);
	}

	let pending = 0;
	let tick = 0;
	return (elapsedMicroseconds) => {
		const total = pending + elapsedMicroseconds;
		if (
			!Number.isSafeInteger(elapsedMicroseconds) ||
			elapsedMicroseconds < 0 ||
			!Number.isSafeInteger(total)
		) {
			throw new RangeError(
				"Elapsed time must fit in a safe, nonnegative number of microseconds.",
			);
		}
		pending = total;
		while (pending >= stepMicroseconds) {
			pending -= stepMicroseconds;
			step(++tick);
		}
	};
}
