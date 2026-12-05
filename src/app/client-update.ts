import type { UpdateControls } from "../ui/update-notice";

const updateInterval = 30 * 60 * 1000;

export function startClientUpdates(): UpdateControls | undefined {
	if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

	let registration: ServiceWorkerRegistration | undefined;
	let selected: ServiceWorker | undefined;
	let show: ((available: boolean) => void) | undefined;

	function refresh() {
		show?.(registration?.waiting?.state === "installed" && !selected);
	}

	void navigator.serviceWorker
		.register("/service-worker.js", { updateViaCache: "none" })
		.then((registered) => {
			registration = registered;
			function watchInstall() {
				registered.installing?.addEventListener("statechange", refresh);
				refresh();
			}
			registered.addEventListener("updatefound", watchInstall);
			navigator.serviceWorker.addEventListener("controllerchange", refresh);
			watchInstall();

			function check() {
				void registered.update().then(refresh, () => undefined);
			}
			document.addEventListener("visibilitychange", () => {
				if (document.visibilityState === "visible") check();
			});
			window.setInterval(check, updateInterval);
		})
		.catch(() => undefined);

	return {
		onWaiting(listener) {
			show = listener;
			refresh();
		},
		activate() {
			const worker = registration?.waiting;
			if (worker?.state !== "installed" || selected) return;
			selected = worker;
			const activated = () => {
				if (worker.state === "activated") {
					worker.removeEventListener("statechange", activated);
					location.reload();
				} else if (worker.state === "redundant") {
					worker.removeEventListener("statechange", activated);
					selected = undefined;
					refresh();
				}
			};
			worker.addEventListener("statechange", activated);
			worker.postMessage("activate-update");
			refresh();
		},
	};
}
