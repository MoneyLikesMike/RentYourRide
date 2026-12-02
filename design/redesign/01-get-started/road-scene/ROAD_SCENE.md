# Road scene: build `components/RoadScene.js` (React Native)

The signature animated landscape: sky, parallax hills, a road scrolling right-to-left, and a car that stays in place but looks like it's driving. Used on Welcome now, and later on Home, Request sent, Trip in progress and others.

**Source of truth:** `roadScene.web.js` (the exact code the design runs; see `drawWaves`, `drawSky`, `puff`, `drawCar`, `loop`). Match its maths, colours and speeds; don't eyeball it. Open `../screens/01-welcome.html` to see it live.

## Stack
- `npx expo install @shopify/react-native-skia react-native-reanimated` (add the Reanimated Babel plugin last in `babel.config.js`; rebuild the dev client / pods).
- One Skia `<Canvas>` (absolute, full width, given height). Time: Skia `useClock()` (ms). Build paths per frame in `useDerivedValue` worklets (sample x every 3–4 pt, as in `fillUnder`). Target 60 fps; keep everything on the UI thread.
- Pause when the screen isn't focused (`useIsFocused`) or the app is backgrounded. Reduce Motion: draw one still frame (t = 0) with no loop.

## Props
`top` (0–1, where the hills start), `carSize`, `carX` (default 0.42 on phones), `sunX`, `sunY`, `sunR`, `clear` ([x0, x1] fraction band where horizon clouds fade out behind centred text), `night` (bool), `speed` (default 1), `onHop`.
Welcome: `{ top: 0.5127, carSize: 64, sunX: 0.86, sunY: 0.28, clear: [0.1, 0.9] }`, canvas height 614 from the top of the screen. Night variant: `night: true` (follow `useColorScheme()`).

## Geometry (same as the web code)
```
top = h * o.top;  H = h - top;  U = clamp(w, 360, 760);  scroll = t * U * 0.11 * speed   // t in seconds
wave(x, b, a, k, ph, par):
  X = (x + scroll * par) / U * 2π * k + ph
  y = top + H*b + H*a * ( sin(X) + 0.45*sin(2.1X + 1.7) + 0.16*sin(3.4X + 0.4) )
fillUnder(colour, f): polygon from bottom-left, along f(x), to bottom-right
```
Draw back to front:

| # | Layer | Colour day → night | wave(b, a, k, ph, par) |
|---|---|---|---|
| 0 | Sky (sun/moon, clouds, stars) | see Sky | in the area above `top` |
| 1 | Far hills | `#DEF2F1` → `#1B3438` | 0.08, 0.12, 0.55, 0.0, 0.40 |
| 2 | Yellow ribbon | `#FBAF5D` (both) | 0.208, 0.10, 0.62, 4.0, 0.80 |
| 3 | Deep hills | `#2B7A78` → `#24403F` | 0.255, 0.10, 0.62, 4.0, 0.80 |
| 4 | Road edge | `#DEF2F1` → `#1B3438` | road(x) − max(3, rw·0.16) |
| 5 | Road | `#FEFFFF` → `#DEF2F1` | road(x) = wave(x, 0.46, 0.075, 0.5, 1.0, 1) |
| 6 | Centre dashes | `#3AAFA9` → `#FBAF5D` | along road(x)+rw/2; dash = max(10, rw·0.7), period 1.9·dash, offset `scroll % period`, width max(2, rw·0.09), round caps |
| 7 | Under-road ground | `#2B7A78` → `#24403F` | road(x) + rw, where rw = max(14, H·0.15) |
| 8 | Near hills | `#3AAFA9` → `#2B7A78` | 0.74, 0.07, 0.8, 3.0, 1.25 |
| 9 | Front hills | `#DEF2F1` → `#1B3438` | 0.92, 0.05, 0.66, 5.2, 1.45 |
| 10 | Car | fixed colours | see Car |

## Car (`drawCar`)
- Position x = w·carX, y = road(cx) + rw/2 + 2, rotated to the road slope `atan2(road(cx+8) − road(cx−8), 16)`, scale carSize/100, plus a gentle bounce `sin(t·5)·0.45`.
- Body polygon (in 100-unit space): `[-50,-9] [-51,-18] [-32,-23] [-14,-30] [12,-31] [38,-19] [50,-15] [52,-10] [50,-6] [-46,-6]`. Fill `#2B7A78`, lower part `#3AAFA9` (clipped), outline `#17252A` 2.6. Windows white. Headlight white triangle, tail-light `#FBAF5D`. Soft shadow ellipse (rgba(23,37,42,.16)) under it. Copy every shape from `drawCar`.
- Wheels at x −29 and 31, radius 10.5, spin angle = `scroll / (10.5·carSize/100)`, so they roll at road speed.
- **Tap to hop:** tapping anywhere on the scene starts a 0.55 s hop: `hop = −sin(ht/0.55·π)·carSize·0.22`, with a small nose-up tilt `−0.06·sin(…)`. Light haptic on tap (`expo-haptics`, impact light) if installed.
- (Web only: pointer parallax shifts each layer by `mouseX·46·par`. On phones, skip it or use a very subtle device-tilt version later.)

## Sky (`drawSky`, only when `top ≥ 20`)
- Sky height S = top. Sun/moon radius r = sunR ?? clamp(S·0.11, 13, 42) at (w·sunX, max(1.6r, S·sunY)).
- **Day:** soft radial glow `rgba(251,175,93,.38→0)` pulsing between 2.7r and ±0.25r (sin t·1.4); 12 short rays (`rgba(251,175,93,.55)`, alternating length 1.58r / 1.75r, from 1.32r) slowly rotating (t·0.18 rad); sun disc `#FBAF5D` with a white 28% highlight; a small cloud drifting back and forth in front of the sun's lower half.
- **Clouds** (`puff`): each cloud is **one solid shape**: a rounded base pill (3.3s wide, 0.95s high) plus three domes (r 0.62s, 0.9s, 0.68s). Vertical gradient `#FEFFFF` to `#E6F5F4` at the base, soft shadow (rgba(23,37,42,.10), blur 0.5s, y 0.12s). Horizon clouds sit just above the far hills and drift at 0.16× scroll; they fade out inside the `clear` band.
- **Night:** mint crescent moon `#DEF2F1` (disc with an offset circle cut out, 3 faint craters) with a soft mint glow; ~w·S/2400 twinkling stars (0.6–1.85 pt; every 11th one yellow; the largest get a tiny cross sparkle); a shooting star every 8 s. No clouds.

## Checklist
- Matches `../reference-png/01-welcome.png` and the live HTML side by side in day and night.
- 60 fps on an older iPhone, no frame drops when the screen mounts; zero work when unfocused.
- `accessible={false}`; Reduce Motion shows a still frame.
