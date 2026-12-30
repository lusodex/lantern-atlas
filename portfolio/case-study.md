# Lantern Atlas · Offline tabletop map editor

**Self-directed Windows project** · Desktop design and development · Rust, Tauri, SQLite, Svelte and TypeScript

[Watch the captioned walkthrough](lantern-atlas.mp4) · [Compare both views](index.html) · [Download the exported PNG](Bellwater.png)

## The table needs a clue

The party has found Old Light. Its lamp burns green at low tide. The game master also knows where a smuggling boat will land at midnight. Sharing a screenshot of the working map could give away the next session.

Lantern Atlas keeps those two audiences separate. A new pin starts hidden. The game master can write a public clue beside a private note, check the handout alongside the editor, then reveal the pin in one click. Players receive an image they can open or print without installing anything.

## A test a reviewer can repeat

1. Open [the editor capture](revealed.png). Look for Hidden Cove at lower left and the route in the private note.
2. Open [the Windows export](Bellwater.png). Find the numbered pin above the lighthouse, then read the clue in the legend.
3. Compare the two. The public image includes the underlying coastline, with no cove marker, route, private text or skipped number.

## What I built

I used Svelte and TypeScript for map interaction and preview, with Rust handling local storage, file selection and PNG encoding. Relative coordinates keep the pins anchored as the window changes size. SQLite transactions preserve the previous map when a write fails. The renderer builds a fresh image from the public map and a small set of revealed fields.

## Verification

Tested on Windows 10 Home Single Language 22H2, build 19045.6466, x64, with WebView2 159.0.4402.72. The per-user NSIS installation ran from a temporary folder. The test blocked external host resolution for its WebView2 process and set the webview offline before reloading the bundled editor. The host computer's network connection stayed available.

| Check | Observed result |
| --- | --- |
| Reveal Old Light | One marker and one public clue in the legend |
| Change private text, move Hidden Cove, close normally and reopen | Private edit, cove coordinates and lighthouse visibility persisted |
| Export at 1440 × 900 and again at 1280 × 760 after restarting | Both files were 5,490,963 bytes and identical byte for byte |
| Compare the native PNG with the player preview | Every decoded pixel matched |
| Inspect PNG structure and private test text | Only image header, image data and end chunks. Private test phrase absent |
| Exercise the browser editor at seven viewport sizes | Both starter pins were reachable from 360 × 780 through 1920 × 900 |

The [35-second clip](lantern-atlas.mp4) is edited from captures of the installed app with captions and a pointer added. The last shot opens the actual exported image in a separate Edge viewer. The [project guide](../README.md) includes the test commands, offline requirements and customization notes.

## Portfolio assets

[1000 × 750 cover](cover-1000x750.png) · [1280 × 769 cover](cover-1280x769.png) · [Editor](editor.png) · [Reveal in split view](compare.png) · [Player handout](Bellwater.png) · [Illustration credits](image-prompts.md)
