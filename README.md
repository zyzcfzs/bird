# Puffin Dash

Pick your puffin, clear the striped pipes, and stay above the pier. Each pair of pipes you clear earns **one point**.

Use **←** and **→** or the on-screen arrows to switch between **Pilot**, **Ember**, **Sprout**, **Frost**, and **Royal**. You can change skins on the title screen and after any flight. The outfits have the same flight physics and collision area.

## Play locally

Extract the ZIP, keep the files together, and open `index.html` in a modern browser. The extracted game works offline. There are no packages to install, build commands, external assets, or runtime dependencies. All four icon sizes are included in the ZIP.

For a local web preview with Python 3 installed, open a terminal in the extracted folder and run the following command.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the local game](http://127.0.0.1:8000/) and stop the server with **Ctrl+C** when finished. Python is optional.

## Controls

| Action | Keyboard | Mouse or touchscreen |
| --- | --- | --- |
| Choose a skin | Left or Right arrow | Select an arrow beside the puffin |
| Start or flap | Space | Click or tap the playfield |
| Pause | P or Esc | Select the pause icon |
| Resume with a flap | P, Esc or Space | Select Resume or tap the playfield |
| Mute or unmute | M | Select the speaker icon |
| Start another flight | Space or Enter | Select Play Again |

Each press gives one upward impulse. Release and press again to keep flying. The game pauses when the window loses focus. A portrait screen gives you the largest playfield on a phone.

## Host on GitHub Pages

1. Create a GitHub repository such as `puffin-dash`. A public repository works with GitHub Free.
2. Upload the **extracted files** to the root of the `main` branch and commit them. Keep `index.html`, `style.css`, `art.js`, `game.js`, `manifest.webmanifest`, `README.md`, and all four PNG icons together at the top level.
3. Open the repository's **Settings** and choose **Pages** in the sidebar.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
5. Choose **main** and **/(root)**, then select **Save**. If you use a different branch, choose the branch containing the files.
6. When deployment finishes, use the published link in **Settings → Pages**. A typical project address is `https://YOUR-USERNAME.github.io/puffin-dash/`.

To update the game, commit the changed files to the same branch. If the page returns a 404, check that the publishing folder contains the lowercase `index.html` directly. If the page loads without the game, confirm that both JavaScript files and the stylesheet are in that same folder with the exact filenames above.

[GitHub's publishing source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## How it works

- `index.html` provides the portrait canvas, keyboard-accessible buttons, and a status region.
- `style.css` fits the canvas to the viewport, accounts for phone safe areas, and suppresses scroll gestures inside the game.
- `art.js` draws the sprites, signs, clouds, harbor, pipes, and score panels with canvas primitives. It caches the scenery and bird poses locally.
- `game.js` runs physics at 120 steps per simulated second, places the gaps, checks collisions, and synthesizes sounds with Web Audio. The pipes travel at 114 game pixels per second. Every five points the next new gaps narrow by two pixels, from 90 down to 84.
- The start screen animates at up to 30 frames per second. During play the bird, pipes, pier, and score are drawn on each browser animation frame. Paused and finished screens redraw only when something changes.
- `icon-32.png` is the browser icon. `icon-180.png` is the Apple touch icon. The manifest points to the 192- and 512-pixel home-screen icons, using relative paths for project sites.

The selected skin, best score, and mute setting use `localStorage` on the current browser and site. Updating an existing deployment on the same origin preserves its best score and mute preference. A local copy and a hosted copy can have different records. If storage is unavailable, you can keep playing and your record lasts for the current page session. Audio starts after a user gesture. The reduced-motion setting disables collision shake and particle effects.

## Mobile performance

On touch-first devices, flight uses a 256-pixel-wide canvas scaled to fit the screen. This reduces the main canvas pixel count by 75% while keeping the same playfield, gaps, and collision checks. Menus and desktop play retain double resolution.

The game refreshes the distant scenery up to 30 times per second during mobile play and reuses score digits and the synthesized flap sound. Start, Resume, and Play Again respond as soon as your finger touches the button. Changes in browser toolbar height are grouped into a single layout update. Rotating the phone still updates the layout immediately.

When updating an existing GitHub Pages site, include `index.html` with the scripts and stylesheet. Its versioned links help returning players load the updated files.
