import { fordField } from "../../content/ford-field";
import type { startFordScene } from "../render/ford-scene";
import type {
	createFerrySurvivors,
	FerrySnapshot,
} from "../sim/ferry-survivors";
import type { Translator } from "../ui/catalogs/format-message";
import { squadName } from "./squad-narration";

const sites = {
	ferry: "fordSite_ferry",
	ford: "fordSite_ford",
	village: "fordSite_village",
	post: "fordSite_post",
	camp: "fordSite_camp",
	ruin: "fordSite_ruin",
} as const;

export function localizeFordMap(
	{ formatMessage }: Translator,
	view: Awaited<ReturnType<typeof startFordScene>>,
) {
	view.localize(
		[
			{ point: fordField.ferry, label: formatMessage(sites.ferry) },
			{
				point: {
					x: fordField.riverCenter(fordField.crossing),
					y: fordField.crossing,
				},
				label: formatMessage(sites.ford),
			},
			...fordField.landmarks.map(({ x, z, kind }) => ({
				point: { x, y: z },
				label: formatMessage(sites[kind]),
			})),
		],
		(kind, id) => {
			const name = {
				company: squadName(id),
				villager: "fordUnitVillager",
				raider: "fordUnitRaider",
				wolf: "fordUnitWolf",
			} as const;
			const faction = {
				company: "fordFactionCompany",
				villager: "fordFactionVillage",
				raider: "fordFactionRaiders",
				wolf: "fordFactionWild",
			} as const;
			return formatMessage("fordUnitIdentity", {
				name: formatMessage(name[kind]),
				faction: formatMessage(faction[kind]),
			});
		},
	);
}

export function fordResidents(
	scenario: ReturnType<typeof createFerrySurvivors>,
	ferry: FerrySnapshot,
) {
	return scenario
		.sceneAgents()
		.flatMap(({ id, faction, position, activity }) => {
			if (
				faction === "wolves" ||
				(faction === "dustTeeth" && ferry.threat === "raid")
			)
				return [];
			return [
				{
					id,
					activity,
					kind:
						faction === "village" ? ("villager" as const) : ("raider" as const),
					point: {
						x: position.x * fordField.cell + ((id % 5) - 2) * 1.4,
						y:
							position.y * fordField.cell +
							((Math.floor(id / 5) % 4) - 1) * 1.45,
					},
				},
			];
		});
}
