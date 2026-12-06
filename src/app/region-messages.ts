import type { FieldEvent } from "../sim/field-orders";
import type { PlainMessage } from "../ui/catalogs/format-message";

/** The journal line each field event writes. */
export const messages = {
	arrived: "hudEventArrival",
	ordered: "hudEventOrder",
	reached: "hudEventReached",
	wood: "hudEventWood",
	open: "hudEventOpen",
	search: "hudEventSearch",
	carry: "hudEventCarry",
	examine: "hudEventExamine",
} as const satisfies Record<FieldEvent, PlainMessage>;
