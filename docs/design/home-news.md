# Home news card

Variant B, approved on December 12, 2026, places a 310 px parchment card over the illustration at the bottom right. The card shares its right edge with the language and theme controls and leaves room below for both buttons. It appears at viewport widths of 1280 px and up.

The card opens with five entries. The footer toggle expands it in place to show up to 15 entries in a scrollable list. It keeps the heading and footer visible and restores the first five entries on collapse. Dates and category labels follow the menu language. Titles stay in English, with a tooltip for titles shortened to one line.

The build and dev scripts generate a gitignored module from the first-parent history of `main`. When the checked-out repository has a newer `origin/main` that extends local `main`, the generator uses it to pick up the latest titles. A shallow checkout or a checkout without qualifying titles ships an empty list and hides the card. The browser reads the bundled entries directly.
