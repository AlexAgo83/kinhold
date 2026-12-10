import "./health.css";

/** The step of the shared health scale a 0 to 100 value falls on: every health bar colours its fill by it. */
export function healthLevel(value: number) {
	return value < 40 ? "critical" : value < 80 ? "hurt" : "healthy";
}
