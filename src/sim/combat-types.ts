export type Side = "company" | "raiders";
export type Stance = "aggressive" | "hold" | "guard" | "skirmish";
export type Formation = "line" | "loose";
export type Weapon = "hatchet" | "cudgel" | "spear" | "sling";
export type Damage = "cut" | "blunt" | "pierce";
export type Limb =
	| "head"
	| "torso"
	| "weaponArm"
	| "offArm"
	| "leftLeg"
	| "rightLeg";
export type Injury = "sound" | "bruised" | "broken" | "destroyed";
type Phase =
	| "idle"
	| "approach"
	| "windUp"
	| "strike"
	| "recover"
	| "stagger"
	| "down";
export type Resolve = "steady" | "shaken" | "breaking" | "rout" | "yield";
export type Signature = "hack" | "crack" | "hook" | "aim";
export type Impact = "glance" | "hit" | "critical";
export type ResolveCause =
	| "flanked"
	| "outnumbered"
	| "allyDown"
	| "leaderDown"
	| "allyRouted"
	| "enemyDown"
	| "leaderNearby"
	| "trapped";

export type CombatPoint = { x: number; y: number };
export type FighterSetup = CombatPoint & {
	id: number;
	side: Side;
	kind?: "wolf";
	weapon: Weapon;
	skill: number;
	resolve: number;
	leader?: boolean;
	armour?: Partial<Record<Limb, { damage: Damage; reduction: number }>>;
};

export type FieldAid = "bandage" | "splint";
export type Leg = "leftLeg" | "rightLeg";
export type DownCause = "headBlow" | "bloodLoss" | "torsoTrauma";

export type CombatHealth = {
	wounds: Record<Limb, number>;
	bleeding: number;
	bloodLoss?: number;
	splinted?: readonly Leg[];
	hand?: "lostHand" | "woodenHook";
};

export type Fighter = FighterSetup &
	CombatHealth & {
		facing: CombatPoint;
		phase: Phase;
		until: number;
		target: number | undefined;
		ammunition: number;
		disarmed: boolean;
		morale: Resolve;
	};

export type CombatEvent =
	| { type: "miss" | "block"; actor: number; target: number; tick: number }
	| {
			type: "hit";
			actor: number;
			target: number;
			tick: number;
			limb: Limb;
			damage: Damage;
			amount: number;
			impact: Impact;
			signature?: Signature;
			injury?: Injury;
	  }
	| { type: "down"; target: number; tick: number; cause: DownCause }
	| {
			type: "resolve";
			target: number;
			tick: number;
			morale: Resolve;
			cause: ResolveCause;
	  };

export type CombatSetup = {
	fighters: readonly FighterSetup[];
	groups: Record<Side, { stance: Stance; formation: Formation }>;
	rise: readonly CombatPoint[];
	camp?: CombatPoint;
	openField?: boolean;
	canWalk?(point: CombatPoint): boolean;
	waypoint?(from: CombatPoint, to: CombatPoint): CombatPoint;
	width: number;
	height: number;
};

export type Forecast = {
	chance: number;
	strikes: number | undefined;
	limb: Limb;
};
