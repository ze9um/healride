# Heal Ride (힐라이드)

[한국어](README.md) | English

A browser game about riding a bicycle along Korean country roads. Nothing to install, no sign-up: [open the link](https://ze9um.github.io/healride/) and ride. The game speaks English and Korean.

There are no scores and no rankings. You pass through a forest, climb a winding road, come out among the fields, then follow the river to a village. There are three courses: the country road, 10 km a lap and about 20 minutes on autopilot, Uiam Lake in Chuncheon, 27 km and about 55 minutes, and the Soyang River, 18 km and about 36 minutes. Turn autopilot on if you only want the scenery, or pedal yourself if you feel like riding.

It was made so that, on days when you can't get out on a bike, you can still feel a little of what riding through the countryside is like.

### Ways to enjoy it

- Take one lap as a break from work
- Turn on autopilot, hide the buttons and leave it on a second screen
- Put on earphones and listen to the birds, the stream and the rain
- Change the season and time of day and ride the same road again
- Take the fork you haven't tried yet

Real roads are dangerous for bicycles in rain and snow. On those days, ride here instead.

### Feedback

Found something odd, or have an idea? Tell us with the [feedback form](https://github.com/ze9um/healride/issues/new?template=feedback-en.yml), also linked as "Feedback" on the start screen. You need a GitHub account, and everyone can read what you post.

### Inspiration

The idea came from the works shown in [this video](https://www.youtube.com/watch?v=ojaOmOIGShI) and the thought, "I'd like to ride a Korean country road like this." Three were especially helpful.

- **Storm Passage**: light and air you can feel, and the pull of switching between first and third person
- **Kudowa-Zdrój open world**: gentle terrain and the distances of a real road
- **swingverse**: checking every change automatically in a browser

No code or assets from these works were used.

### Who made it, and with what

Made by [ze9um](https://github.com/ze9um) (say "jigeum", Korean for "now") together with Claude Code, using Vite, Three.js (WebGL 2) and the Web Audio API.

The mountains around the country road come from real elevation data for Gurye, South Jeolla Province. Birdsong and wind are synthesized in code, with no recordings. The roads, buildings and shoreline of the Uiam Lake course are made from map data by [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (via Overture Maps, ODbL), and the roof colors from Copernicus Sentinel-2 satellite images. The code is under the [MIT License](LICENSE). Third-party assets keep their own licenses, listed in [licenses.txt](public/licenses.txt).

## Run it

```
npm install
npm run dev      # development server
npm run build    # static files in dist/
npm run verify   # headless Chromium checks (needs Playwright), results in verify_out/
```

## Controls

| Key | Action |
|---|---|
| ↑ / W, ↓ / S | Pedal, brake |
| ← / Q, → / D | Steer |
| A | Autopilot |
| C | First / third person |
| T | Time of day: morning, day, sunset, dusk, night |
| E | Season: spring, summer, autumn, winter |
| R | Weather: clear, cloudy, wind, rain (snow in winter) |
| G | Change rider |
| M | Mute |
| Space | Bike bell ("Bell" button on phones). Birds take off and villagers wave |
| Drag, or I J K L | Look around (turns back to the road a moment after you let go) |
| Click the center | Pause / resume |
| `F` or the top-right button | Full screen (shown only where the browser allows it) |
| Hold the center | Hide / show the buttons |
| Click the top of the screen | Frame rate and other performance info |
| V | Stereo view for AR glasses |

The language button is at the top left of the start screen. You can also add `?lang=en` or `?lang=ko` to the address.

## Stereo view for AR glasses

You can ride in stereo 3D with glasses that take a side-by-side picture (3840×1080), such as XREAL. Computers only.

1. Connect the glasses and set the display to **extend**, not mirror. Move the browser window to the glasses.
2. After you start, press `F` (full screen), then `V` (stereo view).
3. Switch the glasses to 3D mode. See the manual of your glasses for how.

**On a phone (experimental):** connect the glasses over USB-C, turn the phone sideways and tap **3D** at the top right. Glasses differ in how they stretch the phone screen, so there are two ratios: tap the top of the screen to go from 1 to 2 to off. On iPhone, use **Add to Home Screen** in Safari to open the game without the address bar.

Use `[` `]` to adjust depth, and `X` if near and far look reversed. If you feel dizzy, take the glasses off and rest.

## Courses

Choose one on the start screen.

### Country road

A 10 km figure-eight loop that crosses over itself in the middle. There are three side roads (Yetgogae-gil, an old mountain pass, 1.7 km; the Riverside Bike Path, 2.0 km; Garosu-gil, a tree-lined road, 1.8 km) and two return roads that change your direction. The eastern one sends you around the course backwards, and the western one turns you back.

When you ride yourself, keep right at a fork to take it. Autopilot rides the main loop on the first lap and the three side roads on the next, then takes a return road. Press `→` or tap the notice at the top before a fork to take it, and press `←` to cancel.

### Uiam Lake, Chuncheon

A 27 km course based on the real bike path around Uiam Lake. It starts in Hyeonam-ri and passes Uiam Dam, the Skywalk, Gongjicheon stream, the Soyang River Maiden statue, Soyang 2 Bridge, Sinmae Bridge and the Animation Museum before coming back. There are no forks.

Roads and buildings are placed from map data, and the road surface and railings follow riding videos. Walls, windows and individual trees differ from the real ones, and sharp corners are slightly eased. Please don't use it for navigation.

### Soyang River, Chuncheon

An 18 km loop, about 36 minutes on autopilot. It leaves the south end of Soyang 2 Bridge, follows the south levee upstream, crosses Witsaembat Bridge and comes back along the north levee, passing Soyang 1 and 3 Bridges, the pine grove, Sinbuk and the waterside decks below Udusan. The river is always on your left and there are no forks. Paving and railings follow ride videos section by section, but the points where they change may be tens of metres off.

## Visitor statistics

The public game page counts visits and ride starts with [GoatCounter](https://www.goatcounter.com). No cookies are used. To opt out, open the address once with `#nocount` at the end.

## Tokens used in development

<!-- tokens -->
Counted from the Claude Code session logs, subagents included (as of 2026-12-24). Updated automatically on every commit.

| | Phase | AI responses | Output | New input | Cache reads |
|---|---|---:|---:|---:|---:|
| 1 | First version: road, scenery, sound, automated checks | 38 | 0.18M | 0.39M | 7.41M |
| 2 | Handling, rider and bike, weather, distant mountains | 74 | 0.20M | 0.83M | 16.49M |
| 3 | Phone image quality, level of detail, first-person body, optimization | 84 | 0.14M | 0.62M | 20.11M |
| 4 | Four seasons, forks, railway, riverside bike path | 75 | 0.19M | 0.88M | 20.05M |
| 5 | Animals and people, on-screen controls, more optimization | 46 | 0.12M | 0.43M | 12.56M |
| 6 | Tuning on a real iPhone, trees, start screen | 73 | 0.15M | 0.86M | 19.92M |
| 7 | 10 km course, roadside ditches, Mugunghwa train, winter forest | 88 | 0.17M | 1.14M | 20.75M |
| 8 | Title logo | 52 | 0.06M | 0.29M | 14.60M |
| 9 | Full review, introduction, deployment | 42 | 0.04M | 0.31M | 10.32M |
| 10 | v0.5.0 First public release | 37 | 0.06M | 0.78M | 7.04M |
| 11 | v0.5.1  | 66 | 0.10M | 0.59M | 19.44M |
| 12 | v0.5.2  | 26 | 0.03M | 0.25M | 7.63M |
| 13 | v0.5.3  | 9 | 0.02M | 0.05M | 2.47M |
| 14 | v0.5.4  | 12 | 0.01M | 0.05M | 3.91M |
| 15 | v0.5.5  | 5 | 0.01M | 0.02M | 1.79M |
| 16 | v0.5.6  | 6 | 0.01M | 0.18M | 1.63M |
| 17 | v0.6.0  | 18 | 0.02M | 0.04M | 4.53M |
| 18 | v0.6.1  | 4 | 0.01M | 0.01M | 1.12M |
| 19 | v0.7.0  | 269 | 0.37M | 3.20M | 82.85M |
| 20 | v0.7.1  | 8 | 0.01M | 0.02M | 2.97M |
| 21 | v0.8.0  | 117 | 0.16M | 1.60M | 41.60M |
| 22 | Next version | 2 | 0.00M | 0.00M | 0.77M |
|  | **Total** | **1,151** | **2.03M** | **12.52M** | **319.96M** |
<!-- /tokens -->

Cache reads count earlier conversation and code being read again. The same content is counted on every response, so this is not the amount of new work.

See [CHANGELOG.md](CHANGELOG.md) for what changed in each version. The [development notes](DEVELOPMENT.md) are in Korean.
