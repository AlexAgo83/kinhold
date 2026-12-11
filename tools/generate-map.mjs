import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { mapDocument } from "./code-map.mjs";
import { repositoryFiles } from "./repository-files.mjs";

const path = "docs/map.md";
const content = mapDocument(repositoryFiles());
if (!existsSync(path) || readFileSync(path, "utf8") !== content)
	writeFileSync(path, content);
