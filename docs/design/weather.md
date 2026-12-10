# Weather you can see and hear

The sim only knows whether it rains (`src/sim/weather.ts`, unchanged). Everything below is read-only presentation
of that one fact.

## The rain share

`rainShare(hours)` in `src/app/region-weather.ts` turns the yes or no into a value from 0 to 1 by looking half a
game hour either side, so rain builds up before a spell and dies away after it. The sky, the fog, the streaks and the
sound all read this one number, so they never disagree and never jump.

## What it does

- **Streaks**: one pooled particle system (`src/render/region-rain.ts`) of tall, thin, pale, translucent streaks
  falling around the camera, leaning a little down the shared wind. Pool sizes: 450 on high, 300 on medium, 160 on low;
  none with reduced motion. The pool is sized once and a frame only moves the emitter and sets the rate.
- **Sky and light**: at full rain the sun and sky fill lose 40 percent, the painted sky 30 percent, the fog thickens
  by 0.0024 and its colour is pulled halfway to a flat grey. Reduced motion keeps this, since it is not motion.
- **Air life**: dust, pollen and fireflies fade out in the rain.
- **Sound** (`src/audio/ambience.ts`, plain Web Audio, no asset): a hiss of high filtered noise with a duller patter
  under it on the ambience bus, easing in over a few seconds; the birds keep quiet while it rains.

## Cost and limits

No sim change and no save change. The layer allocates nothing per frame. Defects: the streaks are not occluded by
roofs or the canopy, and there is no wet look on the ground or the garments.
