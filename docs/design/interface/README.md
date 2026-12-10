# Interface mockups, December 2026

Approved mockups for the five interface slices of Thistlewake. Each slice is one mission. This page is the brief: build what the capture shows, with the texts, behaviour and checks below. The Kinfall rules in [kinfall-ui](../kinfall-ui/README.md) (tokens, parchment panels, ink motion, mind-state glyphs) apply everywhere.

Captures are 1440 by 900 px with animations frozen at their end state. French texts are quoted as shown; add the English text to `en.json` under the same key. Every string goes through the catalogs.

## Shared rules

- **Steppers, not dropdowns.** Every choice among a few values is a stepper: a left chevron, the value, a right chevron, all three buttons at least 44 px high. Clicking a chevron or pressing Left/Right on the focused row changes the value and wraps at both ends. No `<select>` remains in these screens.
- **Motion.** Panels unfold from their anchored edge in 420 ms with `--ease-paper`. Their rows rise 60 ms apart. Hover sweeps ink across a row in 240 ms, and a press sinks it 2 px. `prefers-reduced-motion` and the Animations setting turn every animation off, and the screen stays complete.
- **Keyboard.** Every control is reachable with Tab, has a visible focus ring (`focus` token, 2 px), and Escape closes the top panel.
- **Tests.** Each slice adds a Playwright spec that drives the screen with real mouse clicks and key presses (`page.mouse`, `page.keyboard`), never `element.click()` or direct calls. It saves a capture at 1440 by 900 and 375 by 812 for review.

## 1. Home and menus

![Home](main.png) ![Load](load.png) ![Settings](settings.png)

**Home** (`src/ui/main-menu.ts`)
- Background: `menu-background.jpg` (move it to `assets/ui/` and list it in `THIRD_PARTY.md` as original art generated for Kinhold from `tools/concept-art/prompts/13d-title-art-menu.txt`). It covers the screen, and a slow 40 s pan and zoom alternates back and forth. A dark gradient from the left keeps the text legible.
- Title "Kinhold" in Cormorant Garamond 700, 112 px. Subtitle in italics: "Thistlewake, à la fin de l'été". The title fades in from wide letter spacing in 900 ms.
- Menu sheet, top to bottom:
  - "Continuer", an ochre `action` row with the line "Maëlle, jour 4, 14 h, près du gué". The line reads the latest save; with no save, the row is hidden and "Nouvelle partie" becomes the action row.
  - "Nouvelle partie" opens the creator.
  - "Charger une partie" with "N sauvegardes" on the right.
  - "Studio" with "personnages et modèles" on the right; it opens the existing model viewer.
  - "Multijoueur" greyed with "plus tard", not focusable.
  - Then a rule and two small rows: "Réglages" (gear icon) and "Quitter" (exit icon).
- The sheet unfolds, then the rows rise 60 ms apart.
- Footer: the version on the left ("Version " followed by `APP_VERSION` from `src/app/version.ts`; the capture shows a placeholder) and "Entrée pour continuer, Échap pour revenir". On the right, a "Français" language button and a theme button.
- Enter triggers the action row.

**Load** (new screen)
- Background: the home picture blurred (5 px) and darkened.
- Title "Charger une partie" and a "Retour à l'accueil" button.
- One card per save, three per row, dealt in with a 80 ms stagger. Each card has:
  - a small landscape whose sky colour follows the save's in-game hour (day blue, dusk amber, night slate);
  - the character name, "Jour N, H h", the place, and "Sauvegarde automatique|manuelle, il y a …".
- Hover lifts a card by 6 px. Click or Enter loads the save.

**Settings** (`src/ui/settings.ts`)
- Same blurred background, with one centred sheet.
- Left rail with four tabs: "Affichage", "Contrôles", "Son", "Jeu".
- Affichage rows, each with its hint line and a stepper:
  - "Qualité": "Ombres, herbe et distance de vue";
  - "Échelle de l'interface": "De 75 à 150 %";
  - "Thème": "Parchemin le jour, crépuscule la nuit";
  - "Images par seconde": "Limite pour économiser la batterie";
  - "Panneau de performance": "Temps d'image et coût par système";
  - "Animations": "Coupées si le système le demande".
- Buttons: "Valeurs par défaut" and "Fermer" (the action button).
- Keep every existing setting. Move the ones that are not shown into the tab where they belong.

**Checks**
- With the real mouse: click "Charger une partie", see the cards, then click "Retour à l'accueil".
- Open Réglages. Change Qualité twice with the right chevron, then once with the keyboard Right arrow, and reload: the value persists.
- Escape closes Réglages.

The browser checks in [home-menu.browser.spec.ts](../../../tools/home-menu.browser.spec.ts) cover both viewport sizes and capture Home, Load and Settings in Parchment and Dusk. The [region smoke checks](../../../tools/region.browser.spec.ts) also load a legacy save through the card screen after selecting low graphics with the Quality stepper.

## 2. In-game HUD

![HUD](hud.png)

Files: `src/ui/region-hud.ts`, `src/ui/field-hud.ts`, `src/ui/order-bar.ts`, `src/app/region-session.ts` and the render camera.

- **Time, top centre.**
  - "Jour 4, 14 h" with "Fin d'été, ciel clair" below.
  - A segmented control: pause, "×1", "×2", "×3"; the active segment is ink.
  - Space pauses or resumes, including when a speed button has focus. Backquote pauses. Keys 1 to 9 and 0 select individual tiles, and F1, F2 and F3 set ×1, ×2 and ×3.
  - Defect to fix: `region-session.ts` drops every speed except 0, so F1 to F3 do nothing today. The game clock must really run at 2 and 3 times speed, simulation and animation alike.
- **Attached camera, top left.** A "Caméra attachée" toggle with its key "F". F is the `centre` binding today: it becomes the attach toggle, and attaching also centres, so nothing is lost. The binding stays editable in Contrôles.
  - When it is on, the camera follows the selected character, keeps its zoom and pitch, and the player can still rotate it.
  - Panning with the mouse or the keyboard detaches it.
  - Below it, two buttons: "Recentrer" (home icon) frames the squad, and the compass resets north.
- **Performance panel, top right.** Press P to show or hide it. This updates the performance panel setting.
  - Header "Performance", with "58 images/s, 17,2 ms" on the right.
  - A frame-time graph over the last 120 frames, with a dashed 16.7 ms line.
  - Bars for "Terrain", "Personnages", "Herbe" and "Ombres" in ms, measured, not invented.
- **Portraits, bottom left.** One card per squad member:
  - a coloured portrait, the name, the mind-state glyph and word (for example "● calme" or "▲ ébranlé"), a health bar, and the current task ("Marche vers le moulin", "Suit Maëlle", "Ramasse du bois");
  - click selects the member, double-click centres the camera on them, Shift+click adds them to the selection.
- **Order bar, bottom centre, after the portraits.**
  - Orders "Aller" (clic droit), "Courir" (R), "Ramasser" (G), "Travailler" (T) and "Attendre" (H), with the key under each label.
  - The active order is an ink plate that slides between orders.
  - It must not overlap the portraits or the journal at 1366 px and wider.
- **Queued orders.** Shift+right-click adds a waypoint. Queued waypoints show as numbered dots joined by a dashed line from the character.
- **Context menu.** A right press held about 350 ms on an object opens a parchment menu titled with the object name ("Coffre du moulin"), with "Ouvrir" (marked "action par défaut"), "Fouiller", "Porter" and "Examiner". Escape or a click outside closes it.
- **Journal, bottom right.**
  - "Journal" with "Cliquer pour y aller" on the right, and the last three events, each with its hour.
  - Clicking an event moves the camera to where it happened.

**Checks**
- Press F2 with the real keyboard: the clock advances twice as fast as at ×1, measured over 2 s of game time with a tolerance of 15 %.
- Press F to attach the camera, move the character with a right-click: the camera follows. Drag to pan: the camera detaches.
- Right-click the chest: the menu opens, and Escape closes it.
- Shift+right-click twice: two numbered waypoints appear.
- Bounding boxes of the portraits, the order bar and the journal do not intersect at 1366 by 768.

The [HUD browser spec](../../../tools/region-hud.browser.spec.ts) drives the speed, camera, chest, waypoints and journal with mouse and keyboard input. It measures the clock over at least two seconds of game time and checks panel separation at 1366 by 768. It captures Parchment and Dusk at 1440 by 900 and 375 by 812.

The playable region starts with the player's single member. The portrait uses that member's live field task and starting health and mind state. The mill chest is a permanent scene prop near the Ford spawn. Journal entries record actual orders, arrivals and interactions for the current session. The performance bars show CPU work for terrain and river updates, character movement and poses, and main-pass draw submissions for terrain, characters and grass. The shadow bar measures CPU time in the shadow-map pass. The graph samples the interval between rendered frames.

## 3. Character sheet and inventory

![Character](character.png)

Kenshi is the reference. This is a new panel opened with I (C stays the free camera; double-click on a portrait keeps centring the camera), and closed with Escape or "×".

- **Header.**
  - The name ("Maëlle") and "27 ans, Lowkin de Thistlewake, éclaireuse".
  - The Équipement, Compétences and Blessures tabs, and a close button. Tab (Shift+Tab back) or a click on a roster tile below the window switches the member.
- **Left column, the character.**
  - Mind state with its glyph and its reason ("Calme", "a dormi au moulin, mange à sa faim").
  - The paper doll: a body figure in the middle, its seven parts (tête, torse, ventre, bras gauche, bras droit, jambe gauche, jambe droite) coloured by health (green at 80 % and above, amber below, red below 40 %, the red part throbbing). The character faces the player, so the left arm is on the right of the figure.
  - Eight equipment slots around the figure, each joined to its body part by a dashed line. On the left, from top to bottom: "Tête", "Torse", "Main droite", "Jambes". On the right: "Sac", "Outil", "Main gauche", "Pieds". These are the slots of [items and medicine](../items-and-medicine.md): four body slots, one tool, two hands, plus the pack. An empty slot reads "vide" on a darker ground.
  - Under the figure, a bar per body part in two columns, then the wound note ("Bras gauche : entaille bandée, guérit en 2 jours. Force réduite de moitié pour ce bras en attendant.").
  - Needs as gauges with a word: "Faim" (rassasiée), "Fatigue" (reposée), "Moral" (confiante).
- **Middle column, characteristics**, as defined in [characteristics](../characteristics.md).
  - The four attributes in a 2 by 2 block: "Force", "Endurance", "Agilité", "Perception".
  - The ten skills by family, each a bar and its level, with an ochre "▲" when it rose in the last in-game day:
    - "Combat": Mêlée, Tir, Parade;
    - "Survie": Discrétion, Soins, Cuisine;
    - "Travail": Artisanat, Construction, Crochetage;
    - "Société": Marchandage.
  - At the bottom: "Tout s'apprend en pratiquant. ▲ : a progressé aujourd'hui."
- **Right column, backpack ("Sac à dos").** A Diablo-style grid of 10 by 6 cells, with "Charge 18,4 / 30 kg, allure normale" above it (the encumbrance tier follows the weight).
  - Each item covers w by h cells: a short sword 1×3, a helmet 2×2, rations 3×1, bandages 1×1, a knife 1×2.
  - Labels are clipped inside their cells.
  - Dragging moves an item; it only drops where it fits, and the target cells show green or red while dragging.
  - R rotates the dragged item.
  - Dragging onto a slot of the paper doll equips the item if the slot accepts it, and dragging from a slot back to the grid unequips it.
  - Clicking selects an item and shows its card below the grid: name, size ("1 × 3 cases"), description, and the hint "Glisser pour ranger, R pour tourner, clic droit pour utiliser".
- **Model.** The grid, the item sizes, fitting, rotation and equipping live in `src/sim/` as deterministic code with unit tests. The UI only renders and sends moves. Items and their sizes come from `content/`.
- Every number on the sheet comes from the character's real state. Attributes, skills, their training by use and the starting values follow [characteristics](../characteristics.md) and live in the simulation. Where the simulation has no value yet (needs), add it to the character model with the defaults shown, rather than hard-coding it in the UI.

**Inventory window.** The sheet follows the [inventory proposal](../inventory-proposal.html) ([Dusk](../inventory-proposal-dusk.png), [Parchment](../inventory-proposal-parchment.png)): a window of about 900 by 640 pixels at the top left, so the roster stays in view and clickable below it, for desktop screens of 1280 pixels and up.
- Left: the twelve labelled slots on both sides of the live figure, the wound tags on the figure, and the four attributes at the bottom.
- Right: the "Sac à dos", "Ceinture" and "À proximité · n" tabs, a search field, the "Tout", "Armes", "Tenue", "Vivres" and "Outils" chips (what does not match is dimmed in place, since items keep their cells), and "⇅", which repacks the backpack largest first.
- "Ceinture" lists what hangs at the belt and tool slots. "À proximité" lists the loose items lying within reach; a click picks one up into the backpack.
- The item detail bar under the load shows the picture, name, description, size and weight, and the shortcuts: double-click equips or takes off, right-click opens the actions, R rotates during a drag. The footer adds Shift+click to drop on the ground and I to close.
- Items do not stack yet, so the proposal's Ctrl+click split has nothing to split and is left out.

**Checks**
- Unit tests:
  - an item that does not fit is refused;
  - rotation swaps w and h;
  - equipping frees the cells.
- With the real mouse: drag the helmet to an empty spot and it moves; drag it onto the sword and it is refused. Press R while dragging the rations and they become 1×3. Drag the helmet to the "Tête" slot of the paper doll and it is equipped.
- I opens the sheet and Escape closes it.

**Searching a body.** A click on a slain raider's body selects it; its card and a right click offer "Piller". The controlled member walks over and the inventory window opens on their backpack, with the body ("Dépouille") in place of the paper doll: what it wears in its slots, then its pack. Items are dragged either way with the mouse, onto a cell or a slot; the backpack takes nothing past the member's load limit (`src/app/region-body-loot.ts`). Each worn piece taken off, or laid back, redresses the body on the field. An emptied body keeps a dashed marker named "Dépouille fouillée". The [loot browser spec](../../../tools/region-loot.browser.spec.ts) and the `body` capture drive the whole path with the mouse.

The [character sheet browser spec](../../../tools/region-character-sheet.browser.spec.ts) drives opening, closing, moves, rejected overlaps, rotation, equipment and supplies with mouse and keyboard input. It captures Parchment and Dusk at 1440 by 900 and 375 by 812. The sheet temporarily pauses the field and restores its previous speed on close. It shows the current squad, which starts with one member in the playable region. Inventory, wound and training state travel with the region save. The [inventory](../../../src/sim/inventory.test.ts) and [characteristics](../../../src/sim/characteristics.test.ts) tests exercise the simulation rules headlessly.

## 4. Character creator

![Creator](creator.png)

File: `src/ui/character-creator.ts`.

- **Layout.**
  - Left: a dark family rail with icons and labels: "Corps", "Visage", "Pilosité", "Tenue", "Origine", and "+ familles à venir" at the bottom.
  - Centre-left: the selected family's panel.
  - Centre: the live 3D preview, filling its pane.
  - Right: identity and actions.
- **Corps panel.**
  - Title "Corps" and the line "Les proportions, toujours crédibles entre leurs bornes."
  - Then the controls:
    - the stepper "Silhouette" (Homme / Femme, with "1 / 2");
    - the sliders "Corpulence" (sec, moyen, massif), "Taille" (in metres), "Carrure", "Jambes", "Bras" and "Tête" (as percentages).
  - Each slider shows localized bounds below the track and its current value beside the label. Keyboard and pointer changes update the displayed and accessible values.
  - The other families keep their existing controls, regrouped the same way.
- **Preview.**
  - The hint "Glisser pour tourner, molette pour zoomer".
  - A floating bar: rotate left, "Visage", "Corps entier", "Jour", rotate right. "Visage" and "Corps entier" frame the camera, and "Jour" cycles day, dusk and night lighting.
- **Right panel.**
  - "Nom" (text field), and "Pose au repos" (a stepper over the idle poses).
  - "Au hasard" draws a silhouette, proportions, face, hair, beard where available, and both tones. "Annuler" restores the character before the latest draw.
  - "Modèles enregistrés" (a list of saved presets).
  - "Commencer la partie" (the action button) and "Retour à l'accueil".
- Switching family slides the panel in. Slider changes update the preview within one frame.

**Checks**
- With the real mouse, drag the Carrure slider to its maximum: the preview's chest widens, and the head and the arms keep their size (reuse the existing proportions test).
- Click the Silhouette right chevron: the preview switches body.
- Click "Visage": the camera frames the head.
- Two presses of "Au hasard" update the preview face on both draws, and "Annuler" restores the first draw.

The [creator browser spec](../../../tools/character-creator.browser.spec.ts) drives both layouts with mouse and keyboard input. It checks the rendered shoulder morph at the slider maximum, the loaded body after a silhouette change, the orbit camera's target and radius for face framing, the preview and slider state after randomizing and undoing, and the height value during a drag and after a keyboard adjustment. It captures Parchment and Dusk at 1366 by 900 and 375 by 812. The [proportions test](../../../src/render/figure-proportions.test.ts) checks that the shoulder morph leaves the head and arms at their original size.

## The group of three

A new game starts with three people: the player's character and two companions drawn from the game's seed (name, body, face, hair, beard, build, skin and hair tone, origin and trade, with the starting garments; the origin and trade give their skills and starting items). The creator shows one tab per member over the preview ("Vous", "Compagnon" or "Compagne"); each tab edits that member with the same families, and "Tirer les compagnons de nouveau" draws two new ones from a fresh seed. The group is stored under `kinfall.company` (the seed and three characters; `kinfall.character` keeps the leader) and a new game reads it. Two companions never share a name with someone earlier in the group. Mockups: [creator](../group/creator-parchment.png) and [trade](../group/trade-parchment.png), with dusk variants beside them.

A save of version 3 that holds one character upgrades to version 4 with two generated companions within 3 m of the leader; older versions upgrade through version 3 first. Browser tests start a new game with the one character unless the test clock sets `companions`, as three figures are slow on software WebGL; the switch exists only in the test harness. The `region-company` spec starts a new game with the companions on, edits one in the creator and checks the roster, and loads a saved single character to check the upgrade.

Selection reaches the whole group: Ctrl+A selects every living member when focus is outside a text field, Shift adds or a box takes everyone inside it, and a click, a roster tile or a number key narrows it back to one. A right-click move, Attendre, Se reposer and the gait buttons apply to every selected member (the move spreads the group on a 1.6 m ring around the clicked point); members not selected keep their task. The leader is still the HUD card and the camera follow, and a member who falls drops out of the selection. The `region-company` spec selects the group with the keyboard, orders it with the mouse and narrows it with a click and Shift.

Trade: a right click on another member opens the two bags side by side (the loot panel with their bag in place of a chest); a long right press shows a menu with Échanger instead. It opens at once when the two stand within 2 m, otherwise the controlled member walks over first and stops 1.2 m short. Dragging an item, or clicking it, moves it across; both load lines ("Charge x / y kg") follow, there is no Tout prendre, and the window closes when they move more than 2 m apart or on Échap. There is no commerce with non-player characters. The `region-trade` spec drags the rations from one bag to the other with the mouse, checks both weights change, and sends them back with a click.

Saved presets reuse the last character submitted from the creator and characters from game saves. Selecting a preset copies its values into the current draft. The Origin family shows Thistlewake, the available starting region.

## 5. Studio

![Studio](studio.png)

File: `src/ui/model-viewer.ts`, the "Studio" entry of the home menu. Where the capture and this text differ (the hint line, the "Enregistrer" label), the text wins. It keeps the creator's frame and every control the viewer has today (models, light, animation, speed, step, proportions, face, hair, beard, equipment, theme), regrouped as follows.

- **Left rail.** Categories with icons: "Personnages", "Bâtiments", "Flore", "Objets", and "Accueil" at the bottom. The categories come from the model manifest; a model with no category goes to "Objets".
- **Model list.**
  - Title "Studio" and a line per category, for example "Corps, visages, animations et équipement."
  - A search field, "Chercher un modèle", that filters the list as the player types.
  - One row per model: a swatch, its catalog name, and "N triangles", plus "N animations" when it has any. Long names wrap; they are never cut.
- **Preview, centre.**
  - The hint "Glisser pour tourner, molette pour zoomer".
  - Top right, a segmented light control: "Aube", "Midi", "Crépuscule", "Nuit".
  - A transport bar at the bottom:
    - an animation stepper ("Repos", "Marche", …);
    - play or pause, and one frame forward;
    - a timeline with a moving playhead and the clip length ("0,0 s" to "2,4 s");
    - the speeds "×0,25", "×0,5" and "×1".
- **Right panel.**
  - The model name, then a facts table: "Triangles", "Matériaux", "Textures", "Os" (characters only), "Taille du fichier" and "Licence". The values are measured from the loaded asset and the manifest; nothing is typed by hand.
  - A budget line: a round green glyph and "Dans le budget de sa catégorie.", or an amber triangle and the budget it exceeds. Budgets per category live in one constant, starting at 30 000 triangles for a crowd character.
  - Tabs. On the "Modèles" page characters get "Animation", "Proportions" and "Visage" (the "Visage", "Coiffure" and "Barbe" steppers); other models get "Animation", "Échelle" and "Origine".
  - The "Équipement" page has a single "Équipement" tab holding the equipment slots, each starting at "Aucune".

**Checks**
- With the real mouse, click "Flore": the list shows only plants and rocks. Type "fou" in the search field: only "Fougère" remains.
- Click a character, open "Visage" and step "Coiffure": the preview changes hairstyle, keeps it across the "Équipement" page, and hides it under a helmet.
- Press pause: the playhead stops. Press one frame forward: it moves by one frame.
- The facts table of the man model shows the triangle count that `model-preview.ts` reports.
- Keep `tools/idle-poses.browser.spec.ts` ("lists and plays every standing pose in the studio") green, retargeted to the new controls if needed.

The Studio manifest includes the two generated character rigs, a selection of licensed Thistlewake plants and rocks, and every object the game lays on the ground or carries (`objectModels` in `src/render/model-manifest.ts`). Buildings show an empty state while their assets are unavailable. Entries without a category belong to Objects.

Objects are drawn by the region's own code, not by copies (`src/render/model-objects.ts`): the sword, knife, helmet, pack, rations and bandages are the item nodes of `man-average-outfit.glb` laid down by `groundItem`; the chest, abandoned bag, crate of loose garments, berry bush and herb patch come from `regionChest`, `groundBag`, `groundCrate`, `berryBush` and `herbPatch` (the last two clone Poly Haven flora files, so the Studio waits for them to load). Raw and cooked meat have no model of their own: they lie as the crate, and their rows say so in italics beside a dashed, hollow swatch. Their row counts come from building them on a scene that never draws; they have no file size. The Studio reads row counts and file sizes from the GLB metadata and measures the selected model's geometry, materials, textures and rig in the preview. The triangle budgets are 70,000 for characters (a figure file carries every garment, hairstyle, beard and its ten faces), 15,000 for buildings and 5,000 each for flora and objects.

The animation setting and system preference disable the interface motion and start the preview paused. The transport remains available for deliberate clip playback and stepping.

The [Studio browser spec](../../../tools/model-viewer.browser.spec.ts) checks manifest filtering, preview facts, the Face tab and the equipment slots, and rendered playback with mouse and keyboard input. It saves Parchment and Dusk captures at 1440 by 900 and 375 by 812. The [standing poses spec](../../../tools/idle-poses.browser.spec.ts) exercises each standing clip in the Studio, and the [daylight spec](../../../tools/daylight.browser.spec.ts) checks the four lights through their segments.
