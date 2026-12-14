# Making credible equipment for Kinhold

How to model, fit and check the equipment of the figures. One sheet per object type; this first slice covers helmets.
Every size is a real size in centimetres with its source, then the game size in "brim units" (the figure helmet's brim
width, 0.343 m for the man and 0.339 m for the woman, so 1 cm is about 0.029 unit). The figures stand in the helmet
frame of `src/render/figure-helmets.ts`: brim plane at height 0, front toward -Y.

Sizes marked "replica" come from the listings of makers of reproductions, not from museum catalogues: they disagree by a
few centimetres between makers and are used as a range. Nothing here is an invented number; when no source was found it
says so.

## The method

1. **Read the sheet** of the object: real size, the traits that make it recognisable, its side silhouette.
2. **Measure the body standing.** `tools/body-reference.sh` reads the figures in their idle stance, the same stance
   `tools/animation/render_worn_views.py` renders them in, never in the leaning "sneak" pose the glTF import leaves them in.
   The reference was read in that sneak pose until 2026-12-13: the skin of the head ended at 0.61 brim unit where the standing
   head ends at 0.30, so every shell stood about 11 cm too high. `tools/body-reference.test.ts` fails when the script stops
   setting the idle action or when a reference file is not marked `"pose": "idle"`. Re-measure the head on a bare-head render
   (a piece with no geometry) before trusting any number: the skin top, the brow and the chin must match the picture.
3. **One reference head** for both bodies: the union of the man's and the woman's head boxes (`load_envelope` in
   `tools/animation/build_helmet_variants.py`, top at `HEAD_TOP`), with one fixed clearance of 4 mm of the figure. Every shell
   is a loft through that head at each height plus its gap, so it hugs the skull; a dome taken from the widest box floats
   around the head and is the wrong method.
4. **Build the silhouette before any detail:** a dome, a cone or a cylinder sized from the sheet's ratio (height over width).
   Add the plates as ribs that follow the shell (`strap`), the bands, the rolled edges. Bevel the hard edges a hair (0.5 cm,
   one segment, angle limited at 35 degrees).
5. **Measure, do not tune by eye.** One Blender launch builds every piece: `KH_CHECKS_ONLY=1 tools/build-helmets.sh <all the
   pieces>` prints `CHECK` lines only: the size and the ratio against the sheet, the penetration, and for every inner vertex
   the distance to the reference head by BVH (`mathutils.bvhtree`): minimum, 5th percentile and the number under the clearance
   per zone, plus the head vertices with no shell in front of them (the head through a lid). Correct from those lines, never
   one value per launch. Never run two builds in the same output folder: the build wipes it.
6. **One final render.** `tools/worn-views.sh <all the pieces>` on the build host (about 25 s for ten sheets, 0.3 s a view).
   Read every sheet, man and woman, then show them in one message with the full upload paths, a line per piece on what
   matches the sheet and what is left.
7. **Ship by supervised mission.** All work goes through a supervised mission to oneself (queue, claim, push the branch,
   done); nothing stays in a local commit.

Tools for the 3D work live in `~/.local/share/claude-skills/<skill>/` on the operator's workstation and on the two build
workers. The ones that pay off here: `blender-clothing` (fit and clipping of a garment on the body), `blender-asset-qa`
(`qa_check`, `review_shots` on a saved asset), `blender-hardsurface-modeling` (bevel, boolean and weighted-normal stacks for the
metal parts) and `blender-modeler` (the spec, blockout, measured check and multi-view critique loop).

## Check list used on every six-angle sheet

- The silhouette in profile reads as the object with the picture filled black (the test that matters most: shape accounts
  for most of how an object is recognised, see the shape-language article below).
- The shell sits on the skull: no skin through the shell (forehead, ear), no floating part, back round, not a hump.
  Compare with the bare-head render: the shell's top is where the sheet says, not above the skull by the height of a hand.
- Every trait of the sheet is on the picture, and none is a flat box stuck on the surface.
- Openings are cut through the shell and read as dark slots; a hole cut face by face needs a rolled edge over it.
- Plates and ribs touch the shell; bands have a believable thickness; horns and crests grow out of the surface.
- The `CHECK size` ratio is inside the sheet's range and the `CHECK bvh` lines show a minimum at or above the 4 mm clearance
  in every zone (a leather flap or a mantle may sit lower than the head's own rows).
- The CHECK lines are in the build output before any render; the sheets are read before they are shown.

## Head sizes (all helmets)

| Size | Value | Source |
| --- | --- | --- |
| Head breadth, adult men | 15 cm (5th percentile), 16 cm (median), 17 cm (95th percentile) | City University of Hong Kong anthropometry tables, https://personal.cityu.edu.hk/meachan/Online%20Anthropometry/Chapter2/Ch2-27.htm |
| Clearance for protective helmets | 3.5 cm over the ears, up to 9 cm in total on the breadth | same tables |
| Head depth with hair | about 22 cm (0.64 unit), measured against the figures | Kinhold, `body-*.json` after the cap |
| Why circumference is the sizing key | helmets are sized by head circumference with length and breadth as secondary values | RAF aircrew anthropometric survey, Cranfield ARC R&M 3773, https://reports.aerade.cranfield.ac.uk/bitstream/1826.2/3052/1/arc-rm-3773.pdf |

## Nasal helm (item `nasal-helm`, mesh `helmet-crest`)

Real sizes
- Gjermundbu type (the only complete helmet of the Viking Age): shell 23 to 24 cm high, 19 to 20 cm from ear to ear, 22 to
  23 cm from front to back, 61 cm of circumference, nasal bar about 7 cm. Replicas: https://www.historicalreproductions.com/the-gjermundbu-helmet.html,
  https://indianmedievalarmour.com/product/gjermundbu-helmet/, https://www.medieval-fightclub.com.au/gjermundbu-helm-battle-ready-scandinavian-helmet/.
  The original has no published measurements in the sources found; its history is at https://en.wikipedia.org/wiki/Gjermundbu_helmet.
- Norman nasal helm: conical crown, a single strip of metal for the nose, often built like a spangenhelm (a frame with
  plates), used until the second half of the 13th century. https://en.wikipedia.org/wiki/Nasal_helmet,
  https://www.historyhit.com/medieval-helmets-of-the-11-12-centuries/. A replica listing gives 7 in (18 cm) over all and
  a 3.5 in (9 cm) nasal bar.

Game size: shell 0.70 unit high (24 cm), 0.58 wide, 0.64 deep, nasal bar 0.20 long.

Traits that make it recognisable
- A cone rising to a point (not a dome); the 12th century round-topped nasal helms came later.
- A brow band round the base, ribs from the band to the tip.
- A nasal bar from the brow down the nose.
- A neck guard: the back of the shell drops lower than the front.
- Optional horsehair crest along the ridge.

Side silhouette: an arch with its tip above the middle of the head, the front edge dropping straight to the brow, the back
edge sloping lower than the front.

Mistakes to avoid
- A round dome (it reads as a cap): this was the second version, rejected.
- A neck guard made of a plank standing behind the shell: it floats; make it the shell's own lower back edge.
- A nasal bar that follows the head box: the nose is not in the box, push the bar 0.11 unit in front of the forehead.

## Great helm (item `great-helm`, mesh `helmet-great`)

Real sizes
- 13th century great helm replicas: 33 to 34 cm high, base about 27 by 21 cm, eye slit 10 to 15 cm long and 1 to 1.6 cm
  wide, 2.3 to 4 kg, plates of 1.6 mm riveted together; a museum comparison (Bolzano type) gives 29 cm at the front and
  21.5 cm at the back. Sources: https://www.castlesarmour.ru/en/blog/Topfhelm and replica listings (Red Knight,
  Outfit4Events, Medieworld). The figures vary by a centimetre or two between makers.

Game size: 1.0 unit high (34 cm), 0.80 by 0.62 at the base, slit 0.04 high.

Traits that make it recognisable
- A cylindrical crown with a flat or slightly rounded top (conical "sugarloaf" tops came in the middle of the century).
- A narrow horizontal eye slit, a vertical bar in the middle of the face, breath holes below the slit or on one side.
- Reinforcing bands (brow, crown, neck rim) and rivets along the seams.
- It covers the whole head down to the neck.

Side silhouette: a tall upright cylinder, slightly narrower at the neck, the face flat or slightly pointed, not barrel-shaped.

Mistakes to avoid
- A barrel with a belly at the forehead (the 2026-12-13 version): keep the sides almost vertical.
- A slit made of a flat dark box stuck on the shell: cut the faces and put a dark backing behind, as `great()` does.
- A slit as wide as the face and as tall as a hand: 10 to 15 cm long, 1 to 1.6 cm high.

## Leather arming cap (item `leather-cap`, mesh `helmet-leather`)

Real sizes: no historical measurements found. Reproductions are quilted caps of cotton or linen, filled, lined, closing with
ties under the chin and covering the top and back of the head (https://www.medievalcollectibles.com/product/medieval-arming-cap/).
Ear flaps and a rolled brim are style choices, not documented facts.

Game size: dome as high as the head plus 1.5 cm, rolled brim 1.5 cm thick.

Traits: a round padded dome, quilting seams from the crown down, a thick rolled brim, ear flaps hanging past the ears, a
cord to tie under the chin.

Mistakes to avoid: stepped slabs for the flaps (taper the plates and add the cord); a dome higher than the head (a mitre).

## Mail coif (item `mail-coif`, mesh `helmet-coif`)

Real sizes: no measurements found in this pass. Use the head sizes above plus 2 cm of ease, the face opening an oval from
the brow to the chin, the drape to the shoulders.
Traits: a hood of rings with an oval face opening, falling over the shoulders. Mistakes: a smooth sleeve (the pattern of
rings must show in the texture), an opening that cuts the brow.

## Iron skullcap (item `iron-cap`, mesh `helmet-skullcap`)

Real sizes: no measurements found in this pass; treat it as the nasal helm without the cone and the nasal bar.
Traits: a low pointed dome of iron, a riveted brow band, ribs meeting at a knob. Mistakes: a thick bright rim that reads as a
ring stuck on the shell.

## Beast skull crown (item `skull-crown`, mesh `helmet-skull`)

Real sizes: no bovine skull proportions found; a printed bull skull mask has horns of about 16 cm. This is a fantasy piece:
note that horned helmets are not documented for the Viking Age (https://www.history.com/news/did-vikings-really-wear-horned-helmets;
the Vendel helmets carry boar and bird crests, https://historiska.se/en/explore-history/history-hub/3d-vendel-helmets/), so the horns
are a design choice for the beast, not a historical claim.
Traits: a long snout, sunken sockets under a heavy brow, a row of teeth, thick curved horns.
Mistakes: a plain white dome with two black dots (the first version); a snout that opens the shell and shows the head.

## Round shield (item `roundShield`, mesh `item-round-shield`)

Real sizes
- Viking Age shields: 80 to 90 cm across; the Gokstad shields 90 to 94 cm, 7 to 9 mm thick near the centre, thinner at the
  rim, planks of fir or similar; 6 to 12 mm in general; a boss about 15 cm across, 3 to 5 mm of iron, over a hole of about
  10 cm for the hand; 2.5 to 5.5 kg, about 4.9 kg for an average one (84 cm, 9 mm, boss, leather cover). Sources:
  https://www.hurstwic.org/history/articles/manufacturing/text/viking_shields.htm,
  https://www.tandfonline.com/doi/full/10.1080/17416124.2023.2187199, https://www.science-and-fiction.org/swordfighting/viking_shield.html.

Game size: 0.9 m across (2.6 brim units), 0.8 cm thick, boss 15 cm.

Traits: a flat disc of planks, a central boss, a rim band (leather or iron), a painted or plain face, an arm strap and a
handle on the back (visible when carried on the arm), a cord for the back.

Silhouette: a disc seen from the front, a thin line with the boss as a dome from the side.

Mistakes to avoid: a thick saucer (shields are thin), a boss as wide as a third of the shield, no handle on the back.

Built (2026-12-14), as a game item only: `roundShield` (3 by 3 cells, 4.9 kg) lies on the ground and rides in the backpack,
modelled from the primitives of `item_specs.json`: a leather-bound disc 90 cm across, a plank face 87 cm across and 9 mm thick
with two plank joints, an iron boss 15 cm across. The icon is rendered from `game-items.glb`. The white square on top of the
boss in the icon is the metal catching the light on its pole facet, not a hole. Not done: the arm strap and the handle on the
back (the shield is not carried on the arm, so nothing shows them), a rim of leather or iron seen from the side, any worn
model or equipment slot for a shield.

## Arming sword (items `short-sword`, `knife` are the smaller game pieces)

Real sizes
- Arming sword (Oakeshott types XI to XIII): about 91 cm long and 1.1 kg in general; type XII about 97 cm over all with an
  84 cm blade and a 11 cm grip, 1.2 kg; type XI blade about 94 cm (37 in), grip 9 to 10 cm; a maker's arming sword 99 cm
  over all, 81 cm blade, 18 cm handle, 0.9 to 1.4 kg. Sources: https://albion-swords.com/articles/oakeshott-typology.htm,
  https://en.wikipedia.org/wiki/Oakeshott_typology, https://myarmoury.com/feature_spotxii.html. The typology is modern and the
  retailer figures are approximate.

Game size: the figure's short sword is shorter than an arming sword (the hip carry limits the length); the blade/grip ratio
stays about 8 to 1.

Traits: a lenticular blade with a fuller, a straight crossguard, a grip for one hand, a round or wheel pommel, a scabbard
with a chape; the balance point near the guard.

Mistakes to avoid: a blade as wide as a hand, a guard longer than the width of the hand, a pommel as big as a fist, a flat
slab with no fuller.

Built (2026-12-14): `blade_mesh` in `tools/animation/figure_item_models.py` now draws a leaf blade (it narrows gently, then
quickly to the point, and thins toward it) with a fuller as a dark band down both faces, a straight guard of 11 cm (a hand is
about 10), a 9 cm grip and a wheel pommel (a disc whose faces look along the blade's thickness). Sizes in `item_specs.json`:
blade 62 cm, guard 11, grip 9, sheath 66 (it was 52, 15, 10, 55). The game keeps a blade to grip ratio of about 7 to 1, not the
8 to 1 of the sheet: 8 to 1 with a 9 cm grip is a 72 cm blade, which the hip carry cannot take. The fuller is painted, not cut:
it is a thin dark box a little proud of the steel. The sheath keeps its iron throat and chape. Measured with
`tools/check-items.sh --report`: before the change the sword at the left hip sank 113 mm into the man and the one at the right
hip 114 mm; now the left one is clear (1.7 mm) and the right one sinks 73 mm (woman 115 mm); the right hilt floats 69 mm
(man). Those hip anomalies were there before (the right hip is the one the armour layers cover) and are not fixed here.

## Leather belt (items `leatherBelt`, `pouchBelt`; mesh `garment-belt-leather`, `garment-belt-pouch`)

Real sizes (the evidence is thin: most numbers come from reproduction makers, not excavation reports)
- Width: Viking Age belts 12 to 40 mm by one maker's claim (no site named); the Frøyland fragment (Norway) is 21 mm wide,
  folded; Birka replicas 20 mm; a Hedeby replica 30 mm; medieval reproductions 15 to 20 mm. Thickness of the leather: 2.5 to
  3.2 mm in the replicas; the Frøyland author guesses 1 mm or less for the original, an estimate. Sources:
  https://sagy.vikingove.cz/en/the-belt-from-froyland-norway/, https://grimfrost.com/products/viking-belt-birka-bj-949-chestnut,
  https://www.peraperis.com/en/belts/Medieval-belt-15b.html, https://wiki.vikingsonline.org.uk/Mens_belts.
- Buckle: a medieval riveted buckle of the Fitzwilliam Museum is 17 mm wide, 40 mm high and 4 mm deep; a plate from Hen Domen
  46.7 by 23.9 mm and 7.2 mm thick. Frames are D-shaped, oval or rectangular (a Leeds thesis on late medieval belt fittings
  classifies them). Sources: https://data.fitzmuseum.cam.ac.uk/id/object/162552?format=txt,
  https://etheses.whiterose.ac.uk/6390/1/CasselsAK%20volume%201.pdf.

Game size: 30 mm wide (the upper middle of the range, readable from the camera), 3 mm thick; a frame buckle 34 mm across; a
10 cm tail ending in a 12 mm metal tip; a keeper 12 mm wide.

Traits: a plain strap, a frame buckle with a tongue, a tail that lies along the belt, a keeper (loop) that holds the tail, a
metal tip on the tail; a pouch hangs by two loops from the belt on the right.

Silhouette: a flat band at the waist line, the buckle a small bright rectangle at the front.

Mistakes to avoid: a belt as wide as a hand, a buckle as one solid block, a tail that sticks out, a thick tube instead of a strap.

Built (2026-12-14): `belt` in `tools/animation/figure_item_models.py` now makes the band 30 mm wide and 3 mm thick (it was 40
and 4), a frame buckle of four bars with a tongue, a 10 cm tail in three short pieces that each lie on the waist's curve (one
straight box stood off the ring and showed as steps at the hips), a metal tip and a keeper. The rope belt and the pouch are
unchanged. Seen on the six-angle sheets (read by eye, no measure): a strap with the buckle at the front. The ring is still a
24-sided polygon, so the band is faceted in close views.

## Leather gloves (item `gloves`; mesh `garment-gloves`)

Real sizes
- Adult male hand: about 19 to 20 cm from the wrist crease to the tip of the middle finger, about 85 to 95 mm across the knuckles; the wrist circumference and breadth tables are in the Army anthropometric report (Greiner 1992), which this pass did not
  open: https://apps.dtic.mil/sti/tr/pdf/ADA244533.pdf. The small table that was read (five men) gives hand length 188 to 199 mm,
  breadth 84 to 93 mm, circumference 205 to 215 mm: illustrative only.
- Medieval gloves rarely survive; a 15th century workman's mitten (Museum of London) shows stitching on the thumb and repairs on
  the palm. Steel gauntlets of the period were worn over a leather glove sewn to their lining. Sources:
  https://medievallondon.ace.fordham.edu/collections/show/156, https://www.metmuseum.org/art/collection/search/23263.

Game size (to build): leather 1.5 to 2 mm thick, a cuff 6 to 8 cm long that flares a little over the wrist, the fingers and the
thumb as separate tubes, a seam along the back of the hand.

Traits: a close fit on the fingers, a looser cuff, a visible seam on the thumb and the back, no shine.

Mistakes to avoid: a glove that is a painted hand (no thickness, no cuff), a cuff as wide as the forearm, fingers fused together.

Built (2026-12-14), partly: in `tools/animation/build_quaternius.py` the glove shell now stands 1.8 mm off the skin (it was 1 mm)
and carries a cuff: the forearm faces within 7 cm of the hand (`GLOVE_CUFF`), flaring by up to 4 mm toward their edge
(`GLOVE_FLARE`), measured from the hand faces with a KD tree. The old gloves ended at the wrist in a torn edge; the icon
rendered from the rebuilt figure shows a clean cuff. Not done: the seam along the back of the hand and the thumb, and the
fingers as separate tubes (they are still the body's own fingers); the flare is discreet. There is no six-angle sheet for the
gloves (`--preview` only handles `garment-<kind>-<variant>` pieces): judged on the icon, by eye. The woman's sleeves end in
fingerless gloves that the game hides under worn gloves (`garment-tunic@gloves`); her bracers were not checked against the cuff.

## Body armour: gambeson and mail (items `tunic`, `shirt` are the cloth under it)

Real sizes
- Gambeson (aketon): padded cloth in many layers (4 to 35 depending on the source, up to 30 of cotton, linen or wool),
  quilted in vertical channels about 2.5 cm (1 in) apart, mid thigh to knee long following the hauberk it sits under (to
  the knee in the 12th and 13th centuries, shorter in the 14th). Sources: https://www.armourarchive.org/essays/simple_gambeson/,
  http://myarmoury.com/feature_spot_quilted.php, https://en.wikipedia.org/wiki/Gambeson.
- Mail hauberk: knee length (about 106 cm for a long shirt, 90 cm to the upper thigh), sleeves 45 to 60 cm from the shoulder
  or 48 cm of arm, rings of 6 to 9 mm of inner diameter in wire of about 1.5 to 1.6 mm, 9 to 18 kg, cut 10 cm wider than the
  chest because mail does not stretch. Sources: https://www.historicalreproductions.com/hauberk-full-sleeves-chainmail-shirt-941.html,
  https://wojmir.pl/en/produkt/hauberk-shirt-of-mail/, https://www.darkknightarmoury.com/product/riveted-long-sleeved-chainmail-hauberk/
  (maker listings, they differ).

Traits: gambeson: vertical quilting lines, a high stiff collar, laced or buttoned front, a wide hem; mail: a fine ring
pattern that shows in the texture, short sleeves or long, slits at the hem for walking, drape over the shoulders.

Silhouette: gambeson is boxy and thick at the shoulder and arm; mail hangs and bunches at the waist under a belt.

Mistakes to avoid: a smooth grey tube for mail (the ring pattern is the whole recognition), quilting lines that run
sideways, a hauberk that stops at the hip and reads as a vest.

## Body armour as clothing: layers and attachment points (2026-12-14)

Body armour is clothing, not a helmet: it is built on the tunic, follows the skeleton, and is checked in the game's poses. The
layers, from the skin out: tunic (the figure's own `garment-tunic`), gambeson (the tunic pushed out about 1.5 cm and
thickened, quilted), mail hauberk (over the gambeson, a further 1 cm out, longer, with the ring texture). Each layer is
built from the one under it, never from a box, and takes its skin weights from the body (nearest body vertices, as
`tools/animation/figure_pieces.py` already does for generated tunics: `place`, `fit_rings`, `skin`, `attach`).

Attachment points, measured on the standing reference (`tools/animation/references/body-{man,woman}.json`, metres in the
figure's frame, z up from the sole). Each one gets a `CHECK` line in the torso build (value on the built piece, the value
below, and the difference in mm); a point that is off by more than 1 cm is a defect.

| Point | Man | Woman | What hangs there |
|---|---|---|---|
| Neck base (collar edge) | z 1.51, width 0.39 | z 1.46, width 0.31 | the collar of the gambeson; the coif ends just above (see the coif section) |
| Shoulder line (clavicle heads) | z 1.495, x +-0.031 | z 1.43, x +-0.029 | the seam of the shoulder; the sleeve starts at the upper arm bone and follows it |
| Chest, widest | z 1.16 to 1.41, 0.48 m wide, 0.37 m deep | z 1.16 to 1.21, 0.48 m wide, 0.33 m deep | the garment's widest ring; nothing narrower than this plus 1 cm of clearance |
| Waist, narrowest | z 0.86, 0.35 m wide | z 0.86, 0.38 m wide | the belt line; the hauberk bunches over it |
| Hip bone (hips) | z 0.95 | z 0.93 | the baldric ends here on the sword side; the scabbard hangs from the belt on this side |
| Hem | gambeson mid thigh (z about 0.75), mail upper thigh to knee (0.65 to 0.5) | 0.05 m lower on the woman | free edge, slits at the sides for walking |

Not yet measured (to add to the reference, then to this table, before the pieces use them): the baldric line (shoulder to
opposite hip over the chest), the shield strap (shoulder and forearm), the sleeve ends at the wrist. Until each has a measured
value and a `CHECK` line, the item that uses it is not described as attached.

Checks on the built layers, in the same single launch as the others: skin through the garment (penetration by zone, in mm),
gap to the layer under it (a constant 1.5 cm for the gambeson, 1 cm for the mail, min and max), nothing floating, in four
game poses (rest, walk, strike, arms up) with the figure's own animation clips. Method: skills `blender-clothing` and
`blender-asset-qa`.

## Legs and boots as clothing: layers and attachment points (2026-12-14)

Same method as the torso: each layer is built from the one under it (the figure's own `garment-trousers` for the padded
trousers, the padded trousers for the mail chausses, the figure's `garment-boots` for the heavy boots), pushed out along
the outward normals (oriented from the leg bone axes, displacement smoothed) and bound with the same skin weights
(`tools/animation/figure_legs.py`, which reuses the helpers of `figure_layers.py`).

Attachment points, measured on the standing reference (`tools/animation/references/body-{man,woman}.json`, metres, z up
from the ground plane). Each one gets a `CHECK` line in the legs build; more than 1 cm off is a defect.

| Point | Man | Woman | What hangs there |
|---|---|---|---|
| Waist (hips bone head) | z 0.949 | z 0.932 | top edge of the trousers, the belt line |
| Hip joint (thigh bone head) | z 0.971, x +-0.091 | z 0.944, x +-0.111 | where the leg skinning starts; the crotch seam is under it |
| Knee (shin bone head) | z 0.542 | z 0.535 | the knee bends here: rings and quilting must not pinch, no gap in a crouch |
| Ankle (foot bone head) | z 0.086, y +0.088 | z 0.071, y +0.077 | hem of the trousers; top of a low boot |
| Ball of the foot | z 0.015, y -0.055 | z 0.015, y -0.062 | the sole bends here when walking |
| Sole | z -0.012 | z -0.015 | on the ground at rest: 1.2 and 1.5 cm below the ground plane in the figure's frame, so the check measures the lowest boot vertex against these values, not against zero |
| Top of the boot | measured on the built boot | same | a riding boot ends below the knee; the gap to the leg under it is the clearance |

Layers: padded trousers 12 mm over the trousers (quilted, vertical channels), mail chausses 8 mm over them (rings), heavy
boots 6 mm over the boots (leather). Checks in four game poses (rest, walk, crouch, punch): gap between a layer and the
one under it (min and max, vertices outside 70 to 130 percent of the thickness), vertices behind the surface, lowest boot
vertex against the sole value, nothing floating (gap max). The cloak and sheaths are placed over the bare trousers: the
layers stay out of their calculation, the same open point as the torso.

## References for the method

- Shape language and silhouette: https://rocketbrush.com/blog/shape-language-in-game-character-design-how-to-make-characters-readable-and-consistent
- Hard-surface bevels and weighted normals (a bevel plus a Weighted Normal modifier cleans the shading of the edges):
  https://80.lv/articles/hard-surface-modeling-tips-tricks-for-creating-a-vintage-quirky-looking-gun. Not applied yet.
- Boolean difference for cut-outs, applied without a context override in background scripts (a known error with an override):
  https://docs.blender.org/api/4.2/bpy.types.BooleanModifier.html. The slits are cut by deleting faces for now.
- Shrinkwrap with an offset to follow a head, with a vertex group to keep the shape of the top. Not applied yet: the shells
  follow the measured head boxes.

## Open points after the first helmet pass

- Great helm: barrel-shaped sides.
- Nasal helm: the nasal bar leaves the nose at an angle.
- Skull crown: plain white, heavy horns.
- Penetration above 10 mm for the skullcap and the nasal helm (a front box wider than the skin).
- Weighted normals and the shrinkwrap fit are not used yet.
- Sheets for armour, the sword and the shield are written; helmets are the only objects rebuilt on their sheet so far. Next: rebuild the other objects against their sheets.

## Research pass 2 (2026-12-13): proportions of the real objects

Ratios are what a helmet model must match; the game head is taller than a real one (22 cm from brow to crown against about
12 cm), so a shell that hugs it reads too tall. Height over width is the number to hold.

| Object | Height | Width | Depth | Height / width | Source |
| --- | --- | --- | --- | --- | --- |
| Nasal helm, late 12th century | 21 cm | 20.3 cm | 23.2 cm | 1.03 | https://www.metmuseum.org/art/collection/search/810947 |
| Nasal helm, Central Europe | 26.2 cm | 19 cm | 22.3 cm | 1.38 | Kunsthistorisches Museum, https://www.khm.at/en/artworks/nasalhelm-372805 |
| Gjermundbu replicas, bowl | 15.5 to 17 cm | 20 to 22 cm | 22 to 24 cm | 0.8 | https://myarmoury.com/review_mr_vhelm.php (replica listings, not the original) |
| Iron skullcap (cervelliere), c. 1320 to 1340 | 20.5 cm | 20 cm | n/a | 1.0 | https://vive.cultura.gov.it/en/catalog/barbute-skullcap |
| Iron skullcap, c. 1250 to 1300 (unverified blog figures) | 15.5 cm | 21 cm | 23 cm | 0.74 | https://www.tumblr.com/armthearmour/tagged/cervelliere |

- Nasal helm construction: a brow band round the base, three to six plates riveted to four bands rising to the apex, a conical
  silhouette; later 12th century examples lean the tip forward. https://en.wikipedia.org/wiki/Spangenhelm,
  https://larpshopkeeper.com/blogs/articles/nasal-helmet-norman-viking-larp. No apex angle was published in the sources found.
- Mail coif: butted or riveted 4 in 1 rings, the crown built from five triangles of about a fifth of the head circumference each,
  a face opening about 15 by 18 cm, overall length about 48 cm, two drawstrings at the nape, worn over padding. https://discover.hubpages.com/art/How-to-make-a-chainmail-coif,
  https://www.medievaldepot.com/products/medieval-v-face-mild-steel-chainmail-coif-armor.
- Arming cap: three or four panels, close to the head, the pattern is the head circumference by the brow-to-nape length plus 2 cm
  of ease when padded. https://maniacalmedievalist.wordpress.com/2012/11/02/pattern-your-own-simple-coif-unpadded-arming-cap/.
  No source describes ear flaps; they stay a style choice.
- Beast skull helm: no archaeological example; the Viking horned helmet is a later romantic image. Treat it as a fantasy piece
  sized like the iron skullcap with the skull face on the front. https://en.wikipedia.org/wiki/Horned_helmet.
- Not found: an orthographic profile drawing of the Gjermundbu helmet (its scheme is credited to the Museum of Cultural
  History, Oslo, https://sagy.vikingove.cz/en/the-helmet-from-gjermundbu/) and any apex angle. Fetch those before the next nasal helm.

### Research pass 2, details read from the pages themselves

- Gjermundbu helmet: round crown made of four triangular plates under a brow band 6 cm high (64 to 66 cm round), a spectacle
  guard, mail rings round the lower edge; 14 pieces and at least 33 rivets; about a third of the original survives. No
  published height or width. https://sagy.vikingove.cz/en/the-helmet-from-gjermundbu/, https://en.wikipedia.org/wiki/Gjermundbu_helmet.
  So a Viking helmet is a rounded cap, not a cone: the cone is the Norman and Bayeux type.
- Olomouc nasal helm, 11th to 12th century: 26.2 by 19 by 22.3 cm, 1.3 kg, forged iron, a conical bowl, a small hook at the end of
  the nasal for a mail coif. https://www.khm.at/en/artworks/nasalhelm-372805.
- Nasal helms come in three shapes: tall conical (the Bayeux silhouette), rounded and lower, and segmented with riveted bands;
  one-piece skulls replaced the segmented ones. Metal is thickest at the rim and thinnest at the top. A decorative brow band is
  3.3 cm wide on the Nemiya helm. The nasal must stand clear of the nose.
  https://larpshopkeeper.com/blogs/articles/nasal-helmet-norman-viking-larp.
- Cervelliere: a hemispherical, close-fitting skullcap of iron or steel, worn alone or over or under a mail coif; a great helm
  goes over it. https://en.wikipedia.org/wiki/Cervelliere. So it has a round crown, not a point.
- Arming cap: a padded version of the civilian coif, fitted to the head, ear lappets tied under the chin with a knot, gathered at
  the temple, a centre seam. https://rowantreeworkshop.com.au/mans-coif-12th-14th-centuries/2018/.

What this changes in the models: the iron skullcap is a hemisphere (no point, no heavy ribs), the Viking-type helm is a rounded
cap with a 6 cm brow band, only the Norman type is a cone, the coif follows the arming cap's close fit.

## Armour kit: state and open work (2026-12-14)

What is on `main`: helmets and coif, the gambeson and mail layers on the torso, the padded trousers, mail chausses and heavy
boots on the legs, the four game items (`mailHauberk`, `paddedTrousers`, `mailChausses`, `heavyBoots`) with their own rendered
icons, the Studio labels, boots sheets, and the leg layers' slit closed with a reach that follows the layers under it. The sleeve
tubes on the torso layers were not merged (their branch conflicted on the binary figure files and was closed); see the first
defect below.

### Open defects (measured, not eyeballed, unless said)

- Skin through the mail torso (deferred by the operator, 2026-12-14). CHECK lines `skin the plain tunic covers but <layer> leaves
  bare` count skin vertices where a ray from the vertex, outward from its bone axis, hits the plain tunic but misses the layer.
  Mail, man: 14 at rest, 43 in the stab pose; woman 44 and 228 (those were counted with the axes of the bind pose, see below).
  The target is zero in every pose, with the man's mail sheet read afterwards. Not met. What was learned:
  - Each layer is the plain tunic pushed out, and the plain tunic is ragged: after welding and hole filling the mail layer still
    has 209 open boundary edges (man) and 385 (woman). The skin shows at those holes and edges, mostly at the clavicles, the neck
    and the shoulders.
  - The check itself was wrong in the poses: it read "outward" from the axes of the bind pose in every pose, so the stab pose
    counted vertices that were not bare. Taking the axes of each pose lowered man to 3, 7, 26, 8 and 19 (rest, walk, strike, stab,
    arms up) and woman to 29, 24, 34, 32 and 34, once patches were added.
  - Patches (the skin faces round every bare vertex, widened three rings, lifted along the outward ray to the plain tunic plus the
    layers, joined to the layer) helped but did not reach zero: the remaining vertices did not change from one pass to the next.
  - Rebinding the layer with the weights of the nearest skin vertices made it worse (woman 62 at rest) and was dropped.
  - Next idea: stop measuring by ray and measure whether the skin vertex is outside the nearest layer surface; or build the layer
    from the skin panels instead of the tunic. The work is on the local branch `kit-sleeves` of the author's worktree
    (sleeve tubes, per-pose axes, patches); nothing of it is on `main`.
- Shoulder tubes (bones `clavicle`) made pixelated lumps, so `TUBE_BONES` holds only `upperarm` and `forearm`.
- Mail trousers: the knees and the inner thigh are covered (the slit was the cause: the two edges of the slit are pushed apart by
  twice the thickness of every layer under them, 40 mm for the mail, beyond the fixed 30 mm weld reach; open boundary edges 75 to
  34 on the man, 81 to 45 on the woman). Left: a ragged waist fringe on the man and a notch at the back of the waist on the
  woman, where the plain trousers show. Heavy boots: small angular shards at the back of the heel. Relaxing the boundary edges
  (8 passes) did not change the sheets, so the cause is the shape of the original meshes, not their edges: fix the source
  garment's waist band and heel, not the layer.
- The woman's mail tunic sheet was rendered but not read.
- Protection values (hauberk 8, 7, 4; padded trousers 2; chausses 5; heavy boots 5) and weights are estimates to balance. The
  `gambeson` item keeps showing the plain tunic on purpose: starting characters wear it as their tunic.

### How to run and check

Run `KH_CHECKS_ONLY=1 tools/build-figures.sh` first (about 35 seconds, prints the CHECK lines), then
`tools/build-figures.sh --sheet` (10 to 12 minutes; it refuses to run without a passing checks-only receipt on the same tree).
Sheets land in `.jarvis-artifacts/figure-sheets/`: top row the original piece, bottom row the layer, at rest, walking and
crouching, from the front, the side and the back. Read each sheet yourself before showing it, and never call one conforming
without its CHECK numbers.

Measures that mislead: the ray check on the legs (30 percent of the trousers and half of the boots counted bare, because the
trousers are a two-sided shell and the boots have a sole), counts of vertices "behind the surface" and "skin outside the layer" by nearest vertex (the generated
garments are inconsistently wound), and distance to the nearest vertex. Use the paired gap (vertex i of the layer against
vertex i of the piece under it) and ray casting instead.

### Pitfalls that cost hours

- The cloak and the sheaths must not see the armour layers: keep them out of `pieces` and `covered_body` (`LAYER_NAMES`,
  `LEG_NAMES`), or the build fails with "the cloak cannot clear the gait".
- A garment name with a variant after a dash (`garment-tunic-mail`) becomes its own Studio slot choice and needs a catalog key
  `garment_<name>` in both languages, or the Models page throws on `formatMessage`.
- CI gates a figure change meets: a file over 500 lines needs a reason in `docs/file-length-exceptions.md`; `docs/map.md` is
  generated (`node tools/generate-map.mjs`); Biome formats JSON and TypeScript with tabs.
