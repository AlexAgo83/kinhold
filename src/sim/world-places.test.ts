import { describe, expect, it } from "vitest";
import {
	createPlaceStates,
	heardAtStart,
	placesFromSave,
	placesToSave,
	visitPlaces,
	visitReach,
} from "./world-places";
import { places } from "./world/world-plan";

describe("the places the company knows", () => {
	it("hears the three nearest places beyond the baked square from the start, and knows no other", () => {
		// The start of the baked region is the ford, at (1030, 1030).
		const fromStart = (place: { x: number; y: number }) =>
			Math.hypot(place.x - 1030, place.y - 1030);
		const beyond = places
			.filter((place) => fromStart(place) > 2048)
			.sort((a, b) => fromStart(a) - fromStart(b))
			.slice(0, 3)
			.map(({ id }) => id);
		expect([...heardAtStart].sort()).toEqual([...beyond].sort());
		const states = createPlaceStates();
		for (const { id } of places)
			expect(states.get(id)).toBe(
				heardAtStart.includes(id) ? "heard" : "unknown",
			);
	});

	it("visits a place within reach once, whatever it was before", () => {
		const states = createPlaceStates();
		const market = places.find(({ id }) => id === "furrow-market");
		const salt = places.find(({ id }) => id === "salt-post");
		if (!market || !salt) throw new Error("plan places missing");
		expect(visitPlaces(states, market.x + visitReach + 1, market.y)).toEqual(
			[],
		);
		expect(visitPlaces(states, market.x + visitReach - 1, market.y)).toEqual([
			market,
		]);
		expect(states.get("furrow-market")).toBe("visited");
		expect(visitPlaces(states, market.x, market.y)).toEqual([]);
		expect(visitPlaces(states, salt.x, salt.y)).toEqual([salt]);
		expect(states.get("salt-post")).toBe("visited");
	});

	it("round-trips, drops unknown ids and gives the start states for a damaged field", () => {
		const states = createPlaceStates();
		states.set("the-close", "heard");
		states.set("salt-post", "visited");
		const save = placesToSave(states);
		expect(placesFromSave(save)).toEqual(states);
		expect(placesFromSave({ heard: ["nowhere", 3], visited: "x" })).toEqual(
			createPlaceStates(),
		);
		expect(placesFromSave(undefined)).toEqual(createPlaceStates());
		expect(placesFromSave(7)).toEqual(createPlaceStates());
	});
});
