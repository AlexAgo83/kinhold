# Sound direction

Validated by the operator on 2026-12-02 after a first Suno test (reference tracks below). The sound of Kinfall follows the same split as its shapes: the Lowkin are human, warm and handmade; the Saalmun are pure, cold and continuous. Most of the time the world is heard, not scored.

## Two voices

| | Lowkin | Saalmun |
|---|---|---|
| Character | Human, warm, imperfect, handmade | Pure, cold, continuous, inhuman |
| Instruments | Hurdy-gurdy, fiddle, cello, wooden flutes, plucked lute, frame drums and hand percussion, low hummed voices | Glass harmonica, bowed metal and singing bowls, sine drones, distant wordless choir, very long reverb |
| Harmony | Modal (Dorian, Mixolydian), simple melodies that can be sung | Open fifths and slow clusters, no clear key, no pulse |
| Rhythm | Walking pace, dance at camp, drums in danger | None: sound swells and fades like breath |

The teal of the art direction has a sound: a high, clean, sustained tone. It belongs to the Saalmun alone, like the colour.

## The main theme

One short motif of five notes, the "kin motif", sung or played by Lowkin instruments. It returns in camp songs, on the title screen and when a bond is formed. Its Saalmun inversion, played on glass, is heard near the Closes and during Sighs: the same notes, reversed and stretched, as if the ancestors had kept the original.

## Music that follows the game

- **Silence first.** Exploration is mostly ambience; music comes in episodes (arriving somewhere, dusk, a discovery) and leaves again.
- **Layers, not tracks.** Each biome has calm, tension and combat layers in the same key and tempo, cross-faded with the game state; an aftermath layer follows each fight.
- **Per biome.** Thistlewake: fiddle and flute, open and pastoral. Ochre Steps: plucked lute and dry hand drums, heat and space. Saltmeadow: almost nothing, drones and glass, the light made audible. Lanternfell: cello and hummed voices, slow, warm against the cold.
- **Camp.** Diegetic: someone in the squad plays or hums; a squad with strong bonds sounds fuller.

## Ambience and effects

- Ambience per biome and time of day: wind in grass, river, insects, dust, salt crackling in the heat, pines and wolves at night.
- Weather changes the mix: rain covers footsteps (and the squad's own noise), fog muffles everything except lanterns and Tenders.
- **Tenders:** a low ceramic hum while idle, a rising tone on alert (the one to two seconds the player has), a resonant chime before a strike. The sound is a gameplay signal and must stay readable over music.
- **Sighs:** the Saalmun voice: a swell of glass and choir, felt from far away.
- **Interface:** paper, ink and wood: a soft paper slide when a panel unfolds, a dry wooden click on press, a pen scratch when a memory is recorded. Quiet and short, matching the motion language of the design system.

## Production rules

- Music is generated with the Suno API on a paid plan that allows commercial use, as instrumentals; every track is recorded in a manifest with its prompt, date and terms, like the concept art.
- Several variants per biome and layer; one is chosen at runtime and only that one is downloaded. Shipped as Opus, never as WAV, in `assets/audio` beside the models (operator decision, 2026-12-06: two tracks, about 4 MB), loaded only when played; each is listed in THIRD_PARTY.md with its prompt and date.
- Gameplay signals (Tenders, alerts, captures) are designed sounds with fixed meanings, never generated music.
- Generated audio that players hear is declared where stores require it.
- Sound effects (operator decision, 2026-12-06) come from Kenney's CC0 audio packs, then from Freesound CC0 sounds, and from sounds synthesized by the audio engine (wind, river, crickets, birds, splashes). The Sonniss GDC bundles are out while the repository is public: their licence forbids supplying the sound files to anyone, which a public repository would do. Every effect is listed in THIRD_PARTY.md with its pack, original file and licence.
- Combat effects follow the damage types (cut, blunt, pierce) so a hit sounds like what it did; music ducks under important events.
- Placeholder effects ship with the end of milestone 0.2 for playtests; the real library comes with the art production track and is reviewed in the sound viewer.

## Reference tracks

The first Suno test (2026-12-02, model V6, specs in `tools/music/specs/`) produced two versions of three subjects. The operator kept these as references for the tone of each voice:

- Main theme: `01-main-theme-2` (Lowkin voice, the kin motif).
- Thistlewake exploration: `02-thistlewake-explore-2`.
- Close ambience: both `03-close-ambient-1` and `03-close-ambient-2` (Saalmun voice).

A second test (2026-12-02, model V6) drafted the Ford layers of Thistlewake: tension, combat and aftermath, asked in D Mixolydian at 70 bpm (combat at the double tempo, aftermath in D Dorian) to cross-fade with the exploration reference. The operator kept:

- Ford tension: `04-ford-tension-1`.
- Ford combat: both `05-ford-combat-1` and `05-ford-combat-2`, as runtime variants.
- Ford aftermath: `06-ford-aftermath-1`.

In the game (2026-12-07), the close ambience ships as `03-close-ambient-1` in the Closes list of the ambient manifest; no region of the Closes exists yet, so only the menu plays it. The Ford layers play the first takes generated on 2026-12-07: `04-ford-tension-1`, `05-ford-combat-1` and `06-ford-aftermath-1`, transcoded to `assets/audio/ford-tension.opus`, `ford-combat.opus` and `ford-aftermath.opus`.

Ambient tracks are listed by biome and named after it (operator decision, 2026-12-07; no separate night playlist). Thistlewake holds its exploration track and four new subjects whose prompts are ready in `tools/music/specs/`: `07-thistlewake-evening`, `08-thistlewake-ford`, `09-thistlewake-hearth` and `10-thistlewake-high-grass`, asked in D Mixolydian or D Dorian around 70 bpm to sit beside the others. Their first takes, generated on 2026-12-07, ship as `assets/audio/thistlewake-evening.opus`, `thistlewake-ford.opus`, `thistlewake-hearth.opus` and `thistlewake-high-grass.opus` (Opus 72 kbit/s), each listed in THIRD_PARTY.md. A track that fails to load is dropped from its playlist.

Shared key and tempo are what the prompts asked for, not a measured property of the tracks; check them when the layers are wired into the game.

The audio files are not stored in Git; they stay with the generation records until the asset store exists.

## Implementation

`src/audio/audio-engine.ts` holds the one audio graph: a master gain over music, ambience and effects buses, set from the Sound settings tab and muted while the window is hidden unless "Sound in the background" is on. Audio starts on the first press, as browsers require. The camera is the listener: the region passes its position and orientation every frame, so world sounds pan and fade from where it looks. Music, interface sounds and the background ambience are not placed in the world.

Ambient music comes from playlists (`src/audio/playlist.ts`) over the manifest in `src/app/ambient-music.ts`: tracks by biome, each region declaring its list, and the menu drawing from every biome and the main theme. A draw is random and never the track just played. The menu cycles its playlist, each track that ends fading into the next. The region keeps its episodes: one track on arrival and one at dusk (19:00), then silence. A track that cannot load is dropped and the next one tried. Fight music stays apart and wins over the playlist. A fight scores itself (`src/audio/fight-music.ts`, decided every frame from `threat()` in `src/app/region-pack-session.ts`): tension once a lurking hostile is within 40 m of a member, combat while any hostile chases or strikes (and through a lull while hostiles stay about), the aftermath once when the fight ends, then silence again; a threat that leaves without a fight ends the tension in silence. Each change crossfades (3 s in, 2 s out) and the same track never restarts. The music ducks to 40 % for a moment under every fight sound (`duck` in `src/audio/music.ts`), so blows stay readable. A track that fails to load is skipped and frees the music for the next. The ambience (`src/audio/ambience.ts`) is synthesized from filtered noise, so it needs no recordings: wind everywhere, quieter at night and louder with the region's wind (see Wind and motion in `biomes.md`); crickets from dusk to dawn; and the river, whose sound sits on the flow line point nearest the camera and pans and fades with it.

Effects (`src/audio/effects.ts`, `src/app/region-sounds.ts`): a footfall from each member's feet every stride (shorter and quieter sneaking, longer and louder running), a synthesized splash every stroke when swimming, a creak when a chest opens, a rummage when it is searched, a leather sound when loot is carried or an item is used, a page when the character sheet opens, and a dry click on every button. Birds call by day from random points around the camera. World effects play through HRTF panners at their source.

