import {
	telemetryNames,
	textLimit,
	voiceSampleRate,
	voiceSeconds,
} from "../net/playtest-protocol";
import { createTranslator } from "../ui/catalogs/format-message";
import { element } from "../ui/dom";
import { fordPreferences } from "../ui/ford-preferences";
import { mountShell } from "../ui/mount-shell";
import { playtestConsent } from "../ui/playtest-consent";
import { retellingScreen } from "../ui/playtest-retelling";
import { playtestSession, postPlaytest } from "./playtest-session";

export function startPlaytest(state: string, build: string) {
	const preferences = fordPreferences(
		createTranslator(navigator.languages).locale,
	);
	const translator = () => createTranslator([preferences.values.language]);
	const canvas = mountShell(translator(), build, false, false);
	document.title = translator().formatMessage("playtestTitle");
	const replyOptions = {
		build,
		textLimit,
		seconds: voiceSeconds,
		sampleRate: voiceSampleRate,
	};
	if (state === "ready") {
		retellingScreen(translator(), {
			...replyOptions,
			followUp: true,
			async send(reply) {
				const link = location.pathname.split("/").at(-1);
				const result = await postPlaytest("follow-up", { ...reply, link });
				if (!result.ok) throw new Error("Follow-up submission failed");
				return undefined;
			},
		});
		return;
	}
	if (state !== "game") {
		const { formatMessage } = translator();
		const panel = element("main", "kf-playtest kf-paper");
		const copy =
			state === "waiting"
				? "playtestWaiting"
				: state === "done"
					? "playtestThanks"
					: state === "closed"
						? "playtestClosed"
						: "playtestExpired";
		panel.append(
			element("h1", "", formatMessage("playtestLaterTitle")),
			element("p", "", formatMessage(copy)),
		);
		document.body.append(panel);
		return;
	}

	const session = playtestSession(build);
	function enter() {
		void import("./ford-session").then(({ startFordSession }) => {
			session.start();
			startFordSession(canvas, translator(), {
				build,
				preferences,
				session,
				privacy(localized) {
					playtestConsent(
						localized,
						session.setConsent,
						telemetryNames,
						session.consent(),
						session.deleteEvents,
					);
				},
				retell(localized) {
					session.finish();
					retellingScreen(localized, {
						...replyOptions,
						followUp: false,
						async send(reply) {
							const result = await postPlaytest("retelling", {
								...reply,
								session: session.session,
							});
							if (!result.ok) throw new Error("Retelling submission failed");
							const { path } = await result.json();
							if (typeof path !== "string" || !path.startsWith("/follow-up/"))
								throw new Error("Invalid follow-up link");
							return path;
						},
					});
				},
			});
		});
	}
	if (session.consent()) enter();
	else
		playtestConsent(
			translator(),
			(choice) => {
				session.setConsent(choice);
				enter();
			},
			telemetryNames,
		);
}
