import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createReadStream, readFileSync, statSync } from "node:fs";
import {
	createServer,
	type IncomingMessage,
	type ServerResponse,
} from "node:http";
import { extname, join, resolve } from "node:path";
import { voiceByteLimit } from "../src/net/playtest-protocol.ts";
import { openPlaytestStore } from "./playtest-store.ts";
import {
	asObject,
	isId,
	parseEvent,
	parseReply,
} from "./playtest-validation.ts";

const contentTypes: Record<string, string> = {
	".js": "text/javascript",
	".css": "text/css",
	".glb": "model/gltf-binary",
	".woff2": "font/woff2",
	".png": "image/png",
	".jpg": "image/jpeg",
	".webp": "image/webp",
	".svg": "image/svg+xml",
};
const accessAge = 7 * 24 * 60 * 60;
const replyLimit = Math.ceil(voiceByteLimit / 3) * 4 + 30_000;

function equal(left: string, right: string) {
	const hash = (value: string) => createHash("sha256").update(value).digest();
	return timingSafeEqual(hash(left), hash(right));
}

function headers(response: ServerResponse) {
	response.setHeader(
		"Content-Security-Policy",
		"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; media-src blob:; connect-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
	);
	response.setHeader("Strict-Transport-Security", "max-age=31536000");
	response.setHeader("Referrer-Policy", "no-referrer");
	response.setHeader("X-Content-Type-Options", "nosniff");
	response.setHeader("X-Robots-Tag", "noindex, nofollow");
	response.setHeader("Cache-Control", "no-store");
	response.setHeader(
		"Permissions-Policy",
		"microphone=(self), camera=(), geolocation=()",
	);
}

function json(response: ServerResponse, status: number, value?: unknown) {
	response.writeHead(status, { "Content-Type": "application/json" });
	response.end(value === undefined ? undefined : JSON.stringify(value));
}

async function body(request: IncomingMessage, limit: number) {
	if (request.headers["content-type"] !== "application/json") return;
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of request) {
		size += chunk.length;
		if (size > limit) {
			request.destroy();
			return;
		}
		chunks.push(chunk);
	}
	try {
		return asObject(JSON.parse(Buffer.concat(chunks).toString("utf8")));
	} catch {
		return;
	}
}

const {
	PLAYTEST_ORIGIN,
	PLAYTEST_REGION,
	PLAYTEST_DATABASE_PATH,
	PLAYTEST_INVITES,
	PLAYTEST_SIGNING_KEY,
	PLAYTEST_RELEASE,
	PORT = "4175",
} = process.env;
const origin = new URL(PLAYTEST_ORIGIN ?? "");
const local =
	origin.protocol === "http:" &&
	origin.hostname === "localhost" &&
	PLAYTEST_REGION === "local";
const build = PLAYTEST_RELEASE?.replace(/^v/, "") ?? "";
if (
	origin.origin !== PLAYTEST_ORIGIN ||
	(!local &&
		(origin.protocol !== "https:" || PLAYTEST_REGION !== "frankfurt")) ||
	!PLAYTEST_DATABASE_PATH ||
	!PLAYTEST_SIGNING_KEY ||
	PLAYTEST_SIGNING_KEY.length < 32 ||
	!/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(build)
)
	throw new Error(
		"Complete the playtest environment before starting the service.",
	);

const invites = PLAYTEST_INVITES?.split(",") ?? [];
if (
	invites.length !== 3 ||
	new Set(invites).size !== 3 ||
	invites.some((invite) => !/^[a-zA-Z0-9_-]{24,128}$/.test(invite))
)
	throw new Error("Configure three distinct invite codes in round order.");

const store = openPlaytestStore(PLAYTEST_DATABASE_PATH, !local);
const assets = resolve("dist/assets");
const shell = readFileSync("dist/index.html", "utf8");

function sign(value: string) {
	return createHmac("sha256", PLAYTEST_SIGNING_KEY ?? "")
		.update(value)
		.digest("base64url");
}

function allow(response: ServerResponse, access: string, now: number) {
	const value = `${access}.${Math.floor(now / 1000) + accessAge}`;
	response.setHeader(
		"Set-Cookie",
		`kinfall_access=${value}.${sign(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${accessAge}${local ? "" : "; Secure"}`,
	);
}

function access(request: IncomingMessage, now: number) {
	const cookie = request.headers.cookie?.match(
		/(?:^|;\s*)kinfall_access=([^;]+)/,
	)?.[1];
	const [kind, expiry, proof, extra] = cookie?.split(".") ?? [];
	if (
		!kind ||
		!proof ||
		extra !== undefined ||
		!(Number(expiry) > now / 1000) ||
		!equal(proof, sign(`${kind}.${expiry}`))
	)
		return;
	return kind;
}

function view(response: ServerResponse, state: string) {
	response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
	response.end(
		shell.replace(
			"</head>",
			`<meta name="kinfall-playtest" content="${state}"><meta name="kinfall-build" content="${build}"></head>`,
		),
	);
}

async function handle(request: IncomingMessage, response: ServerResponse) {
	headers(response);
	const now = Date.now();
	const { pathname, searchParams } = new URL(request.url ?? "/", origin);
	const kind = access(request, now);
	const round = Number(kind);
	if (request.method === "GET") {
		if (pathname === "/healthz") return json(response, 204);
		if (pathname === "/join") {
			const code = searchParams.get("invite") ?? "";
			const index = invites.findIndex((invite) => equal(invite, code));
			if (index < 0) return view(response, "closed");
			allow(response, String(index + 1), now);
			response.writeHead(303, { Location: "/" }).end();
			return;
		}
		if (pathname.startsWith("/follow-up/")) {
			const link = pathname.slice("/follow-up/".length);
			const state = isId(link) ? store.followUpState(link, now) : "gone";
			return view(response, state);
		}
		if (pathname === "/") return view(response, round ? "game" : "closed");
		// Static bundles contain the public repository's game code. The running game and intake require access.
		if (/^\/assets\/[\w.-]+$/.test(pathname)) {
			const file = join(assets, pathname.slice("/assets/".length));
			const type = contentTypes[extname(file)];
			if (type && statSync(file, { throwIfNoEntry: false })?.isFile()) {
				response.writeHead(200, {
					"Content-Type": type,
					"Cache-Control": "public, max-age=31536000, immutable",
				});
				createReadStream(file).pipe(response);
				return;
			}
		}
	}
	if (request.method !== "POST" || request.headers.origin !== origin.origin)
		return json(response, 404);
	if (pathname === "/api/playtest/follow-up") {
		const value = await body(request, replyLimit);
		const reply = value && parseReply(value);
		if (!reply || !isId(value?.link)) return json(response, 400);
		const state = store.saveFollowUp(value.link, reply, now);
		return json(
			response,
			state === "done" ? 204 : state === "waiting" ? 409 : 410,
		);
	}
	if (!round) return json(response, 404);
	if (pathname === "/api/playtest/retelling") {
		const value = await body(request, replyLimit);
		const reply = value && parseReply(value);
		if (!reply || !isId(value?.session)) return json(response, 400);
		const link = store.saveFirst(value.session, round, reply, now);
		return link
			? json(response, 200, { path: `/follow-up/${link}` })
			: json(response, 409);
	}
	if (pathname === "/api/playtest/event") {
		const value = await body(request, 2048);
		const event = parseEvent(value?.event, build);
		if (
			!event ||
			!isId(value?.install) ||
			!isId(value?.session) ||
			(value.choice !== "analytics" &&
				!(value.choice === "crash" && event.name === "crash"))
		)
			return json(response, 400);
		store.addEvent(value.install, value.session, round, event, now);
		return json(response, 204);
	}
	if (pathname === "/api/playtest/delete") {
		const value = await body(request, 256);
		if (!isId(value?.install)) return json(response, 400);
		store.deleteEvents(value.install);
		return json(response, 204);
	}
	json(response, 404);
}

store.sweep(Date.now());
setInterval(() => store.sweep(Date.now()), 60_000).unref();
createServer((request, response) => {
	void handle(request, response).catch(() => {
		if (!response.headersSent) json(response, 500);
		else response.destroy();
	});
}).listen(Number(PORT));
