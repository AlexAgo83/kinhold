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

## Slider bounds

Current bounds in `src/ui/character-creator-appearance.ts`: height 0.90 to 1.10 (1.55 to 1.89 m), shoulders 0.80 to 1.25, legs, arms and head 0.85 to 1.15. They can widen as long as the figure stays credible at both ends.
