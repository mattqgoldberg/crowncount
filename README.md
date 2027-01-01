<img src="assets/icon.svg" alt="" width="54" height="54">

# CrownCount

[Open the card scanner](https://mattqgoldberg.github.io/crowncount/)

CrownCount adds up the cards visible in a camera frame or photo. It works best with white Five Crowns cards. The camera, image analysis and edits run on your device. Saving a scan stores the date, ranks and wild setting in this browser. Photos stay in memory and never go into saved history.

## Scan a hand

1. Spread the cards face up on a plain surface. Leave space between cards and keep the printed ranks and suit symbols clear.
2. Choose **Open camera** or **Upload photo**. Fill the frame and aim straight down. In live mode, “Steady” means three consecutive readings agree. Capture the scan for a more detailed pass.
3. Check that the number of cards matches your hand. Tap a badge or a row for a close-up, then correct the rank or remove the reading. Use **Add card** for a missed card. Crop the image to exclude other hands.
4. Use **Wild rank** to select the round if needed. Save the result to revisit it in **History**.

## Values

| Card | Points |
| --- | ---: |
| 3 through 10 | Printed number |
| Jack | 11 |
| Queen | 12 |
| King | 13 |
| Joker | 50 |
| Optional wild rank | 20 |

The default is face values. The optional wild setting follows the [Five Crowns scoring rules](https://www.playmonster.com/wp-content/uploads/2019/09/5Crowns_RULES.pdf). Every detected card contributes to the total. For scoring a round, set aside completed runs and books before you scan. Ace and two are available for other decks at 1 and 2 points. This is an independent utility.

## Recognition and limits

The scanner finds printed ranks beside suit symbols, estimates the direction of each corner, compares character shapes with locally generated templates and groups matching corners. It also looks for the vertical letters in Joker. Live scanning uses a reduced frame. A captured image gets additional ink thresholds and a comparison at two resolutions in a Web Worker.

Amber outlines indicate uncertain readings. A warning also appears for small cards or inconsistent scans. Even an unmarked hand can contain an error. Glare, shadows, different typefaces, motion, severe angles and partially covered corners can cause missing or duplicate cards. The sample uses original illustrations and runs through the same detector.

## Development

Use a recent Node.js release and Chrome. The camera requires localhost or HTTPS.

```sh
npm ci
npm run dev
npm test
npm run test:ui
npm run build
```

The production build is a standalone HTML file in `dist`, with the worker, fonts, templates and sample embedded. The UI test runs a simulated camera stream through the browser, including capture, camera denial, corrections, round scoring, history, cropping and zoom. Set `PORTABLE=1` to test a built file or set `SITE_URL` to test the hosted app.

### Check recognition

- `npm run benchmark -- 300 3000` runs 300 synthetic six-card hands starting at scene 3000. It measures exact totals and full rank matches while varying rotation, fonts, colors, brightness, blur, compression and resolution. Results depend on locally installed fonts. Generated hands cannot establish real-world accuracy.
- To check actual photos, keep them in a local folder and make a JSON file mapping each filename to its known total, for example `{"hand.jpg": 57}`. Run `node tests/photos.mjs .local/photos .local/totals.json` after building. The runner uses the packaged app in Chrome and reports exact totals and review flags. The `.local` folder is ignored by Git.
- `npm run sample` draws the sample hand. `npm run templates` regenerates the character features from geometric strokes and common fonts. Both assets are checked in so users need no special fonts.

### Publish

`npm run deploy` builds the app and publishes the contents of `dist` to the `gh-pages` branch. GitHub Pages serves that branch from the root.
