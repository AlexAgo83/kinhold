import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { codeMapSourceFiles, mapDocument } from "./code-map.mjs";

const path = "docs/map.md";
const content = mapDocument(codeMapSourceFiles());
if (!existsSync(path) || readFileSync(path, "utf8") !== content)
	writeFileSync(path, content);
