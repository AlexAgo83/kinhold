# World handedness

**Recommendation.** Keep the current field and Broad orientation for now. They agree with each other, and a source correction buys conventional navigation at the cost of revalidating the field renderer, screen-relative controls, spatial sound and the published field captures. If east-right becomes a product requirement, switch both views together. Start with a region-only left-handed Babylon scene and keep saved plan coordinates and bearings. Gate that choice on mesh, model and shadow checks before committing to the rest of the conversion.

## Where the mirror comes from

The Broad plan defines metres east and north as increasing plan X and Y ([broad-plan.md](broad-plan.md#frame), [world-map.ts:3](../../src/app/world-map.ts#L3)). Lanternfell and Furrow Market give independent north/east landmarks in the M-2020 browser check ([world-map.browser.spec.ts:230](../../tools/world-map.browser.spec.ts#L230)). The generic `MapPoint` comment says “y south” ([point.ts:1](../../src/sim/point.ts#L1)). For the active Broad and field integration, use the authored plan and the camera's north reset as the authority. Simulation movement derives bearing with `atan2(dx, dy)`, so zero points along increasing Y and a quarter turn points along increasing X ([field-orders.ts:264](../../src/sim/field-orders.ts#L264)).

The field opts into Babylon's **right-handed** scene at [region-scene.ts:98](../../src/render/region-scene.ts#L98). The following lines account for the sign:

1. Plan `(x, y)` becomes render `(x, height, y)`. See the member placement at [region-member.ts:37](../../src/render/region-member.ts#L37), and both ends of the camera target vector at [region-scene.ts:354](../../src/render/region-scene.ts#L354). East is +X, up is +Y, and north is +Z.
2. At yaw zero, the eye is south of the target and looks toward +Z. The eye offset uses sine for X and cosine for Z, then calls `camera.setTarget(target)` ([region-scene.ts:365](../../src/render/region-scene.ts#L365)). The compass resets the rig to zero modulo a full turn ([ford-camera.ts:79](../../src/render/ford-camera.ts#L79), [ford-camera.ts:90](../../src/render/ford-camera.ts#L90)).
3. With that right-handed view, the horizontal screen axis is the forward vector crossed with world up. Looking along +Z gives screen-right along -X. More generally the horizontal right vector in plan coordinates is `(-cos(yaw), +sin(yaw))`, exactly the basis used to pan ([ford-camera.ts:62](../../src/render/ford-camera.ts#L62)). [field-picking.ts:124](../../src/render/field-picking.ts#L124) uses Babylon's scene view-projection matrix to produce CSS pixels. North projects above the focus with the camera pitched down. No extra sign is applied to the projected X there.

Terrain follows the same axes. Columns increase X and rows increase Z, with vertices at `(x, height(x,z), z)`. The regular quad indices, stitched LOD fan and height-gradient normals determine faces and lighting ([ford-ground.ts:69](../../src/render/ford-ground.ts#L69), [ford-ground.ts:98](../../src/render/ford-ground.ts#L98), [ford-ground.ts:141](../../src/render/ford-ground.ts#L141)). Those indices have no role in the camera's projection of a point. The distant horizon uses the same builder ([region-horizon.ts:36](../../src/render/region-horizon.ts#L36), [region-horizon.ts:65](../../src/render/region-horizon.ts#L65)). M-2020 (PR 380, commit `3bfc0f5`) added a second, intentional reflection at the Broad map draw call. It flips the raster with `scale(-1, 1)` and separately reflects label anchors so the text stays upright ([world-map-image.ts:243](../../src/app/world-map-image.ts#L243), [world-map-image-labels.ts:62](../../src/app/world-map-image-labels.ts#L62)).

### Measured projection

Node 22.22.3 and the installed Babylon 9.38.1 NullEngine. The probe loaded the real rig and projection/picking functions with Vite SSR, used a flat datum, and reproduced the field camera eye placement and clip planes at 1,000 × 800 CSS px. The rig's overview sets a 400 m viewing distance for this probe and pitches down 80 degrees so the landmarks at 100 m stay in the viewport. The probe contains no terrain mesh. Each projected pixel was also cast back through the real picking helper onto the same plane. Max round-trip error was 0.0097 m for each variant.

| Projection | Focus (x, y) | 100 m east (x, y) | 100 m north (x, y) |
| --- | ---: | ---: | ---: |
| Current field, right-handed, east +X | 500.00, 400.00 | 300.67, 400.00 | 500.00, 211.87 |
| Candidate field, left-handed, east +X | 500.00, 400.00 | 699.33, 400.00 | 500.00, 211.87 |
| Candidate field, right-handed, east -X | 500.00, 400.00 | 699.33, 400.00 | 500.00, 211.87 |
| Current Broad map, 1 m/px | 500, 400 | 400, 400 | 500, 300 |

At 1 px/m, the Studio World transform measured offsets of (+100, 0) east and (0, -100) north. On the existing north-facing rig with reduced motion, one 50 ms right-pan update moved the overview focus 10.15 m west. A right-turn update of 50 ms added 0.090 rad and a positive 100 px orbit input added 0.800 rad. Those are synthetic rig inputs and bearings, independent of browser timing.

To reproduce the field rows, run this from the repository root. The camera height expression specializes the real ground/water clearance to flat ground and no water.

```js
// Run with node --input-type=module and paste on stdin.
import { createServer } from "vite";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Scene } from "@babylonjs/core/scene.js";

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false },
});
try {
  const { createFordCamera } = await vite.ssrLoadModule("/src/render/ford-camera.ts");
  const { fieldPicking } = await vite.ssrLoadModule("/src/render/field-picking.ts");
  const rig = createFordCamera({ x: 512, y: 512 }, 1024, true);
  rig.toggleOverview({ x: 512, y: 512 }, 400);
  rig.north();
  const view = rig.update(16);
  for (const [label, rightHanded, eastSign] of [
    ["current RH", true, 1],
    ["candidate LH", false, 1],
    ["candidate RH reflect X", true, -1],
  ]) {
    const engine = new NullEngine({ renderWidth: 1000, renderHeight: 800 });
    const scene = new Scene(engine);
    scene.useRightHandedSystem = rightHanded;
    const camera = new FreeCamera("region-camera", Vector3.Zero(), scene);
    camera.minZ = 0.15;
    camera.maxZ = 32768;
    camera.fov = 0.93;
    const point = (dx, dy) =>
      new Vector3(eastSign * (view.target.x + dx), 1.15, view.target.y + dy);
    const target = point(0, 0);
    const reach = Math.cos(view.pitch) * view.distance;
    camera.position.set(
      target.x - eastSign * reach * Math.sin(view.yaw),
      target.y + Math.sin(view.pitch) * view.distance,
      target.z - reach * Math.cos(view.yaw),
    );
    camera.setTarget(target);
    scene.setTransformMatrix(camera.getViewMatrix(), camera.getProjectionMatrix());
    const pick = fieldPicking({ clientWidth: 1000, clientHeight: 800 }, scene, camera);
    for (const [name, dx, dy] of [["focus", 0, 0], ["east", 100, 0], ["north", 0, 100]]) {
      const expected = point(dx, dy);
      const screen = pick.project(expected);
      const ray = pick.ray(screen);
      const distance = (expected.y - ray.origin.y) / ray.direction.y;
      const hit = ray.origin.add(ray.direction.scale(distance));
      console.log(label, name, screen.x.toFixed(2), screen.y.toFixed(2),
        "ray error m", Vector3.Distance(hit, expected).toFixed(4));
    }
    engine.dispose();
  }
} finally {
  await vite.close();
}
```

These results establish the projection and inverse-ray signs. A NullEngine probe leaves material culling, skinning, shadows, spatial stereo and real field input to the follow-up.

## Scope of a source flip

The lower-coordinate-churn candidate is a left-handed **region** scene with the same plan-to-render mapping. A right-handed scene with `renderX = -planX` would also work. That variant needs a shared forward and inverse conversion at every plan/render boundary, including directions, instance transforms and picks. A reflection has determinant -1, so reflecting baked-in vertex positions reverses triangle orientation unless winding or front-face handling compensates. A projection or CSS reflection alone would also require remapping input and overlays and would leave the world/audio relationship implicit.

| Surface | Work and boundary |
| --- | --- |
| Scene, camera and screen picks | Set region scene handedness before assets load. Keep the eye/focus bearing math and metre coordinates for LH. Exercise projection, picking and its consumers in both directions. The return from a ground ray to a move order is at [region-scene.ts:599](../../src/render/region-scene.ts#L599), with shared hover setup at [region-scene.ts:233](../../src/render/region-scene.ts#L233). Check bodies, plants, loot, drag selection, formation spacing, route dots, off-screen indicators and DOM HUD anchors with asymmetric fixtures. RH reflection also needs inverse-mapped hits, bounding boxes and projected model/body headings. |
| Pan, turn and mouse | Right becomes `(+cos(yaw), -sin(yaw))` in [ford-camera.ts:62](../../src/render/ford-camera.ts#L62) and [ford-camera.ts:209](../../src/render/ford-camera.ts#L209). Verify arrows/rebound keys, Shift, right drag and trackpad gestures. Preserve pointer-follow for ground pan ([ford-camera.ts:185](../../src/render/ford-camera.ts#L185)). Keep turn-right positive and turn-left negative as plan bearings so right from north aims east after the change ([ford-input.ts:66](../../src/app/ford-input.ts#L66), [ford-camera.ts:230](../../src/render/ford-camera.ts#L230)). Middle drag currently adds positive yaw for a rightward drag ([ford-input.ts:269](../../src/app/ford-input.ts#L269), [ford-camera.ts:178](../../src/render/ford-camera.ts#L178)). Preserve the apparent direction of landmark travel during orbit by reversing the horizontal drag sign if the interaction is grab-to-orbit. Verify the chosen gesture explicitly, along with vertical tilt, pinch, follow, centring and reduced motion. |
| Compass and regional overview | Keep north reset and the saved bearing. Check the needle's CSS sign from the projected north vector at yaw +90 degrees, -90 degrees and 180 degrees ([region-hud.ts:375](../../src/ui/region-hud.ts#L375)). At +90 degrees north is on screen-left after the flip, consistent with the current `-yaw` needle rotation. No separate live minimap was found. M opens Broad ([region-session.ts:342](../../src/app/region-session.ts#L342)). The older region overhead view described in [camera-and-controls.md:45](camera-and-controls.md#L45) survives as a rig method ([ford-camera.ts:141](../../src/render/ford-camera.ts#L141)); it inherits the new projection and should keep its round trip. |
| Broad map | Undo the M-2020 raster transform and label-anchor reflection. Use the north-west raster corner in [world-map-session.ts:258](../../src/app/world-map-session.ts#L258). Reverse horizontal plan-to-pixel, inverse and drag signs together ([world-map-view.ts:60](../../src/app/world-map-view.ts#L60)); verify cursor-anchored zoom and clamping. Reverse the company arrow's horizontal component ([world-map-session.ts:323](../../src/app/world-map-session.ts#L323)) and reorder east/west cone edges to preserve the documented viewer-left/right order ([world-map-camera.ts:77](../../src/app/world-map-camera.ts#L77)). Keep terrain, roads, rivers and explored fog in source raster order and keep text drawn upright. `cameraOnMap` can read the existing plan-like scene pose for LH. A reflected RH pose needs conversion first ([world-map-camera.ts:46](../../src/app/world-map-camera.ts#L46)). Update the Broad design notes and the offline renderer's presentation contract ([world-map-render.mjs:125](../../tools/world-map-render.mjs#L125)). |
| Studio views | World Studio already uses east-right ([world-map.ts:65](../../src/app/world-map.ts#L65), [world-frame.ts:4](../../src/app/world-frame.ts#L4)). Check tile picking, labels, comparison, Relief, Seams and Checksum for parity with matching Broad coordinates ([world-view.ts:242](../../src/app/world-view.ts#L242), [world-view.ts:388](../../src/app/world-view.ts#L388)). Standalone model, character and flora previews use their own right-handed scene ([model-preview.ts:43](../../src/render/model-preview.ts#L43)). Keep its orbit and asset presentation, and verify shared asset helpers still work in each scene. |
| Ground, water and streaming | LH keeps tile IDs, worker samples, heights, walkability, LOD distances and the triangle diagonal. Inspect culling for the normal grid, stitched fan, underlay, ground details, blood decals and the intentionally different river versus pool/lake normals ([region-tiles.ts:320](../../src/render/region-tiles.ts#L320), [region-terrain.ts:34](../../src/render/region-terrain.ts#L34), [region-water.ts:174](../../src/render/region-water.ts#L174)). Fix renderer face orientation where required. Keep texture and height sample alignment when changing winding. RH reflection also needs converted origins, positions, normals, ray-to-plan queries and bounds, with tile streaming and generator lookups performed in plan metres. |
| Figures, models and flora | Check GLB loader/root conversion, model forward and local left/right, feet grounding, hand attachments, chests and loose items, residents, animals, decals and asymmetric equipment ([model-assets.ts:52](../../src/render/model-assets.ts#L52), [region-member.ts:37](../../src/render/region-member.ts#L37), [region-pack.ts:149](../../src/render/region-pack.ts#L149), [region-resident.ts:100](../../src/render/region-resident.ts#L100)). The manual ground-item Z reflection is local to the model and needs its own check ([region-loot.ts:87](../../src/render/region-loot.ts#L87)). Preserve seeded flora placement, river exclusion and arrival clearing. Verify thin instances, billboard facing, fade, wind and plant hit boxes ([region-flora.ts:148](../../src/render/region-flora.ts#L148), [region-flora.ts:175](../../src/render/region-flora.ts#L175), [region-scene.ts:143](../../src/render/region-scene.ts#L143)). RH reflection also affects rendering of each position and orientation. |
| Sun, moon and shadows | The geographic azimuth stays east at dawn, south at noon and west at dusk ([ford-light.ts:390](../../src/render/ford-light.ts#L390), [ford-light.ts:403](../../src/render/ford-light.ts#L403)). LH keeps those world vectors. Verify directional light versus sky discs, cloud occlusion, sky material orientation, shadow caster culling and cascade alignment ([ford-light.ts:122](../../src/render/ford-light.ts#L122), [ford-light.ts:267](../../src/render/ford-light.ts#L267), [sky-dome.ts:40](../../src/render/sky-dome.ts#L40)). RH reflection requires mapping both sky and light vectors and checking shader or texture sampling in the same frame. |
| Wind, rain and effects | Wind uses `(cos(direction), sin(direction))` in plan X/Y. Keep that bearing for scent and hunting ([world-wind.ts:64](../../src/render/world-wind.ts#L64), [region-session.ts:560](../../src/app/region-session.ts#L560), [region-pack-session.ts:748](../../src/app/region-pack-session.ts#L748)). Verify grass and flora shader motion, rain streaks, drifting particles and gust phase all follow the same projected direction ([world-life.ts:72](../../src/render/world-life.ts#L72), [flora-sway.ts:55](../../src/render/flora-sway.ts#L55), [region-rain.ts:116](../../src/render/region-rain.ts#L116), [world-particles.ts:169](../../src/render/world-particles.ts#L169)). LH retains numeric displacements. RH reflection converts the render vectors and queries gust phase in plan space. |
| Spatial sound | Separate the plan-like view pose used by the map from the pose sent to Web Audio. Today the field forwards scene XYZ for the listener, river and footsteps, and builds event/combat positions directly from plan points ([region-scene.ts:503](../../src/render/region-scene.ts#L503), [region-sounds.ts:60](../../src/app/region-sounds.ts#L60), [region-sounds.ts:102](../../src/app/region-sounds.ts#L102)). For LH with forward +Z, convert position, source positions and orientation together to audio's right-handed frame, for example negate Z so north maps to -Z and east stays +X. Keep river lookup in plan space. Validate both the HRTF effects and ambient river path, plus distance attenuation ([audio-engine.ts:99](../../src/audio/audio-engine.ts#L99), [effects.ts:58](../../src/audio/effects.ts#L58), [ambience.ts:95](../../src/audio/ambience.ts#L95)). A listener-only conversion would give inconsistent spatial relationships. |
| Saves and simulation | Keep the `MapPoint` position and clockwise-from-north plan bearing contract. Member saves currently read render X/Z and rotation directly because they equal the plan values ([region-member.ts:54](../../src/render/region-member.ts#L54)); camera saves already serialize rig focus and yaw ([ford-camera.ts:103](../../src/render/ford-camera.ts#L103)). LH can keep that numeric mapping and must keep any GLB-facing correction below the serialized transform. RH reflection requires inverse conversion on save, or distinct logical and visual transforms. Existing saves preserve the same geographic focus, heading, orders, loot, world seed and explored cells. No schema bump or migration for a presentation flip. A plan-coordinate rewrite would instead require migrating current and legacy snapshots and their coordinate-bearing contents ([ford-save.ts:35](../../src/app/ford-save.ts#L35), [ford-save.ts:129](../../src/app/ford-save.ts#L129), [ford-save.ts:444](../../src/app/ford-save.ts#L444)). |
| Tools and captures | Update scripts that encode compass sweep order, pointer offsets or visible bank/horizon side. Start with the map renderer, the cardinal loops and the region capture scenario registry ([world-map-render.mjs:137](../../tools/world-map-render.mjs#L137), [region.browser.spec.ts:443](../../tools/region.browser.spec.ts#L443), [region-capture.browser.spec.ts:238](../../tools/region-capture.browser.spec.ts#L238), [region-capture.browser.spec.ts:673](../../tools/region-capture.browser.spec.ts#L673)). Review the scripted yaw and screen deltas in `capture-{biome-walk,generated-tile,walk-broad,horizon,flora,garment,helmet,boots}.ts` and the field interaction captures. Preserve fixture plan coordinates and convert screen offsets or derive them from projected markers and bearing targets. `capture.sh` can keep its dispatch contract. |

Only the render layer, presentation adapters, tools and their expectations need changes for the proposed cutover. The same submitted plan-space move keeps the same simulation result. A given screen-space gesture can now select a different plan-space location, as intended.

### Directional test and checksum audit

- **Broad expectations to change.** [world-map-view.test.ts:25](../../src/app/world-map-view.test.ts#L25) asserts east-left and tests the inverse. Check its drag and zoom cases too. [world-map-camera.test.ts:26](../../src/app/world-map-camera.test.ts#L26) asserts north/up, east/left, south/down and west/right, including edge order. [world-map-image.test.ts:181](../../src/app/world-map-image.test.ts#L181) pins the mirrored label anchor. [world-map.browser.spec.ts:105](../../tools/world-map.browser.spec.ts#L105) pins the horizontal drag result and [world-map.browser.spec.ts:243](../../tools/world-map.browser.spec.ts#L243) puts Furrow Market left of the company. Keep the raw north-up raster, fog and shading tests, including the source anchor test at [world-map-image.test.ts:176](../../src/app/world-map-image.test.ts#L176).
- **Field expectations to verify or retarget.** [ford-camera.test.ts:46](../../src/render/ford-camera.test.ts#L46) checks numeric key and orbit signs, and its drag check only tests that the focus moved. Add explicit screen-relative cardinal checks in a flip. Audit [ford-input.test.ts:83](../../src/app/ford-input.test.ts#L83), [region.browser.spec.ts:104](../../tools/region.browser.spec.ts#L104), its cardinal sweep starting at [region.browser.spec.ts:443](../../tools/region.browser.spec.ts#L443), and [region-hud.browser.spec.ts:261](../../tools/region-hud.browser.spec.ts#L261). The sweep's current positive step from +90 degrees numerically reaches south, west, north, although the strategic list begins east, north, west, south. Derive capture names from measured bearings. Check [ford-light.test.ts:62](../../src/render/ford-light.test.ts#L62) for the geographic sun vector and add side-of-screen evidence separately. The existing sound smoke reads listener pose and levels, so it needs a directional stereo assertion in the flip ([region-sound.browser.spec.ts:70](../../tools/region-sound.browser.spec.ts#L70)). Audit fixed screen offsets in the picking, equipment, combat and movement captures even when their tests lack cardinal names.
- **Plan east/west fixtures to keep as controls.** The east tile streaming fixture ([region.browser.spec.ts:302](../../tools/region.browser.spec.ts#L302)), Studio's east tile and checksum selection ([world-studio.browser.spec.ts:75](../../tools/world-studio.browser.spec.ts#L75), [world-studio.browser.spec.ts:148](../../tools/world-studio.browser.spec.ts#L148)), and the fixtures in `horizon-fit.scenario.test.ts`, `region-pack-goals.test.ts`, `world-relief.test.ts`, `world-tiles.test.ts` and `world-tiles.scenario.test.ts` express locations or seams in plan metres. Simulation compass fixtures in `pack-aim.test.ts`, `resident-camp.scenario.test.ts`, and the world biome, dressing, determinism, tile-field and polyline suites likewise express geography. Keep those directional expectations and compare the same plan markers after the flip.
- **Pinned terrain bytes.** Keep the Studio fixed-tile and east/west seam pins ([world-tiles.scenario.test.ts:21](../../src/app/world-tiles.scenario.test.ts#L21)) and all generator pins in `biome-lantern.scenario.test.ts`, `biome-saltmeadow.scenario.test.ts`, `coarse-field.scenario.test.ts`, `determinism.scenario.test.ts`, `polylines.scenario.test.ts` and `tile-field.scenario.test.ts`. For example the full tile has height and ground checksums 1470585410 and 202872371 ([tile-field.scenario.test.ts:124](../../src/sim/world/tile-field.scenario.test.ts#L124)). Keep the start-area comparisons in `biome-thistlewake.scenario.test.ts`. Changes here would indicate sampling or generator drift. Rendered screenshot comparisons have a different contract and need new baselines where the picture changes.

## Baseline

The 2026-12-12 east-right decision starts from the right-handed field and mirrored Broad. Run `node tools/handedness-baseline.mjs` to print `CHECK` records and write the [baseline JSON](../../tools/reference/handedness-baseline.json). Use `--stdout` to measure a later slice without replacing the historical file. The [probe](../../tools/handedness-baseline.mjs), its [invariant measurements](../../tools/handedness-baseline-invariants.mjs) and the [regression test](../../tools/handedness-baseline.scenario.test.ts) are indexed here.

- **Field.** Vite SSR and Babylon NullEngine measure 1,000 × 800 CSS px on a flat 1.15 m datum at plan focus (512, 512). Free and overview use distances of 120 m and 400 m, each at four bearings and test pitches of 25° and 60°. The 100 m points include fixed plan east/north and bearing-relative ahead, behind, left and right in the intended east-right frame. Raw coordinates include offscreen points. The extra native 80° north overview puts focus at (500.00, 400.00), east at (300.67, 400.00) and north at (500.00, 211.87). The east-right target is x = 699.33 px for its east marker. The largest ray error across all points and cases is 0.0812 m.
- **Controls.** One 50 ms reduced-motion right-pan at north moves the free focus 3.15 m west and the overview focus 10.15 m west. The target reverses both. Turn-right and turn-left move yaw by +0.09 and -0.09 rad. At yaw 0°, +90°, -90° and 180°, the measured HUD angles are 0, -π/2, +π/2 and -π rad.
- **Broad and Studio.** At 32 m/px, the ford, Furrow Market and Lanternfell land at (659.8125, 367.8125), (468.3125, 303.6875) and (596.3125, 16). Their target x values are 340.1875, 531.6875 and 403.6875 px. A drag of (+10, -25) px changes the centre by (+320, -800) m, with a target of (-320, -800) m. Studio measures offsets of (+100, 0) px east and (0, -100) px north.
- **Sky and wind.** At 06:00, 12:00 and 18:00 the sky vectors and their projected x values are recorded for east/south/west sun views and opposing moon views. The fixed wind at π/6 and strength 0.6 moves a gust front along plan unit direction (0.866025, 0.5), or (7.794229, 4.5) m per game minute.
- **Terrain and saves.** The baseline reads the existing golden pins, including full-tile heights/ground 1470585410/202872371 and Studio heights/ground 3434414436/4163696787. The existing terrain suites compare generated bytes to these pins. The v10 file and a native v11 fixture run 1,200 field movement ticks (60 simulation seconds) on walkable flat plan ground at default pace, from stored positions with seed 1234. This isolates saved plan movement from scene placement. Both fixtures go through the save loader, writer and reload. The JSON includes initial and final poses and full SHA-256 digests of the replay traces, beginning `43fe1ce1dbea` for v10 and `1ceb401e8911` for v11.

The [scenario command](../../tools/handedness-baseline.scenario.test.ts) is `npm test -- tools/handedness-baseline.scenario.test.ts`. Use the historical `expectedToFlip` values to compare the live field, pan, Broad and sky measurements after their respective slices. Compare projections with the pixel tolerance in the sequence below.

## Proposed sequence

Time boxes are planning estimates, about 5 to 6 hours for the listed slices before any unexpected asset or GPU fixes. Time-box the first prototype and use its findings to decide whether to proceed. Keep the player-facing scene and Broad changes together through release.

| Order and time box | Change | Numeric verification |
| --- | --- | --- |
| 1. Baseline, 30 min | Record field, Broad and Studio coordinates, save replay, directional effects and capture manifest before the flip. | Record the probe table and a four-bearing, two-pitch baseline. Record fixed seeds, player and camera state, tile IDs, checksums and screen/plan tracing error. |
| 2. Projection and terrain, 45 min | Prototype LH in the region. Check front faces, horizon, stitched LOD, river and pools on GPU. | Reproduce east X 699.33 and north Y 211.87 within 0.1 px in the probe, round-trip below 0.10 m. Compare ray heights to terrain heights at interior, diagonal and seam samples. Compare shared edge coordinates and normals, terrain checksums, and non-background pixel coverage of known ground/water patches. If the scene-wide switch breaks asset contracts substantially, stop and compare with the explicit RH reflection. |
| 3. Actors, flora and picking, 45 min | Validate importer orientation and local attachments. Correct visual transforms where required. | Compare forward-vector dot products to known movement bearings, named hand and gear anchors, grounded foot heights, visible test patch coverage and projected marker-to-pick IDs. Compare instance IDs/counts and plan coordinates for the same seeded tile. |
| 4. Controls, compass and saves, 45 min | Fix the screen-relative basis and settle the orbit gesture. | At north, right pan increases plan X and rightward ground drag moves the sampled ground pixel right. After a controlled turn, verify heading sign, projected landmark motion, and compass angle. Repeat at east, south and west. Round-trip a current and older save with asymmetric positions, queued orders and a nonzero yaw. Compare normalized plan state before and after reload, and replay the same plan-space orders. |
| 5. Broad and Studio, 40 min | Remove Broad presentation mirroring and verify Studio parity. | On Broad, require market X greater than the ford's and Lanternfell Y smaller. Check map-pixel round trips, label/raster alignment with asymmetric fixtures, drag delta, zoom-anchor error, company arrow and cone edge signs at each cardinal. Check Studio tile IDs, parity of east/north signs and checksum values. |
| 6. Light and weather, 40 min | Validate shadows, sky azimuth, rain and wind against the new view. | Check 06:00, 12:00 and 18:00 sun vector signs and corresponding disc projections in views facing those bearings. Compare caster/receiver shadow displacement projected against the light vector. On a fixed wind and clock, measure projected grass, particle and rain displacement along the wind. Verify shared gust samples and behavioural bearings against the baseline. |
| 7. Audio, 35 min | Adapt source and listener poses together. | With the camera facing north and equal-distance east/west sources at the same elevation, measure integrated channel energy after equal impulses. Assert opposite stereo bias for the two sources, centred sound for a source ahead and comparable total energy at equal distance. Repeat after turning 180 degrees and exercise footsteps, river and combat source paths. |
| 8. Captures and handoff, 45 min | Update affected directional tests, capture scripts and visual references. | Wait for scene, terrain and tile readiness and the requested bearing or animation state. Compare logged plan coordinates, headings, screen ordering and seam metrics against the acceptance values. Check the capture manifest by name, theme and viewport. Use a reserved GPU for hardware captures. |

Recapture the M-2020 map camera before/after sequence and Broad renders for the representative seeds, including labelled roads, explored fog, company arrow and cone. Capture map/HUD at mobile and desktop sizes in light and dark. Recapture the four cardinal strategic and free field views, east tile approach and LOD boundary, arrival, region overview, flat and steep terrain, river crossing, lake and pools, canopy and picked flora. Recapture asymmetric equipment/hand poses, overlap/selection and order routes, dawn/noon/dusk and moon views, plus motion clips for wind and rain. Winding, texture handedness and model orientation can change beyond horizontal framing, so regenerate from the game build. Compare Studio World and standalone preview representatives as controls. Spatial audio needs measured stereo output alongside those visual references.

## Slice 2 result

The switch lives in [world-handedness.ts](../../src/render/world-handedness.ts): `worldHandedness()` is `mirrored` unless the page URL carries `?handedness=standard` (tests and captures only, never saved). In `standard` the region scene is left-handed (`scene.useRightHandedSystem` false) with the same plan-to-render mapping and the same eye and focus math. The ground meshes (terrain grid, stitched LOD fans, horizon, blood decals) draw their faces with the counter-clockwise side orientation through `faceGround`; positions, indices and normals are unchanged. The water, river, ground detail and sky meshes already draw both sides. With the clockwise orientation the ground vanished (83 % of the lower half differed from the mirrored render, the sky showing through), so the opposite value is the right one.

Measured with `npm run handedness:standard` (Babylon NullEngine, every line a `CHECK`):

| Probe | Mirrored | Standard | Wanted |
| --- | ---: | ---: | --- |
| 100 m east, screen x | 300.67 | 699.33 | doc table, within 0.1 px |
| 100 m north, screen y | 211.87 | 211.87 | doc table, within 0.1 px |
| Ray round trip, focus, east, north | 0.0012, 0.0097, 0.0088 m | 0.0012, 0.0097, 0.0088 m | under 0.10 m |
| Ray height on a ground tile: interior, diagonal, seam | 29.3893, 28.6540, 22.6562 m | 29.3893, 28.6540, 22.6562 m | equal to the height field |

Measured with `npm run handedness:ground` on the graphics card (`ANGLE (Microsoft Corporation, D3D12 (NVIDIA RTX A2000 12GB), OpenGL ES 3.1)`, 1280 x 720, world seed 11, game paused at 10:00 on day 1). Each view is rendered in both handednesses; the standard render is compared with the mirrored one reflected left to right, over the lower half of the frame:

| View | Ground coverage, mirrored reflected | Ground coverage, standard | Gap | Pixels differing by more than 40/255 |
| --- | ---: | ---: | ---: | ---: |
| Arrival, facing north | 92.84 % | 92.86 % | 0.02 points | 24.67 % |
| River ford from above | 92.96 % | 92.97 % | 0.01 points | 22.89 % |
| Seam of two tiles | 92.95 % | 92.84 % | 0.11 points | 73.90 % |
| Horizon, facing east | 92.97 % | 92.98 % | 0.01 points | 11.29 % |

The ground coverage (pixels that read green or yellow rather than sky) matches within 0.11 points, against a limit of 2. That proves the ground is drawn in full, with no culled hole. It does not prove the shading matches, and the last column shows it does not.

Default mode against the base commit b3a1a05 (same card, same views, pixel by pixel, game paused): 4.99 % of the arrival pixels and 4.58 % of the seam pixels differ by more than 8/255 (4.07 % and 3.88 % by more than 40/255, mean channel difference 3.88 and 3.63). The same code rendered twice differs by 10.53 % and 4.60 % (mean 6.45 and 3.86): the particles, clouds and animated figures set that noise floor, so the default render shows no change beyond it. The two noise renders come from different commits of the branch, but the mirrored path is the same code in both.

Read on the captures (eyeballed, not measured): the standard ground is complete in all four views, with the same heights and the same patches. The detail relief of the ground (the normal-mapped meadow texture, repeating every 3.5 m) is clearly more contrasted than in the mirrored render, most of all in the seam view, where light and dark blotches about 100 px wide replace the soft mirrored look. The mirrored seam view also shows a faint vertical line along the tile edge that the standard view does not. Whether the mirrored or the standard relief is the faithful one is not decided here.

Still wrong or unchecked in `standard` (for slices 3 to 8):
- The terrain normal-map contrast above, to be settled in the ground slice before the default flips.
- Figures, flora, hand-held items, the compass, camera pan and turn keys and mouse drags, Broad, light and shadows, sky discs, wind and rain, spatial sound and saves were not touched: they may look or behave mirrored.
- Water, river and pool surfaces draw both sides, so culling is not at stake, but their normals were not compared.

## Slice 3 result (ground relief, first part)

What was measured on the NVIDIA card (renderer `ANGLE (Microsoft Corporation, D3D12 (NVIDIA RTX A2000 12GB), OpenGL ES 3.1)`, paused game, seed 11, lower half of the frame, share of pixels differing by more than 40/255 from the mirrored render reflected, `npm run handedness:ground` with `KH_MODES` and `KH_VIEWS`):

| Variant of the standard render | arrival | ford-overview | seam |
| --- | --- | --- | --- |
| Slice 2 ground, nothing changed | 23.5 % | 21.8 % | 74.7 % |
| Ground normal map switched off (`groundDebug=nobump`) | 10.2 % | 9.9 % | 10.0 % |
| Normal-map frame negated in x and y (kept) | 23.4 % | | 44.1 % |
| Ground shadows switched off (`groundDebug=noshadow`) | 23.6 % | | 44.9 % |

- Two renders of the same code differ by 0.3 % (arrival) and 0.07 % (seam) when the game is paused, so the numbers above are not noise. Slice 2's 4 to 10 percent run-to-run figure came from an unpaused game.
- The ground normal map is the main cause of the extra contrast (luminance contrast 46 against 40 on arrival, 61 against 40 on the seam). TerrainMaterial builds its tangent frame from screen derivatives, which comes out negated in a left-handed scene; `fixGroundBump` negates the sampled normal's x and y in the shader source before the first ground material compiles, in `standard` only. It lowers the seam from 74.7 to 44.1 percent and leaves the arrival view where it was.
- The ground shadows are not the cause: with them off the numbers do not move.
- All eight sign combinations of the sampled normal give 23.4 to 23.6 percent on arrival, so the sign is not what is left; the remaining difference is in the strength of the relief, not its direction. Not yet found; the next slice sweeps the bump level, the tangent scale and the texture sampling in one GPU run per view.
- Even with the normal map off, 10 percent of the lower half differs: a second cause, not yet isolated (candidates: the grass and ground-cover shading, the ground colour mixing, the sky light).

Not done in this slice and moved on: figures, flora, hand-held items and picking (the figure bones all read as one point at rest, so the anchor check built for it was removed; the next slice measures on the posed figure in the running game, through the screen positions of the hands), then the remaining slices 4 to 8 above. The default is unchanged: `mirrored` draws exactly as before.

## East on the right (M-2231)

The operator asked for the Broad map east-right. The field and the Broad flip together, so the standard handedness is now the default; `?handedness=mirrored` brings back the old view for comparisons only.

- Field camera ([ford-camera.ts](../../src/render/ford-camera.ts)): screen right is `(cos(yaw), -sin(yaw))` in the standard world, so a right pan facing north goes east, and `direction` uses the same basis. The orbit drag is grab-to-orbit: a rightward drag turns the camera left, so the ground follows the pointer. The turn keys keep their plan bearings: turning right from north faces east.
- Broad ([world-map-view.ts](../../src/app/world-map-view.ts), [world-map-session.ts](../../src/app/world-map-session.ts), [world-map-image.ts](../../src/app/world-map-image.ts), [world-map-image-labels.ts](../../src/app/world-map-image-labels.ts), [world-map-camera.ts](../../src/app/world-map-camera.ts)): the picture is drawn as laid out (no reflection), from its north-west corner; plan-to-pixel, its inverse and the drag use east-right; the company arrow points east-right; the cone lists its left edge first as seen in the game.
- Sound: the audio engine already negated z for a left-handed world, so the field's sound was mirrored against the screen until now and matches it after the flip; nothing changed there.
- Tests and browser checks that pinned east-left now pin east-right; the strategic and free cardinal sweeps expect the grab-to-orbit yaw.

Captures with `tools/capture.sh <branch> handedness` (seed 11 start, camera 60 m out at 35 degrees, then the Broad map): [map before](world-map/handedness-map-before.png), [map after](world-map/handedness-map-after.png), [north before](world-map/handedness-north-before.png), [north after](world-map/handedness-north-after.png), [west before](world-map/handedness-west-before.png), [west after](world-map/handedness-west-after.png). On the map, Furrow Market (east of the start) is now right of the company. In the field the trees, their shadows and the route dots fall where the mirror image of the old view puts them.

Checked afterwards on a close view of the company facing east (`handedness-company`): the after view is the mirror image of the before one, with the river and hills to the north now on the left. The shadows at 10:00 now fall back and to the left, towards the west-north-west, as the morning sun in the east-south-east puts them; before the flip they fell to the right, mirrored. The figures and the small plants around them are all drawn, and nothing reads reflected on the figures at that distance. The compass needle's CSS transform was not readable from the capture, as the rotation sits on another element.

Not checked, or seen but not settled:
- Models loaded through glTF into the left-handed scene get Babylon's handedness root, which converts them so they look as authored; flora bakes that root into its vertices, which should keep the same look. Still to check on an asymmetric object and on held items close up. M-2250 tried: the `melee` capture frames the ground once the company is down, with no figure in view, before and after the flip; the `body` capture stops on both branches because no loot comes into view, so it is not the flip. No existing scenario shows a held item close up; checking it needs a studio view of a figure holding a weapon.
- In one run the farthest trees and some small dark plants were missing from the first and third bearings; a second run showed the north trees. It reads as streaming that had not finished, not proven.
- Sun and sky discs, wind on grass and rain, and the compass needle sign were not measured.
- The `mirrored` switch is kept for comparisons; removing it is the last step once the points above are settled.
