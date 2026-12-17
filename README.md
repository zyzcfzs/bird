# Puffin Post

Fly a puffin carrying the island mail. Clear the striped pipe openings and stay above the wooden pier. Each pair of pipes you pass earns **one point**.

Envelopes are an optional challenge. Catch three in consecutive gaps to leave a trail of golden stars. Missing an envelope ends the streak, but you still earn the point for clearing the gap. The **Mail** tally counts every envelope you caught during the flight.

## Play locally

Extract the ZIP, keep the files together, and open `index.html` in a modern browser. The extracted game works offline. There are no packages to install, build commands, external fonts, images, or sound files.

For a local web preview with Python 3 installed, open a terminal in the extracted folder and run the following command.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the local game](http://127.0.0.1:8000/) and stop the server with **Ctrl+C** when finished. Python is optional.

## Controls

| Action | Keyboard | Mouse or touchscreen |
| --- | --- | --- |
| Start or flap | Space | Click or tap the playfield |
| Pause | P or Esc | Select the pause icon |
| Resume with a flap | P, Esc or Space | Select Resume or tap the playfield |
| Mute or unmute | M | Select the speaker icon |
| Start another flight | Space or Enter | Select Play Again |

Each press gives one upward impulse. Release and press again to keep flying. The game pauses when the window loses focus. A portrait screen gives you the largest playfield on a phone.

## Host on GitHub Pages

1. Create a GitHub repository such as `puffin-post`. A public repository works with GitHub Free.
2. Upload the **extracted files** to the root of the `main` branch and commit them. You should see `index.html`, `style.css`, `art.js`, `game.js`, and `README.md` together at the top level.
3. Open the repository's **Settings** and choose **Pages** in the sidebar.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
5. Choose **main** and **/(root)**, then select **Save**. If you use a different branch, choose the branch containing the files.
6. When deployment finishes, use the published link in **Settings → Pages**. A typical project address is `https://YOUR-USERNAME.github.io/puffin-post/`.

To update the game, commit the changed files to the same branch. If the page returns a 404, check that the publishing folder contains the lowercase `index.html` directly. If the page loads without the game, confirm that both JavaScript files and the stylesheet are in that same folder with the exact filenames above.

[GitHub's publishing source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## How it works

- `index.html` provides the portrait canvas, keyboard-accessible buttons, and a status region.
- `style.css` fits the canvas to the viewport, accounts for phone safe areas, and suppresses scroll gestures inside the game.
- `art.js` draws the sprites, signs, clouds, harbor, pipes, and score panels with canvas primitives. It caches the scenery and bird poses locally.
- `game.js` runs physics at 120 steps per simulated second, places the gaps, checks collisions, and synthesizes sounds with Web Audio. The opening narrows slightly and the pipes move faster as your score climbs.

The best score and mute setting use `localStorage` on the current browser and site. A local copy and a hosted copy can have different records. If storage is unavailable, you can keep playing and your record lasts for the current page session. Audio starts after a user gesture. The reduced-motion setting disables collision shake and particle effects.
