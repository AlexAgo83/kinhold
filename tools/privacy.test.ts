import {
	closeSync,
	existsSync,
	openSync,
	readFileSync,
	readSync,
} from "node:fs";
import { isIP } from "node:net";
import { expect, test } from "vitest";
import { repositoryFiles } from "./repository-files.mjs";

const termsPath = ".privacy-terms";
const homePath =
	/(?:^|[^\w])(?:\/(?:home|Users)\/[^\s/"'`]+|\/root\/[^\s/"'`]+|[a-z]:[\\/]+(?:Users|Documents and Settings)[\\/]+[^\s\\/"'`]+|~[a-z][\w.-]*\/)/i;
const emailAddress = /\b[a-z\d._%+-]+@[a-z\d.-]+\.[a-z]{2,}\b/i;
const privateDomain =
	/\b[a-z\d][a-z\d-]*(?:\.[a-z\d][a-z\d-]*)*\.(?:local|lan|internal|corp|intranet|home|localdomain)\b(?![\w-]|\.[\w-])/i;

const privateDomainHint =
	/\.(?:local|lan|internal|corp|intranet|home|localdomain)\b/i;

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

	// Only unique local, link local or loopback addresses are private: skip the full search when none can start.
	if (!/(?<![\w:])(?:f[cd]|fe[89ab]|::[1])/i.test(text)) return false;
	const ipv6 = text.match(/(?<![\w:])[a-f\d:]{3,}(?![\w:])/gi) ?? [];
	return ipv6.some(
		(value) => isIP(value) === 6 && /^(?:f[cd]|fe[89ab]|::[1]$)/i.test(value),
	);
}

// The file list is read once for the whole file, and the scan runs in thirds: each test stays far inside its budget
// when a worker is loaded, and every repository file is checked by exactly one third.
const files = repositoryFiles();
const terms = existsSync(termsPath)
	? readFileSync(termsPath, "utf8")
			.split(/\r?\n/)
			.map((term) => term.trim().toLowerCase())
			.filter(Boolean)
	: [];

test.each([
	[0, 3],
	[1, 3],
	[2, 3],
] as const)(
	"keeps private identifiers out of repository files (part %i of %i)",
	(part, parts) => {
		const violations: string[] = [];
		const prefix = Buffer.alloc(4096);
		for (const [index, path] of files.entries()) {
			if (index % parts !== part) continue;
			// A NUL byte identifies a binary. Check the prefix first to avoid reading large assets.
			const descriptor = openSync(path, "r");
			let bytes: Buffer;
			try {
				const length = readSync(descriptor, prefix, 0, prefix.length, 0);
				const first = prefix.subarray(0, length);
				bytes =
					length < prefix.length || first.includes(0)
						? first
						: readFileSync(descriptor);
			} finally {
				closeSync(descriptor);
			}
			const text = bytes.includes(0)
				? path
				: `${path}\n${bytes.toString("utf8")}`;
			const findings = [
				homePath.test(text) && "absolute home path",
				// Cheap substring checks first: the full patterns are the slow part of the scan.
				privateDomainHint.test(text) &&
					privateDomain.test(text) &&
					"private network name",
				text.includes("@") && emailAddress.test(text) && "email address",
				isPrivateAddress(text) && "private network address",
				terms.some((term) => text.toLowerCase().includes(term)) &&
					"local private term",
			].filter(Boolean);
			if (findings.length) violations.push(`${path}: ${findings.join(", ")}`);
		}
		expect(violations).toEqual([]);
	},
);
