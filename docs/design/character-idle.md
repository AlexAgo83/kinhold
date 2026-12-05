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

Walk uses `Walk_Loop` and Run uses `Jog_Fwd_Loop`. Measured ankle travel is 0.658 and 1.337 rig units per cycle, respectively, averaged across both bodies. The region advances locomotion by display distance divided by scaled stride length. The creator previews the same clips at walking and running pace in place.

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
