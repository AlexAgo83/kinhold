# Kinfall 0.3.2

The world fights back: wolves and raiders roam, meet the company and fight each other, and a fight between groups now holds together.

- World: wolves and raiders no longer wait in scripted places; they wander the world in bands, may cross the company and attack it from a distance, and fight one another.
- Group combat: opponents are shared out before any is chosen twice, threat follows the damage taken, each target has a few attack places held at a fixed bearing so nobody circles, bodies steer round each other, and a fighter that is hit out of reach strikes back. Rules are written in docs/design/combat/targeting.md and played in a ten against ten scenario.
- Reach: the strike reach is longer and a member already within it holds their place instead of walking on.
- Animation: wolves and raiders now play their clips; the pose step was given in seconds instead of milliseconds, so walks, gallops and swings stayed frozen.
- Interface: the pointer takes a style for each action it hovers (move, attack, search, open, pick up, and more), markers of interactable objects fade beyond 500 m, and the sheet key closes the sheet again.
- Studio: a Combat tab sets two camps against each other with the real combat code, with overlays for targets, places, threat and health, readouts, transport controls and a batch of 50 fights.
- Tooling: dependency and GitHub Actions updates, and captures that play the roaming scenes with motion on.
