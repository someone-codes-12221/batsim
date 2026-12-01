# BATSim — Ball Arena

A modular, browser-based 1v1 physics ball battle.

## Run locally
Because the app uses JavaScript ES modules, serve the folder over HTTP rather than opening `index.html` as a `file://` URL.

For example:
```bash
python -m http.server 8000
```
Then open `http://localhost:8000`.

GitHub Pages can also host the repository as a static site.

## Project structure
```
index.html          App markup and entry point
styles.css          Responsive visual styling
js/
  fighters.js       Contestant data, arena constants and math helpers
  effects.js        Particles, impact rings and floating labels
  abilities.js      Per-contestant special ability behaviour
  physics.js        Fixed-step movement, wall and ball collisions, damage
  renderer.js       Square arena, ball designs and visual rendering
  ui.js             Fighter selection, roster, HUD and battle feed
  main.js           App setup, controls and animation loop
```

## Adding a fighter
Add a new object to `FIGHTERS` in `js/fighters.js`. Give it a unique `id`, visual colours, glyph, and exactly two ability definitions. Add its ability behaviour in `js/abilities.js` and its unique surface motif in `js/renderer.js`.

## Physics
The simulation uses a fixed 1/120-second physics step, bounded frame catch-up, positional overlap correction, restitution-based collision response, and speed caps. This helps keep collisions consistent across different display refresh rates.
