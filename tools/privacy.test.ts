import { existsSync, readFileSync } from "node:fs";
import { isIP } from "node:net";
import { expect, test } from "vitest";
import { repositoryFiles } from "./repository-files.mjs";

const termsPath = ".privacy-terms";
const homePath =
	/(?:^|[^\w])(?:\/(?:home|Users)\/[^\s/"'`]+|\/root\/[^\s/"'`]+|[a-z]:[\\/]+(?:Users|Documents and Settings)[\\/]+[^\s\\/"'`]+|~[a-z][\w.-]*\/)/i;
const emailAddress = /\b[a-z\d._%+-]+@[a-z\d.-]+\.[a-z]{2,}\b/i;
const privateDomain =
	/\b[a-z\d][a-z\d-]*(?:\.[a-z\d][a-z\d-]*)*\.(?:local|lan|internal|corp|intranet|home|localdomain)\b(?![\w-]|\.[\w-])/i;

function isPrivateAddress(text: string): boolean {
	const ipv4 = text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) ?? [];
	if (
		ipv4.some((value) => {
			if (isIP(value) !== 4) return false;
			const [first = 0, second = 0] = value.split(".").map(Number);
			return (
				first === 10 ||
				first === 127 ||
				first === 0 ||
				(first === 172 && second >= 16 && second <= 31) ||
				(first === 192 && second === 168) ||
				(first === 169 && second === 254) ||
				(first === 100 && second >= 64 && second <= 127)
			);
		})
	)
		return true;

	const ipv6 = text.match(/(?<![\w:])[a-f\d:]{3,}(?![\w:])/gi) ?? [];
	return ipv6.some(
		(value) => isIP(value) === 6 && /^(?:f[cd]|fe[89ab]|::[1]$)/i.test(value),
	);
}

test("keeps private identifiers out of repository files", () => {
	const terms = existsSync(termsPath)
		? readFileSync(termsPath, "utf8")
				.split(/\r?\n/)
				.map((term) => term.trim().toLowerCase())
				.filter(Boolean)
		: [];
	const violations: string[] = [];
	for (const path of repositoryFiles()) {
		const bytes = readFileSync(path);
		const text = bytes.includes(0)
			? path
			: `${path}\n${bytes.toString("utf8")}`;
		const findings = [
			homePath.test(text) && "absolute home path",
			privateDomain.test(text) && "private network name",
			emailAddress.test(text) && "email address",
			isPrivateAddress(text) && "private network address",
			terms.some((term) => text.toLowerCase().includes(term)) &&
				"local private term",
		].filter(Boolean);
		if (findings.length) violations.push(`${path}: ${findings.join(", ")}`);
	}
	expect(violations).toEqual([]);
});
