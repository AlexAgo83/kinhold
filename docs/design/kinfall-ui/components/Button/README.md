# Button

A button triggers one action; each panel has at most one primary button.

- Primary: `action` fill with a soft top light and an inner bottom edge, `ink-on-action` text and a 2px ink base.
- Secondary: transparent with an ink edge and the same 2px base.
- Hover: ink sweeps in from the left in 240 ms (`--ease-ink`) and the label inverts. Press: the button sinks 2px onto its base in 120 ms. No bounce.
- Label in sentence case with a verb ("Open the gate", not "OK"); localization keys, room for 30% longer text. A keyboard shortcut shows as a key cap.
- Disabled buttons stay visible, flat, and their tooltip says why. Focus ring 2px `focus`, offset 3px.
