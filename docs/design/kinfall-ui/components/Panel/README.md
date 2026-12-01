# Panel

A panel is a sheet of field paper laid over the 3D scene: squad, inventory, chronicle, faction.

- Paper: grain over `surface-100`, an `ink-muted` outer edge, an inner `rule` line 3px inside, ink corner ticks, `shadow-panel` plus a soft drop.
- Header: an ink diamond, the title in the display face, a muted tabular meta line at right; an ink rule beneath.
- Opening: the sheet unfolds from the top in 420 ms (`--ease-paper`), then its rows rise one after another 60 ms apart. Closing reverses in 240 ms.
- Footer holds the actions, primary last and rightmost. Anchored to a screen edge, never over the squad; Escape closes it.
