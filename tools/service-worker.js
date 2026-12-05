/* global BUILD, FILES */

const index = "/index.html";
const files = new Set(FILES);
const cachePrefix = "kinfall-";

async function install() {
	const cache = await caches.open(BUILD);
	try {
		await cache.addAll(
			FILES.map((url) => new Request(url, { cache: "reload" })),
		);
	} catch (error) {
		await caches.delete(BUILD);
		throw error;
	}
}

async function activate() {
	// Preserve earlier builds while any open tab could still need their assets.
	const tabs = await self.clients.matchAll({ includeUncontrolled: true });
	if (tabs.length === 0) {
		const older = (await caches.keys()).filter(
			(name) => name.startsWith(cachePrefix) && name !== BUILD,
		);
		await Promise.all(older.map((name) => caches.delete(name)));
	}
	await self.clients.claim();
}

self.addEventListener("install", (event) => {
	event.waitUntil(install());
});

self.addEventListener("activate", (event) => {
	event.waitUntil(activate());
});

self.addEventListener("message", (event) => {
	if (event.data === "activate-update") event.waitUntil(self.skipWaiting());
});

async function fetchIndex(request) {
	const response = await fetch(request, { cache: "no-cache" }).catch(
		() => undefined,
	);
	if (response && response.status < 500) return response;
	const fallback = await (await caches.open(BUILD)).match(index);
	return fallback ?? response ?? Response.error();
}

async function asset(request, url) {
	const current = await (await caches.open(BUILD)).match(url.pathname);
	if (current) return current;
	// Other tabs can keep using the previous build after one tab accepts the update.
	if (url.pathname.startsWith("/assets/")) {
		for (const name of await caches.keys()) {
			if (!name.startsWith(cachePrefix) || name === BUILD) continue;
			const previous = await (await caches.open(name)).match(url.pathname);
			if (previous) return previous;
		}
	}
	const response = await fetch(request);
	// Hashed media load on demand; keep them with this build for later visits and older tabs.
	if (response.ok && url.pathname.startsWith("/assets/")) {
		const cache = await caches.open(BUILD);
		await cache.put(url.pathname, response.clone());
	}
	return response;
}

self.addEventListener("fetch", (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== "GET" || url.origin !== self.location.origin) return;
	if (url.pathname === "/version.json") {
		event.respondWith(fetch(request, { cache: "no-store" }));
	} else if (url.pathname === index || request.mode === "navigate") {
		event.respondWith(fetchIndex(request));
	} else if (url.pathname.startsWith("/assets/") || files.has(url.pathname)) {
		event.respondWith(asset(request, url));
	}
});
