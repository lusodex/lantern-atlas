# Lantern Atlas

An offline Windows map editor for tabletop game masters. Prepare private notes on Bellwater, reveal a discovery and send the group a numbered PNG handout.

[Watch the 35-second walkthrough](https://lusodex.github.io/lantern-atlas/portfolio/lantern-atlas.mp4) · [Download the player map](portfolio/Bellwater.png) · [Read the case study](portfolio/case-study.md)

![The editor and the handout after Old Light is revealed](portfolio/compare.png)

## Try the demo

**Have the standalone demo?** Open `Lantern-Atlas.html` in a browser. It includes the captioned walkthrough, a downloadable player map, a side-by-side comparison, and an interactive editor that saves changes in your browser. The file works offline.

**Starting from GitHub?** Download or clone the repository and open [portfolio/index.html](portfolio/index.html) from the local copy. The preview includes the walkthrough and an actual Windows export. Keep its media files beside the page.

### Build the standalone demo

Use Node.js 24 and run these commands from the repository root. Reviewers who receive the finished HTML only need a browser.

```powershell
npm.cmd ci
npm.cmd run share
```

Open or share the generated `release/Lantern-Atlas.html`. Git ignores `release/`. Run `npm.cmd run test:share` to verify the standalone file offline in Edge.

The walkthrough and comparison show the game master's notes for the sample map. Share only the exported PNG with players.

1. In the app, start with **Old Light** selected. Both locations are hidden. Choose **Compare views** beside **Player preview** to see the editor and public map together.
2. Select **Reveal to players**. The handout gains pin 1 and “The lamp burns green at low tide.” Hidden Cove and the private route stay in the editor.
3. Choose **Export PNG**. In the editor, change the private note and drag the cove elsewhere. Export again. The two handouts should be identical.
4. Use **Add pin** and click the map to create a hidden location. Rename it with the pencil. The three-dot menu changes its symbol or deletes it. Use **Bellwater → Restore sample map** to start over.

## Run on Windows

The per-user x64 installer expects Microsoft Edge WebView2 Runtime to be installed already. The app includes the map and fonts. No server, network connection or account is needed at play time. This is an unsigned portfolio build.

For development, use Node.js 24, stable Rust with the MSVC toolchain, Visual Studio C++ Build Tools, the Windows SDK and WebView2. Run these commands from the repository root in PowerShell.

```powershell
npm.cmd ci
npm.cmd run desktop
```

`npm.cmd run package` builds the frontend and the NSIS installer under `src-tauri/target/release/bundle/nsis/`. Dependency setup and the first installer build may need internet access. The standalone executable is `src-tauri/target/release/lantern-atlas.exe`. Both are local build outputs under the ignored `src-tauri/target/` directory.

`npm.cmd run dev` runs a browser version at [localhost on port 1420](http://localhost:1420). Its local browser storage and download flow are separate from the desktop database. Use `npm.cmd run build` and `npm.cmd run preview` to try the built web app.

## Controls and storage

| Action | Shortcut |
| --- | --- |
| Select or pan | V or H |
| Add a pin at the center | P, then Enter |
| Nudge a focused pin or pan a focused map | Arrow keys, with Shift for larger steps |
| Zoom | + or − |
| Undo or redo | Ctrl+Z or Ctrl+Y |
| Cancel placement or close a menu | Esc |
| Show shortcuts | ? |

Rust saves edits in SQLite at `%LOCALAPPDATA%\app.lanternatlas.desktop\bellwater.sqlite3`. Close the app before copying this file for a backup. The `--demo` switch uses a separate `demo.sqlite3` in that directory. Resetting the sample changes only the active map. Undo history lasts until the window closes.

A private note is excluded from handouts. It is readable to anyone with access to the local editor or database. This demo has one built-in map. It does not include map import, multiplayer, combat rules or cloud sync.

## How the handout works

- [atlas.ts](src/lib/atlas.ts) keeps coordinates as fractions of the base map. It filters out hidden pins before numbering and copies only the name, caption, position and public number.
- [handout.ts](src/lib/handout.ts) draws the public map on a fresh 1,800-pixel-wide canvas. It wraps the numbered legend below it. Editor zoom, selection, grid and private artwork never enter that canvas. Very long handouts are limited to 16,000 pixels in height.
- [export.rs](src-tauri/src/export.rs) takes the RGBA pixels, opens the Windows Save dialog and encodes a PNG without text metadata. A temporary file is written in the destination folder before the final save.
- [store.rs](src-tauri/src/store.rs) updates the marker list and its revision in a transaction. A stale second window gets a conflict instead of silently overwriting more recent changes.

## Checks

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run test:rust
npm.cmd run test:browser
```

The browser suite uses installed Edge by default. Set `ATLAS_BROWSER` to another Playwright Chromium channel if needed. It checks the actual PNG pixels, privacy, storage, pin controls, keyboard editing, and seven viewport sizes.

For the optional Windows capture test, build the release first, then run `node tests/windows.mjs` and `npm.cmd run portfolio`. Set `ATLAS_EXE` to the installed executable to test the installer build. The test resets the separate demo database, opens and closes the app twice, and drives its Windows file dialog. It expects the default save location to be Documents and refuses to replace an existing `Bellwater.png`. It moves verified new samples into `.cache/`, which Git ignores. The reference PNG check is specific to the recorded Windows rendering environment. The last command regenerates the MP4, covers and screenshots from the captures.

## Handover

Change [the seed pins](src/lib/atlas.ts), [map and scene art](src/assets/) and [handout typography](src/lib/handout.ts) to adapt the demo. Use a 3:2 public map with no secret labels. Adjust the starter coordinates when changing the illustration. Restore the sample after changing seed data.

The map and two scene illustrations were generated for this fictional project with OpenAI ImageGen. [Artwork and prompts](portfolio/image-prompts.md)
