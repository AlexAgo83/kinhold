// The measures of Thistlewake's baked square, kept after the square itself was deleted (M-2067). The tools that
// compare the generated ground with the baked one (thistlewake-profile.mjs, flora-density.mjs) read them from
// tools/reference/thistlewake-baked.json: `grid` (cells and metres a cell of a baked tile), `profile` (the five
// relief measures of baked tiles 1,1, 0,0 and 2,-1) and `flora` (plants per hectare and patchiness by kind over
// tiles 0,0 to 1,1). They were written by those tools from the baked data before it was deleted.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const file = join(
	dirname(fileURLToPath(import.meta.url)),
	"reference",
	"thistlewake-baked.json",
);

/** The stored reference: `{ grid, profile, flora }`. */
export const bakedReference = JSON.parse(readFileSync(file, "utf8"));
