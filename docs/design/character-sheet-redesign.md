# Character sheet redesign, December 2026

Approved mockup for the character sheet (key I in Thistlewake). It replaces the body drawing with the character in 3D and turns the backpack into an icon grid. The Kinfall rules in [kinfall-ui](kinfall-ui/README.md) and the shared rules in [interface](interface/README.md) apply.

![Character sheet, dusk, 1440 by 900](character-sheet-redesign.png)

The capture is the dusk theme at 1440 by 900. The parchment theme uses the same layout with its own tokens. French texts are quoted as shown; every string goes through the catalogs.

## Layout

**Header**
- On the left: the name in Cormorant Garamond 700 at 44 px, then the line "27 ans, Lowkin de Thistlewake, éclaireur".
- On the right: three tabs, "Équipement", "Compétences" and "Blessures". The active tab is the ochre `action` plate.
- After the tabs: the close button, "Fermer (Échap)", at 44 by 44 px.

**Équipement tab, left half**
- **3D stage.** The live character takes the middle, drawn with the same model, garments and head as in the scene. Dragging turns it. The small label "Glisser pour tourner" sits in the lower left corner.
- **Slots.** Twelve slots in body order. Six on the left: head, back, under, torso, belt and legs. Six on the right: hands, right hand, left hand, tool, pack and feet. The belt has no item yet; it will take pouches and small things kept at hand. Each slot is a 72 px frame filled by the item icon, with the item name below it at 13 px. An empty slot shows a dashed frame with a plus and the slot name.
- **Wounds.** Each wounded body part has a tag placed on the 3D figure, which follows it as it turns. The tag carries the mind-state glyph, the colour and the text, for example "Bras gauche 34 %". It never relies on colour alone.
- **Attributes.** Four tiles along the bottom: Force, Endurance, Agilité and Perception.

**Équipement tab, right half**
- **Header row.** The "Sac à dos" heading, and a load gauge followed by "23 / 30 kg" and "allure normale".
- **Grid.** 10 by 6 cells of 60 px. Every item is a tile at its grid size and rotation, showing its icon. A stack shows its count in the lower right corner. The selected tile has an ochre ring. Item names are no longer written on the tiles.
- **Item card.** It shows the icon, the name, "1 × 3 cases · 1,1 kg" and the description. It ends with "Clic droit pour les options, R pour tourner": the actions that apply ("Équiper" or "Retirer", "Utiliser", "Jeter") are in the right-click menu only, a plain list of rows under the pointer. A dragged item rides under the pointer at its grid size with its picture centred.

**Compétences tab.** It holds the skill families and gauges that sit in the middle column today.

**Blessures tab.** It holds the full list of body parts and their condition. Nothing is cut off at the bottom of the panel.

## Icons

- Garment icons exist in `assets/ui/items/`.
- The carried items (sword, knife, helmet, pack, rations, bandages) have icons rendered from their 3D models with `tools/animation/render_item_icons.py`, each framed to its backpack tile.
- An item kind without an icon shows the neutral bundle, never a bare colour block.

## Checks

- Playwright with real input at 1440 by 900 and 375 by 812, in both themes:
  - open the sheet with I;
  - turn the figure with a drag;
  - equip an item by dragging it to a slot, and see it on the figure after the sheet closes;
  - switch tabs with the mouse and with the keyboard;
  - close with Escape.
- Save captures for review.
- At 375 px, the columns stack: stage and slots first, then the backpack.
