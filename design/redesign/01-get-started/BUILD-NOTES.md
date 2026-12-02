# Welcome — build notes

Built from `road-scene/roadScene.web.js`, `screens/01-welcome.html`, `reference-png/01-welcome.png`, and the Night mode note in `SPEC.md`. Where `ROAD_SCENE.md` and `roadScene.web.js` differ, the web file was followed (closed cloud sub-paths, crescent via an even-odd clip).

## Temporary, on purpose

- **Sign-up order** is Create account (or the Agree-to-terms sheet) → Verify phone → Home. There is no notification step.
- **Terms are saved** with `POST /v1/auth/accept-terms` after Apple or Google, and with `acceptedTerms: true` on email sign-up. Cancel still signs out. Signing in again shows the sheet until the server has a terms timestamp. Existing accounts are backfilled once so they are not asked again.
- **Verify phone** is the new screen. A restart while phone verification is unfinished opens that screen with Log out and no back button. Contact information uses the same screen and returns there. "Call me instead" only shows when a voice number is configured on the server.
- **"Just looking? Explore rides first"** opens Home with no account. Search and listing pages stay open. Reserve, favourite, message, list your ride, and the Trips, Messages, and Profile tabs open the Create an account sheet. The thing they tapped is remembered until they finish sign-up or log in, then the app returns them to it. Closing the sheet or signing out forgets it. It is not kept after the app restarts.
- **Forgot password** now follows screens 5–9: send a link, check your email, set a new password, expired link, and password changed. The old screens are replaced. Open Mail only shows when the phone can open the Mail app.

## Could not match exactly

- **Hop haptic** is skipped. `expo-haptics` is not installed.
- **Mouse parallax** is skipped. The web scene shifts the sky and hills with the pointer; a phone has no pointer. Tap-to-hop, the wave motion, and Reduce Motion (still frame at t = 0) are in.
- **Bottom padding** is `max(30, safe area)` instead of a flat 30. A flat 30 sits under the home indicator on this phone and would cover "Explore rides first".
- **Button labels** use the kit button type (Nunito 800, 17pt). The HTML mock draws those labels at 16pt. Apple, Google, and email otherwise use the kit variants (`dark`, `outline`, `primary`), so night mode flips Apple to white on its own and Google stays an outline on `surface`.
- **Cloud shadow** is the puff's own soft fill. The web canvas also blurs a shadow 12% of the cloud size below the shape. The silhouette matches (rounded base plus three separate domes, no gaps).
- **Shooting star** is a short white stroke. The web one fades along its length with a gradient.
- The scene **pauses** when Welcome is not focused or the app is in the background, so it does not keep drawing off screen.
