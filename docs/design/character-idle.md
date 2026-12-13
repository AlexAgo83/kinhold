# Character: relaxed idle and model defects

Approved by the operator on 2026-12-05.

## Relaxed idle

![Relaxed idle, man and woman, front and side](character-idle-relaxed.png)

The standing clips come from the Quaternius Universal Animation Library (CC0). They were retargeted onto the Kinhold bodies without compensating the rest poses (Kinhold rests in an A-pose), which left the arms held away from the body, the legs wide and the chest leaning forward. The source idle itself is an action-game stance, knees bent and fists closed ([source and old retarget](character-idle-source.png)).

The reference above comes from [tools/animation/retarget_preview.py](../../tools/animation/retarget_preview.py):

- each mapped bone takes the source bone's world rotation change from its rest, then is swung to point where the source bone points;
- the result is blended toward a relaxed stance: chest and head upright, arms hanging with soft elbows and open hands, feet under the hips, knees almost straight;
- the weight sits on the left leg: the right leg steps out a little with a soft knee, the hips shift about 3.5 cm left;
- the hips are moved so the lower foot stays on the ground;
- the clip's own breathing and small motion are kept (15 to 40 percent depending on the bone).

The same correction applies to every standing clip (Idle, FoldArms, Talk, HoldLantern, Drink), and the walk and run are retargeted with the same method.

## Model defects found

![Neck, sleeves and hands at rest](character-diagnosis-man.png)

- **Holes.** While a garment is worn, the skin under it is hidden, but the torn edges of the tunic do not meet the arm: the background shows through at the sleeves, the collar and the armpits.
- **Detached head.** The ten faces carry no build or shoulder shape keys, so the body's neck moves under the build and shoulder sliders while the head does not. A texture patch also shows on the back of the neck.
- **Hands.** The hands are mittens with fused fingers, and the forearms show flat facets.
- **Slider bounds.** Nothing breaks at the bounds, but Carrure, Jambes, Bras and Tête barely change the silhouette ([extremes board](character-slider-extremes.png)).

## Original slider bounds

The original bounds in `src/ui/character-creator-families.ts`: height 0.90 to 1.10 (155 to 189 cm), shoulders 0.80 to 1.25, legs, arms and head 0.85 to 1.15. They can widen as long as the figure stays credible at both ends.

## Rebuilt figures

![Rebuilt standing pose, front, sides and back on both bodies](character-idle-relaxed-rebuilt.png)

![All six creator sliders at both ends on both rebuilt bodies](character-slider-extremes-rebuilt.png)

The current creator uses height 0.88–1.12, shoulders 0.75–1.30, legs and arms 0.80–1.20, head 0.88–1.12 and build −1 to +1. The [man detail board](character-detail-man-rebuilt.png) and [woman detail board](character-detail-woman-rebuilt.png) show the raised-arm garment checks, the back of the neck at both build and shoulder limits, the hand, and frames from Walk and Run. The [standing clips board](character-standing-clips-rebuilt.png) shows representative frames from FoldArms, Talk, HoldLantern and Drink. Drawings earlier in this document record the approved reference and the original defects.

The runtime hides the skin panels enclosed by worn garments. The Blender rebuild projects the four body shape keys from the neck triangles onto all ten face choices on each rig. It feathers the back-of-neck color in the texture and replaces the fused fingers with separate hand-weighted geometry. The pose build uses the same retargeter as the original preview. It samples at 60 Hz and seals loop endpoints after glTF export. The source packs cover the existing library animation names other than ShakeHead, whose original clip is retained because neither free Standard pack has a matching action.

Walk uses `Walk_Loop` and Run uses `Jog_Fwd_Loop`. Measured ankle travel on the Quaternius base is 1.284 and 3.08 rig units per cycle, respectively, between 10 and 39 percent of the walk cycle and 12 and 32 percent of the run cycle, averaged across both feet. The region advances locomotion by display distance divided by scaled stride length. On terrain, each foot keeps the clip's own lift above its floor and is carried onto the ground under it. A foot is held in place only while its ankle is within 2 cm of its lowest point in the clip: walk 96.5 to 30 percent of the cycle for the left foot and 46.5 to 69.5 for the right, run 99.5 to 6 and 50 to 56 (`stanceWindows` in `src/render/figure-grounding.ts`). The run lands on the forefoot with the ankle raised; the earlier windows pinned it to the ground through a quarter of the cycle and bent the leg into a crouch. The creator previews the same clips at walking and running pace in place.

### Garment fit

The original capture baked skin colors at the neckline and cuff borders into the tunic atlas and at the waist into the trousers atlas. The garment repair fills those texels from nearby cloth, reshapes the tunic openings, folds the collar and cuffs inward to overlap the exposed skin, and tucks the lower edge of each swappable neck into the body. The repair preserves the skin weights and adjusts the relative neck morph deltas with the base shape. The creator grounds the currently posed soles and fits the full-body camera to the visible figure after an edit.

### Regenerate the GLBs and boards

Start with the pre-rebuild models at revision `569b9326f7fe340bc1c41c20ffd7c4b492b2d914`. Download the free Standard archives from the two [sources in the asset credits](../../THIRD_PARTY.md) and extract each in-place GLB from its `Unreal-Godot` folder. Use Blender 4.5 LTS and keep the original model and the output path separate.

```sh
blender -b --python-exit-code 1 -P tools/animation/build_figures.py -- original-man.glb UAL1_Standard.glb UAL2_Standard.glb rebuilt-man.glb
python3 tools/animation/repair_garments.py rebuilt-man.glb repaired-man.glb
blender -b --python-exit-code 1 -P tools/animation/render_figure_proof.py -- repaired-man.glb proof-man
```

The garment repair uses NumPy, Pillow and SciPy. Repeat for the woman model with `proof-woman` as its render directory. With Pillow installed, run `python3 tools/animation/make_figure_boards.py . docs/design` from the repository root if both proof folders are there. The first argument can also point to a separate render directory. After replacing the two game GLBs, update their SHA-256 values in the manifest and asset credits.

The exported shoulder keys slide the arm vertices about 4 cm sideways but leave the rebuilt hands at rest, and no key moves the upperarm joint, so the hands came off the wrists at both shoulder bounds. `src/render/figure-proportions.ts` fixes this at load: inside the two shoulder keys, each arm becomes rigid (its vertices keep only the torso share of the key), and the upperarm joint takes the measured arm shift instead, so the arm, hand and sleeve follow the joint. Build keys still shape the arms; they move the shoulder by about 1 cm and are left as exported.

### Quaternius base (current figures)

The SPAR3D figures above were replaced: their sparse meshes and the retargeting between their rig and the animation library made limbs bend unconvincingly. The game figures are now assembled from Quaternius packs released under CC0: the Universal Base Characters body and head, the peasant outfit and hairstyles from Modular Character Outfits - Fantasy, and the two Universal Animation Library packs. Body, outfit and clips share one skeleton, so the clips play as made.

`tools/animation/build_quaternius.py` keeps the game's naming contract: it renames the mapped bones (`pelvis` to `hips`, `upperarm_l` to `upperarm.L` and so on), cuts the bare body into the `skin-*` panels each garment encloses, names the outfit pieces `garment-tunic`, `garment-trousers` and `garment-boots`, binds the hairstyles as `hair-*` and the beard as `beard-full`, and exports the game's clip names from the library clips, ShakeHead taking `Idle_No_Loop`. The free packs carry one head per body, so the face picker is hidden. Each pack hairstyle was modelled on one of the two heads (the buzz cut and side part on the man's, the buns, long hair and the woman's buzz cut on the woman's); on the other body the build scales and centres it onto that head, from the bounds of the vertices the head bone carries, so it neither sinks nor floats. Seven more hairstyles are grown from the close pack cuts by `tools/animation/figure_hair.py`: from the side part `hair-tail` (a ponytail tied high), `hair-braid` (a braid laid down the back of the head), `hair-topknot` and `hair-fringe` (short locks over the brow); from the buzz cut `hair-crest`, `hair-undercut` (a thick top combed back) and `hair-plaits` (two braids laid flat on the skull). Their low-poly tubes take the hair texture they touch, so the hair tones tint them like the others, and no strand hangs below the head bone: running hunches the back of the tunic up to that height, and the crossing check refuses any added strand that meets the tunic, the cloak or a pack in the core clips; the side part they grow from is not checked. Under a helmet or a hood every hairstyle is hidden. Long hair is not offered: hair weighted from the head down to the neck and the upper spine, even held 1.5 cm off the tunic, still crossed it on nearly every frame of the core clips, since those bones bend the hair differently from the cloth; it would need simulated hair. The build bakes a mid brown into the grey hair textures for the hair tones to scale, starts the skin from the light texture, and scales textures to 1024 px.

Extract the Standard archives listed in the asset credits into one folder, then, with Blender 4.5 LTS:

```sh
blender -b --python-exit-code 1 -P tools/animation/build_quaternius.py -- man packs assets/ford/man-average-outfit.glb
blender -b --python-exit-code 1 -P tools/animation/build_quaternius.py -- woman packs assets/ford/woman-average-outfit.glb
```

Update the SHA-256 values in the manifest and asset credits afterwards. The body sliders drive bones: shoulders and limb lengths move the joints, and build scales the thighs, upper arms and waist across their length, the shin and chest taking the inverse so the feet, ribcage and head keep their size. The creator stretches the leg whose boot sole sits higher, measured on the skinned mesh, so resized legs keep both feet down.

### Face settings

The creator's Face family adds six sliders from -1 to 1, 0 being the face as modelled: face shape (round to oval), nose size, chin length, jaw width, mouth height and forehead height. `src/render/face-shape.ts` moves the vertices of the chosen `head-face-*` patch when it is worn, from landmarks measured on the patch itself (its bounds and the nose tip, the forward-most point; mouth and chin sit at fixed fractions of its height, measured on both bodies). Every vertex the patch shares with the `skin` scalp stays put, and the movement fades in over 2 cm from that seam, so the head stays closed. The `eyes`, the shown beard and hair follow within a few centimetres of the face surface. The UVs never change, so the painted features ride along; amplitudes stay at a centimetre or less for the same reason. Ear size is left out: the ears belong to the scalp, which the seam keeps still. Eye spacing was tried and left out: at a centimetre it did not show in the creator's three-quarter view.

The shaping runs on load rather than as glTF morph targets: the ten faces of a body share one geometry (only their textures differ), the eyes, beards and hair have to follow the same field, and a figure bakes its face once, as it does its hair fit, instead of carrying live targets. A neutral face leaves the shared geometry alone. The settings travel with the character (`Character.face`), and save version 6 gives older characters the modelled face and clamps stored values.

### Hair and eye colours

Hair takes one of 23 colours from blacks through browns, reds and blondes to greys and whites (`src/render/figure-colours.ts`, the creator's `src/ui/character-colours.ts` holds the same list). A character stores the colour as `#rrggbb`, its look at mid tone. The build bakes one mid brown into the grey strand textures, so the renderer multiplies the albedo by `(colour × warmth / #5a3d2a) ^ 2.2` per channel, the power taking the sRGB colours to the linear light the multiplier works in, kept within 0.04 to 40. The warmth, 1, 0.92 and 0.87 on red, green and blue, offsets the cool sky light: without it the GPU captures showed white hair blue-grey and platinum khaki. The six tones of the old index each map to a palette colour with exactly their multiplier, and save version 7 makes that change.

The eyes are their own mesh, the packs' painted eyeball (`T_Eye_Brown`), which shows in the socket of every face. An eye colour repaints its iris at runtime: the pupil is found as the darkest pixels in the middle of the texture, the iris around it (9.4% of the texture's width) is told from the white by its saturation, and each iris pixel takes the new colour at its own brightness, so the painted shading, the pupil and the highlight stay. The repainted texture is made once per colour and scene. Without a colour the eyes keep the painted brown.

### Skin tones and layers

Skin takes one of 20 tones, very pale to very deep, each depth cool, neutral and warm, the two deepest cool and warm (`skinPalette` in `src/render/figure-colours.ts`, the creator's `skinColours` holds the same list). A character stores the tone as `#rrggbb`, its look in daylight. The skin textures as made show about `#e2b89a` in daylight, so the renderer multiplies the albedo of every skin piece and face by `(tone / #e2b89a) ^ 2.2` per channel, kept within 0.025 to 2.2: faces and bodies take the same multiplier, so they match at the neck, hands and feet. Laid over the textures before the multiplier, the palest three tones clip under 0.5% of the face's pixels and the deepest keep the painted detail in proportion; the `skin` captures check every tone on both bodies in daylight and at dusk. The six tones of the old index each map to the closest palette tone, and save version 8 makes that change.

Three layers stack on the skin, each optional: freckles over the nose and cheeks (three densities), one scar (across the left cheek, along the left forearm or over the chest and belly) and body hair down the chest and along the forearms (three densities), drawn in the hair colour whatever the skin tone (`SkinLayers`, saved as `Character.skinLayers`; unknown values from storage are dropped). They are painted into the skin textures at runtime, like the iris repaint (`src/render/skin-paint.ts`, `src/render/skin-layers.ts`): each texel is first placed on the body by rasterizing the meshes that use the texture in UV space, then the patterns are drawn from those points, placed from the head's mesh, so they cross the seams of the texture whole and follow the face sliders, which move vertices and keep the UVs. A painted texture is made once per texture, look and scene, only for the shown meshes; the layers sit on the skin pieces, so the panels hidden under garments hide them too. Companions and generated people get a tone from the palette and, now and then, freckles, a scar or (on men) body hair.

### Garments are items

A figure wears what its equipped items show: the gambeson in the torso slot shows `garment-tunic`, the braies in the legs slot `garment-trousers` and the boots in the feet slot `garment-boots` (`itemGarments` in `content/field-inventory.ts`). The creator's outfit choices decide which of them a new character starts wearing; the others start in the backpack. Closing the character sheet dresses the figure again. The feet keep the sole height measured with the garments worn at spawn, so taking boots off leaves them about 5 mm high until the next load.

### Carried items

`tools/animation/figure_items.py` models the short sword, the knife, the kettle helmet, the pack, the rations and the bandages (meshes in `figure_item_models.py`) and puts them on each figure during the build:

- A weapon in the right hand hangs sheathed at the left hip (cross draw), one in the left hand at the right hip, and the knife in the tool slot across the back of the belt. The worn entry is `<kind>:<slot>` (`wornGarments`), and `wear` shows `gear-<kind>@<place>` with its hilt.
- Each hip's scabbards hang from their own bone (`sheath.L`, `sheath.R`) pivoting at the top of the hilt. In the idle stance they lie 8 mm off the thigh. In every clip, frame by frame, the bone swings the tip out, sliding 1.5 mm out for every 2 degrees, just enough to keep them 6 mm off the legs, so a stride or a crouch never sweeps a leg through them (`swing_clear`). The belt knife moves with the pelvis alone, as close to the back as the clothes allow through the core clips. The cloak drapes over padded copies of them, and its cloth near them takes their weights, so the two move together.
- `drawWeapon` swaps a sheathed hilt for the blade in the hand socket (`gear-<kind>-blade@hand.<side>`). The game does not call it yet: combat will.
- The helmet hangs from the head and hides the hair like the hood. Its width, depth and centre come from the skull above the head bone, its rim height from the head above the neck.
- The pack hangs from the chest between the shoulder blades, at the tilt that brings its whole back panel closest to the back in the core clips (`garment-pack@cloak`). Over the cloak (`garment-pack+cloak`) it keeps that place, 2 cm further out for the cloth, and further only as far as the cloak over the belt knife needs: the cloak behind it is pressed in under it (`press_under`) and follows the chest there.
- `item-<kind>` is a rigid copy at the origin: the ground model of a dropped item and the source of its icon.

The build checks every carried item against the clothes in every clip and stops when one crosses the legs, the cloak or the head in a core clip. Some crossings are listed but not refused: a hand brushing a hilt, a scabbard against the cloak in clips where the cloak already swings through the legs, and the cloak's edges brushing the pack worn over it during a gait. Set `KH_ALLOW_CROSSINGS=1` to build anyway while working on a placement.

Each garment and carried item shows an icon rendered from its piece, in the sheet's slots and backpack and in the creator. After rebuilding the figures, render them again with Blender 4.5 LTS and update their SHA-256 values in the asset credits:

```sh
blender -b --python-exit-code 1 -P tools/animation/render_item_icons.py -- assets/ford/man-average-outfit.glb assets/ui/items
```

## Modelled helmet variants

A padded leather cap, a mail coif and an iron skullcap (`garment-helmet-leather`, `-coif`, `-skullcap`; items `leatherCap`, `mailCoif`, `ironCap`) follow the board `docs/design/boards/helmets.html`. They are not generated: `tools/animation/build_helmet_variants.py` models them with the `Mesh` primitives of `figure_item_models.py` and writes each as one mesh, brim plane at height 0, centred and 1 m across it, the front toward -Y, so `src/render/figure-helmets.ts` seats them like the kettle helmet. `KINFALL_BUILD_HOST=user@host tools/build-helmets.sh` builds them with Blender 4.2 on the build host, renders the three icons (a 2 by 2 backpack tile) and installs the GLBs in `assets/ford/gear` and the icons in `assets/ui/items`; hashes: `node tools/update-item-hashes.mjs helmet-leather helmet-coif helmet-skullcap leather-cap mail-coif iron-cap`. Protection on the head: leather 3, mail 4, iron skullcap 5 (the figure helmet and the kettle helmet 6, the hood 1). Chests can hold them; no bandit wears one yet. Seen in game from behind on the GPU worker (light theme): the cap and the skullcap sit well. The nasal helm (`nasalHelm`, head 7), the great helm (`greatHelm`, head 9) and the beast skull crown (`skullCrown`, head 4) were added by M-2190, and the coif was lowered. In game on both bodies (light theme, GPU worker) none is pierced by the head; the great helm is closed and hides the whole face, as a great helm does, on the woman as on the man.

## Generated helmet variant

The kettle helmet in `assets/ford/gear/helmet-hammered.glb` is the first model generated outside the figure build (InstantMesh, from the helmet illustration): it proves a generated piece can join the equipment. `tools/animation/prepare_generated_helmet.py` makes it from the generator's output and renders its icon:

```sh
blender -b --python-exit-code 1 -P tools/animation/prepare_generated_helmet.py -- SOURCE.glb assets/ford/gear/helmet-hammered.glb assets/ui/items/kettle-helmet.webp
```

- The brim is the widest band of the dome. A plane through the top of that band cuts the ragged rim teeth and the hanging strap away, so the brim ends on a clean ring.
- The mesh is decimated to about 3,000 triangles (the figure's helmet has about 150) and its colour rebaked on fresh UVs at 512 pixels with a wide margin, so the dark gaps between the generator's texture charts no longer bleed into the edge.
- The file is one mesh, brim plane at height 0, centred and 1 m across it. `src/render/figure-helmets.ts` seats it when a figure loads, on the head bone where the figure's own helmet sits: same place and tilt, the brim as wide as that helmet's, its plane on that helmet's lowest band. It becomes `garment-helmet-hammered`, which the Studio lists beside `garment-helmet` in the helmet slot.
- Every helmet variant hides the hair. In game the `kettleHelmet` item shows it; chests can hold one.
- Its licence carries the non-commercial terms of Zero123++ and nvdiffrast, which InstantMesh runs: see the asset credits.

## Generated boot variants

A boot generated with InstantMesh from its illustration (prompt `16-icon-boot-b`) is a variant of the boots slot: `garment-boots-riding`, a tall buckled riding boot. A laced work boot (`garment-boots-laced`, prompt `16-icon-boot-a`) was built the same way and taken out of the game on 2026-12-11 with the other rejected generated garments (see "Adding a generated garment"). Unlike the helmet they are skinned, so they are part of the figure build rather than loaded beside it. `tools/animation/prepare_generated_boot.py` turns one generated right boot into `tools/animation/boots/boot-<variant>.glb` and renders its icon:

```sh
blender -b --python-exit-code 1 -P tools/animation/prepare_generated_boot.py -- SOURCE.glb tools/animation/boots/boot-riding.glb assets/ui/items/riding-boots.webp
```

- It drops the generator's loose fragments (pieces under 2 % of the largest one's vertices), which otherwise float beside the ankle once worn. It stands the boot on its sole, toe along -Y, the toe being the lower end of its length, and scales it to 1 m long. It is decimated to 2,900 triangles (the riding boot, prepared at 3,000, kept 2,994: a variant adds no triangles beyond it) and its colour rebaked on fresh UVs at 512 pixels, as for the helmet.
- `build_quaternius.py` then calls `tools/animation/figure_boots.py`, which puts one boot on each foot: as long as the figure's own boot on that foot, its heel and sole where that boot's are, and no wider. The figure therefore stands on the same sole in any boots, and the game keeps one sole height for all of them. The foot on the other side takes the right boot mirrored.
- Generated trousers go through the same kind of fit for a piece worn on both legs: `tools/animation/prepare_generated_piece.py KIND SOURCE.glb OUT.glb ICON.webp [TURN]` stands the image-to-3D result upright and one metre tall facing -Y (the width goes along X by itself; pass TURN 180 when the piece comes out back to front, as both generated torsos do), decimates it (6,000 triangles for trousers, 8,000 for a torso), bakes its texture again on fresh UVs and renders its inventory icon; `tools/animation/figure_pieces.py` then scales it onto the figure's own trousers, waist to hem and across, widens each leg's tube ring by ring until it clears the leg skin, and takes the weights of the four nearest vertices of the original trousers and the leg skin, so it bends with the thigh and knee. `build_quaternius.py` adds it as `garment-trousers-<variant>` for every `tools/animation/pieces/trousers-<variant>.glb`; the game hides the original trousers and `skin-trousers` under any worn `trousers-*` variant, and the crossing check keeps it outside the bare legs. Traps seen: the generator does not mark front from back, so look at the first render; run Blender 4.5 for the build and 4.2 for control renders (the 4.5 workbench crashes); a ring widening that reaches its 1.35 cap marks a part the cloth still crosses.
- Generated pieces are fitted to the body ring by ring (`fit_rings` in `tools/animation/figure_pieces.py`), not by one whole-piece scale. Every ring is centred on the skin axis (each leg on a straight line fitted to its bands, shift limited to 12 cm for legs and 3 cm for torsos), then widened to clear the skin plus 8 mm, at most 1.35 for legs and 1.3 for torsos; cloth that still lies between the thighs is folded back to the leg. `KH_FIT_PREVIOUS=1` reproduces the earlier whole-piece fit for a before and after measurement, and `KH_CHECKS_ONLY=1` stops `build_quaternius.py` right after the piece checks, which is seconds instead of a full export.
- The piece checks (`tools/animation/figure_checks.py`) fail the build on `centring-cm` (mean distance of trouser rings to the leg axis, at most 3 cm), `inter-leg` (share of trouser vertices between the thighs, at most 1 %) and `torso-width` (narrowest piece-to-skin width ratio over the trunk, at least 0.96). Measured on the first fit: torso width 0.78 to 0.88 before and 1.02 to 1.14 after, inter-leg share 10 to 27 % before and under 1 % after, leg centring about 10 cm before and 1.6 to 2.3 cm after.
- A generated shirt is prepared with `prepare_generated_piece.py torso SOURCE.glb OUT.glb ICON.webp 180` (the image-to-3D result faces +Y, so it is turned half a round) and `figure_pieces.py` fits it as `garment-tunic-<variant>` in place of the tunic: its width and depth follow the tunic's waist, not its span, because the rest pose holds the arms out, and the sleeves take the weights of the nearest tunic vertices so they follow the arms. The game treats `tunic-<variant>` as the tunic for what it covers (the shirt body underneath) but shows the arm skin, since the short sleeves leave the arms bare.
- Each boot vertex averages the weights of its four nearest vertices among the original boot and the leg skin on its side, so the shaft bends with the calf. Under the ankle the boot is a stiff sole instead: the foot bone behind the ball of the foot, the ball bone (`ball_l`, `ball_r`) in front, with a 2.4 cm bend between, so the toe neither curls nor creases when the foot rolls.
- Placed on the leg rather than on the bones: the rest pose stands the legs apart, so the boot is centred on the leg skin at the ankle and its shaft leans along the shin above it. A shaft reaching the knee would cut into the bent leg, so the riding boot stops 6 cm below the knee joint. Both boots are tall: a shorter shaft is drawn up to that same height from 3 cm above the ankle, the foot keeping its shape, so the laced boot meets the calf as the riding boot does instead of leaving bare shin. Drawn only to the original boot's top, the edge of the hidden calf panel showed above its cuff at every step.
- At rest the shaft is widened ring by ring, up to 1.3 times, until it clears the leg skin it leaves by 6 mm, and its collar is shifted onto the leg with one move eased in from the ankle. One scale and one shift keep the boot whole: pushing vertices out one by one, or centring each ring on its own, tore the shaft and let the skin through.
- Every boots variant hides the bare foot (`skin-boots`) and the calf panel the figure's own boots hide (`skin-boots+calf`, split from the foot for this). That panel reaches down to the heel: widening the laced boot's foot to clear it made the boot a third longer than the figure's own and pushed it forward of the ankle, so a tall boot's fitting leaves it out.
- Known limits: the crossing check still reports both boots' rims touching the shins and the trousers near the knee, and the cloak's hem brushing a boot in a carrying gait: these are listed, not refused. In the walk, the edge of the hidden calf panel can show for a moment at the front of the shin above either boot's cuff.
- In game the `ridingBoots` item shows it; chests can hold one.
- Their licence is the helmet's: InstantMesh runs the Zero123++ and nvdiffrast weights under non-commercial terms.

## Rebuilding the figures with generated garments

`KINFALL_BUILD_HOST=user@host tools/build-figures.sh [--sheet]` builds both figures on a build host (man, then woman, one after the other: side by side the first is killed for memory), runs a signal-killed Blender again up to three times, brings `assets/ford/*-average-outfit.glb` back and runs `node tools/update-figure-hashes.mjs`, which rewrites their sha256 in `src/render/model-manifest.ts` and `THIRD_PARTY.md`. `KINFALL_BUILD_SHELL` wraps the remote shell (for example `wsl.exe -d Ubuntu -u USER -- bash -s`); the Blender and pack paths are overridable, see the script header.

`tools/animation/figure_checks.py` prints a `CHECK` line per generated piece during the build: height against the garment it replaces (within 15 percent), the share of vertices within 3 mm of a covered skin panel (at most 10 percent; the known pieces measure 3 to 5 percent), whether the widening cap was reached (a WARN) and the lowest edge in centimetres, which shows a "long" piece that stops at the calf. A FAIL stops the build unless `KH_ALLOW_CHECKS=1`.

Fit work goes check first, export last (a full export is 4 to 11 minutes a figure, a check is seconds):
- `KINFALL_BUILD_HOST=user@host tools/build-figures.sh --sweep TORSO_WIDEST=1.2,1.3,1.4` loads each figure once (`tools/animation/fit_sweep.py`), refits the generated pieces for every value of one numeric constant of `figure_pieces.py` or `figure_checks.py` (`TORSO_WIDEST`, `SHIFT_LEGS`, `CLEARANCE`, `WIDEST`...) and prints every check of every piece for every value, plus a gait line for information (`gait-crossings n/total`: the sampled frames of the walking clips where a trousers piece crosses the bare legs; the known pieces cross on every frame, so watch for a drop), then one table. Every line starts with `CHECK`, the only prefix the launcher lets through from the build host. Nothing is exported. Sweep once with a wide list of values, then again around the winner, instead of building once per constant.
- `KH_CHECKS_ONLY=1 tools/build-figures.sh` stops both builds right after the piece checks.
- A passing sweep (one value with no FAIL per figure) or checks-only run writes a receipt for the exact `tools/animation` tree into the gitignored `.jarvis-artifacts`; a full export refuses to start without it, so a changed tree is always checked first. `KH_SKIP_RECEIPT=1` overrides it with a warning.
- Every build prints its phase times as `CHECK PHASE <name> <seconds>` (`figure_phases.py`): pack load, rig mapping, clip import, piece placement and fit, checks, gear and cloak, crossing clearance, glTF export.

With `--sheet`, `render_piece_sheet.py` (Blender 4.2) writes one contact sheet per piece into `.jarvis-artifacts/figure-sheets`: the original garment on top, the piece below, at rest, walking and crouching, from the front, the side and the back.

## Adding a generated garment

On 2026-12-11 the operator rejected the five generated garments (hemp shirt, leather and mail armour, hemp breeches, cloth trousers and laced boots) and M-2022 took them out of the game: their pieces, icons, items, rows and loot entries are gone, and a save that held them drops them on load (save version 10, `src/app/save-rejected-garments.ts`). No torso or trousers piece is declared now, so `node tools/garments.mjs write` has no neighbouring generated row to insert next to: the rows of the first new garment are written by hand, then `check` keeps them complete.

1. Generate the piece (InstantMesh on a build host), prepare it with `tools/animation/prepare_generated_piece.py KIND SOURCE.glb OUT.glb ICON.webp [TURN]` and put the GLB in `tools/animation/pieces/<kind>-<variant>.glb` (`torso` or `trousers`) and the icon in `assets/ui/items/<kebab item>.webp`.
2. Declare it once in `tools/animation/garments.json`: kind, variant, item id, garment key (`tunic-<variant>`, `trousers-<variant>`), slot, size, grams, protection per body part, English and French names and description, wild loot flag.
3. `node tools/garments.mjs write` inserts the missing rows (inventory item and garment maps, protection, item label, item icon, wild loot, both catalogs, the THIRD_PARTY icon row) next to a neighbouring generated item and never rewrites an existing one; `node tools/garments.mjs check` lists every place still lacking one. The check also runs in the test suite on the real repository, so a piece without its rows fails CI.
4. `KINFALL_BUILD_HOST=user@host tools/build-figures.sh --sheet` rebuilds both figures, prints the piece checks, rewrites the figure hashes and renders the contact sheets to read.
5. `tools/capture.sh <branch> garment-studio:<item>` and `garment:<item>` (the Studio, then the game with real clicks) capture it on both bodies; `shirt-studio` and `shirt` take the first declared garment.

Add a test row in `src/render/figure-equipment.test.ts` only when the garment brings a new covering rule.

## Item specs (M-2176)

The carried items are described as data in `tools/animation/item_specs.json` and built by `tools/animation/item_spec.py` through the `Mesh` primitives of `figure_item_models.py`. `weapons` give the sword's and the knife's blade, guard, grip and sheath sizes in metres. `items` hold one entry per item of primitives (rations, bandages, venison, hide, bone): a `name` (the object name, `item-<kind>`) and `parts`, a list of `{"op": "box" | "tube" | "ball" | "prism", "colour": ...}` with the arguments of the matching `Mesh` method (`size`, `centre`, `r1`, `r2`, `depth`, `segments`, `turn` as `"y90"`, `radius`, `scale`, `top_only`, `sections`). Colours are the names of `COLOURS`. A new item of these primitives is one entry and no Python; `item_spec.load()` refuses an unknown primitive, a missing field or an empty list, naming the item (`tools/item-spec.scenario.test.ts`, no Blender). Belts, the pack, the helmet and the blade and sheath shapes stay code builders, as they depend on the body they fit.

`tools/animation/dump_items.py` prints one `CHECK ITEM <name> <hash>` line per carried item (an order independent hash of its vertices, faces and materials), so a change of how the items are described is proved to leave their meshes untouched: M-2176 moved the five items and the two weapons onto specs and all 14 hashes (belts, helmet, pack and weapons included) matched the old code's, and the old code's hashes were the same on a second run.

## Adding a game item (M-2177)

`KINFALL_BUILD_HOST=user@host tools/new-item.sh <id> game parts [--size WxH] [--grams N] [--name EN] [--desc EN] [--fr-name FR] [--fr-desc FR]` adds an item that lies on the ground and rides in the backpack, modelled in `game-items.glb` from the primitives of `item_specs.json`. `tools/animation/new_item.py` lists it everywhere an item is listed: a placeholder box in `item_specs.json` (with `home: game` and its backpack `cell`), the inventory size, the icon table, the labels, the ground model, the studio manifest and its frozen list test, both catalogs (the French text defaults to the English one: pass `--fr-name` and `--fr-desc`) and a `THIRD_PARTY.md` icon row. The script then builds `game-items.glb` with Blender 4.5 and renders the icon with Blender 4.2 (`KINFALL_BLENDER_RENDER`: the 4.5 render crashes headless on the build host) on the host, brings both back and writes their hashes (`tools/update-item-hashes.mjs`). Reshape the parts in `item_specs.json`, then `tools/new-item.sh --build <id>` rebuilds. Without a host it scaffolds and prints the Blender commands. Worn pieces and items with a code builder (belts, helmet, blades) are not covered.

Proved with a throwaway `whetstone`: every listing written, the GLB and icon built on the build host, the tests of `src` and `content` green once its line was in the frozen objects list, then reverted. Rebuilding the existing game items gave the same `game-items.glb` SHA-256 as the shipped file. The three belts got their missing inventory icons (`rope-belt`, `leather-belt`, `pouch-belt`, rendered from `man-average-outfit.glb`).

## Belts

`garment-belt-rope`, `garment-belt-leather` and `garment-belt-pouch` are hand-modelled in Blender (`belt` in `tools/animation/figure_item_models.py`, no generation) and fitted by `hang_belts` in `tools/animation/figure_items.py`: a ring a hand above the hips, measured over the torso only (the sleeves hanging at the hips would widen it), bound to the tunic and trousers it lies on. They are the Belt slot's variants in the Studio; `itemGarments` maps `ropeBelt`, `leatherBelt` and `pouchBelt` to them. The belt knife's row is below the band; the cloak and the sheaths are not checked against it. `tools/capture.sh <branch> belts-studio` shoots each belt on both bodies from the front, side and back. The items still have no icon of their own.

## Quick look at a built figure

`KINFALL_BUILD_HOST=user@host tools/build-figures.sh --preview KIND[,KIND]` (for example `--preview belt`) builds nothing: it sends the GLBs of `assets/ford` and `tools/animation/render_gear_sheet.py` to the build host, renders both bodies side by side with Blender 4.2 and brings back one contact sheet per `garment-<kind>-<variant>` into `.jarvis-artifacts/gear-sheets`. Each sheet has three rows (the piece on the bare skin, over the tunic, trousers and boots, and under the cloak too), and each row shows rest, walk and crouch from the front, side and back. It prints `CHECK PREVIEW` lines with each piece's vertex count, size and height. Take this look first after a build: a full rebuild takes ten minutes and a browser capture of the Studio three, and the sheet showed in one pass what the Studio captures had hidden (a ragged band at the hem, a pouch weighted to the arm).


## Body references for worn items (M-2197)

Worn pieces are built on the measured body, not on guessed sizes. `tools/body-reference.sh` imports the built figures on the build host and writes `tools/animation/references/body-man.json` and `body-woman.json`: the box the head fills at every height, in the helmet frame (the figure helmet's brim width is 1 unit, about 0.34 m; the real head is only 0.54 units wide). `tools/animation/build_helmet_variants.py` lofts every helmet shell from the union of both boxes and prints `CHECK` lines with the deepest penetration and smallest gap per helmet. Known limits: the shoulders are not measured yet, and the lowered back rim of the leather cap, skullcap and nasal helm still sinks 20 to 27 mm into the skull proxy. Every future piece, on the head or elsewhere on the body, must start from these references (see the item kit mission for hands, belt, back and torso).

## Item kit: references, contact check, proportions (M-2199)

Every worn or carried item starts from the measured bodies and is proven against them.
- **References.** `tools/body-reference.sh` (Blender on the build host) writes `tools/animation/references/body-<man|woman>.json`: the head boxes in helmet units (`rows`), and in metres the head and tail of every bone (`bones`: hands, forearms, hips, thighs, spine, feet), the clothed torso box every 5 cm (`torso`) and the sole height (`sole_z`). Rerun it whenever a figure changes.
- **Proportions.** `python3 tools/animation/proportions.py [head|blade|pack|belt|boots|all]` prints the sizes to expect from those numbers (a one-hand blade about 1.5 to 2.2 times forearm plus hand, a pack no wider than the shoulder bones, a belt as the waist). `tools/new-item.sh` prints them when it scaffolds an item.
- **Contact check.** `tools/check-items.sh [--report]` runs `tools/animation/item_check.py` on both built figures: one `CHECK` line per carried or worn mesh with the floating gap and the deepest penetration into the skin and clothes, in millimetres (floats over 25 mm, sinks over 30 mm, garments are only checked for floating). Without `--report` it exits 1 when an item floats or sinks.
- **Look at it.** Numbers do not replace the eye: `tools/capture.sh <branch> helmet <dir>` renders a piece on the man and the woman from the front, back and sides; read those images before handing a piece over.

Audit of the figures as built on 2026-12-13 (rest pose, man / woman): the belts, boots and helmet touch the body; the hilts and sheaths hang 37 to 66 mm off the thigh on the right hip (floats) and sink 44 to 57 mm into it on the left hip; the belt knife floats 40 mm on the man; the pack variants that sit over the cloak read as floating only when the cloak is not counted as a surface (it is now). Sheath hang is the known gap: fix it from the hip bone of the references, not by eye.

### Sheath audit, second pass (M-2204)

`tools/check-items.sh` now judges the items on the idle clip (frames every 8), without the arms and sleeves, and reports the closest approach over those frames. Measured on 2026-12-13: the left hip sword and its hilt are 10 to 15 mm off the clothes (fine); the right hip hilt is 48 to 82 mm off on the man and the woman's right knife hilt 48 mm, so the right side still floats; deep penetrations (80 to 118 mm) are reported as `SINKS?` because the inside test uses the nearest face normal, which is unreliable on open cloth, and are not enforced. Tried and rejected: pulling the right scabbard in (lean 28 to 20 degrees) makes `garment_cloth.clear_gait` fail ("Run@28: the cloak cannot clear the gait"), so the right hang is bound by the cloak in the run clip. Fixing the right hip needs the cloak's clearance and the right hang designed together; that is the next mission, not a constant to turn. The swing keys of the sheath bones print as `CHECK` lines now.

## Looking at worn pieces: tools/worn-views.sh (M-2208)

`KINFALL_BUILD_HOST=... tools/worn-views.sh [helmet-leather ...]` puts each helmet GLB on the man and on the woman in their idle stance (the figure is imported once per body) and renders six orthographic views on the build host's card with Cycles on the GPU, 12 samples (about 0.35 s a view, about 12 s for one piece on both bodies): front, three-quarter, left, back, right, top. Sheets land in `.jarvis-artifacts/worn-views/<body>/<piece>-sheet.png`. Cloak, pack, hood, hair and carried gear are hidden so the piece is judged alone. This replaces the in-game capture for models: it takes seconds, and shows what a mesh check cannot (the nose and cheeks of the man pushed through the first great helm; the coif read as a chess pawn from the side). Rework done with it: great helm with brow, crown and neck bands, rivets and room for the face; coif cut above the shoulder flare; nasal helm with a fine continuous crest and a thinner rim. The leather cap, skullcap and skull crown are not reworked yet.

Known limits of the helmet pass (M-2208): the shells are fitted on the measured head with its depth capped at 0.64 of the brim width (the boxes count the leaning back as head), the nasal helm is a cone of about 24 cm with a nasal bar, a neck guard and a crest, the cap has a rolled brim and ear flaps with cords. Still open: the nasal bar leaves the nose at an angle, the great helm top is flat and its slit and holes are flat dark boxes (cut them with a Boolean difference), the skull crown is plain white with heavy horns, bevelled edges still use smooth normals (add a Weighted Normal modifier), and the shells follow the measured boxes instead of a shrinkwrap on the skin. Real sizes used: nasal helm 23 to 25 cm high and 19 to 20 cm wide, great helm 29 to 34 cm high with a slit 1.3 cm wide, head 15 to 17 cm wide and 22 cm deep with hair.

## Body reference pose (2026-12-13)

`tools/animation/body_reference.py` now puts the figure in the idle stance (the `Idle_rig` action at its first frame) before it
measures anything, the same way `tools/animation/render_worn_views.py` does. Until then it read the pose the glTF import ends
on, a sneak leaning forward: the head rows ended at 0.61 brim unit instead of 0.30, `sole_z` was 0.044 instead of -0.012, the
brim width was 0.343 m instead of 0.336 m for the man, and the torso rows (13 and 12, now 25 and 23) were cut short. The bones
did not move by more than 1 cm. Only `tools/animation/proportions.py` and `tools/animation/build_helmet_variants.py` read the
reference; `tools/animation/item_check.py` and the garment tools measure the body themselves. The files carry `"pose": "idle"`
and `tools/body-reference.test.ts` fails when they do not. See `docs/design/equipment-craft.md` for the method built on it.
