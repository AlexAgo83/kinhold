# Social systems

Approved by the operator on 2026-12-02. Values are starting points to tune in playtests.

## Interaction: a menu of verbs, no dialogue trees

Players act on people through verbs: Greet, Ask about (a place, a faction, a person), Trade, Hire, Threaten, Bribe, Ransom, Swear an oath, Insult, Leave.

- Each verb is a data record: its conditions, an acceptance formula whose modifiers are shown with labels, an outcome table and an event code.
- The person answers with one templated line chosen from the world state (who is wounded, who is near, what the faction needs), never from a tree.
- Verbs are data, so agents can write and test them without engine code.

## Text that works in English and French

- The simulation emits event codes with parameters (for example a capture with captor, victim and town); it never produces sentences.
- The client turns entities into Fluent arguments (gender, number, faction terms with elision) and renders the message. Translators own the grammar selectors.
- Never build a sentence from fragments; every message key has at least three variants; a speaker's temperament, faction and Sighborn status choose among them.
- English and French files are written together.

## Recruitment

- Where: tavern boards in towns, buying off a Tally Gang debt, Hillwake camps (only with good standing), freed captives.
- Visible: name, background, wage, signing fee, and what current squad members think of the recruit.
- Hidden: two or three traits; a trial week at half the fee reveals one.
- The fee is paid in the recruiting faction's tallies; wages are due every three in-game days, as set by the economy.

## Reputation

- Two hidden counters per faction, fame and infamy, from 0 to 100, which only ever rise. The visible standing is derived from both, including a "feared" standing.
- A fixed affinity table between factions (from -1 to +1) spreads every reputation change to the factions that witness it or hear of it; news travels with caravans and takes days.
- Standing opens or closes verbs, recruits, prices (up to 20% either way), entry to towns and bounties.
- Named people also hold a personal opinion (from -100 to +100) on top of their faction's standing.

## Haggling

One Haggle verb, no minigame. The margin depends on the barter skill, the person's opinion, the scarcity of the good in that town and the faction standing. At most three attempts; each failure raises the price and lowers the opinion. Goods for goods is allowed; changing one faction's tallies for another's loses 10 to 30%.

## Memory and the Sighborn

- Bonds and grudges change how squad members accept verbs; every refusal names its main reason; desertion follows two recorded warnings.
- Each faction has a stance toward the Sighborn in its data (protect, cloister, recruit as living keys, revere), which changes acceptance and opens or closes verbs when a Sighborn is present. No stance enslaves or sells people.

## No generated dialogue at runtime

Templates and variants are written offline by agents, reviewed, versioned and tested for English and French parity. Reasons: no cost per player, deterministic co-op, guaranteed French quality, no moderation burden, no live-generated content to declare on Steam, no lore drift.

## Left out

Dialogue trees, voice acting, free-text input, romance, exact reputation numbers shown to players, persuasion minigames.

## First-version targets

1. No player-visible string is built outside the localisation files, enforced in CI.
2. Full English and French key parity, and no gender or plural error in a 500-event log reviewed by a native speaker.
3. Every refusal and desertion carries a reason code.
4. Over 100 seeds, every faction can be won over and turned hostile by at least two different routes.
5. A new verb or faction can be added with data and localisation files only, passing validation the first time in 90% of cases.

## Contracts

Operator decision, 2026-12-02. The company can hire itself out. Contracts come from the simulation, never from written quests: a faction posts one only when it has a real need.

- **Sources.** An escort for a caravan, a guard over a harvest, a wolf hunt, the recovery of a captive, a bounty on a raid leader; each comes from a need the far simulation already tracks (a threatened route, a pack near the fields, a captive held by a camp).
- **Where.** On a town's board, or by a messenger who finds the company on the road.
- **Terms shown.** Pay, deadline and an estimated risk, with its reasons in plain words, like every other offer in the game.
- **Outcome.** Success pays in the faction's tallies and raises standing; failure costs standing; betrayal (taking the pay and switching sides, selling the caravan) is remembered by the faction and by the company's own members.
- **Taking sides.** Contracts in a war close doors with the other side: verbs, prices, recruits and entry to its towns, through the usual standing rules.
- **Economy.** Contracts are the most direct income early in a campaign, before production takes over; the balancing tool checks that they do not outpay a working outpost later on.
