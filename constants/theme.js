/**
 * Rent Your Ride — redesign theme tokens (light + dark)
 *
 * Source of truth for every redesigned screen. Copy to `constants/theme.js` and import from there.
 * Never hard-code a colour, font, radius or size in a redesigned screen — use these tokens.
 * Values match the design canvas ("Rent Your Ride — Redesign Concepts") exactly.
 */
import { useColorScheme } from 'react-native';

// ---- Brand palette (from the RYR Colour Palette sheet) ----
export const palette = {
  nightRoad: '#17252A', // main dark / text
  deepTeal: '#2B7A78',
  teal: '#3AAFA9', // primary: buttons, links, focus
  mint: '#DEF2F1',
  white: '#FEFFFF',
  yellow: '#FBAF5D', // highlight ONLY: underlines, small badges, small illustration touches. Never buttons.
  error: '#C2412D', // errors + destructive actions only
};

// ---- Semantic colours ----
export const light = {
  background: palette.white,
  surface: palette.white, // cards, sheets
  surface2: '#F4F6F6', // neutral chips (cancelled, declined)
  fill: '#EEF8F8', // input fields, secondary buttons, icon-button circles
  tinted: palette.mint, // mint cards: explanations, earn line, icon tiles, verified badges
  text: palette.nightRoad,
  textSecondary: '#687175', // subtitles, field labels, helper text
  textTertiary: '#969D9F', // placeholders, chevrons, disabled
  textMuted: '#455155', // body copy on white where #687175 is too light
  separator: '#E2E5E5', // hairlines, outline-button borders, code-box borders
  primary: palette.teal,
  onPrimary: palette.white,
  link: palette.teal,
  focus: palette.teal, // 2px field border when focused
  success: palette.deepTeal, // inline success text/ticks (e.g. password checks)
  error: palette.error,
  errorTint: '#FCE9E5',
  warningTint: '#FDEFDF',
  lateBg: '#FFF1E6', // late-return card (design/redesign/09-return-states)
  lateBorder: '#F7C9A6',
  lateInk: '#C2410C', // late kicker + warning icon
  returnCard: palette.nightRoad, // "Return by" card
  onReturnCard: palette.white,
  onReturnCardMuted: '#C9DCDB',
  dark: palette.nightRoad, // "Continue with Apple" button
  onDark: palette.white,
  heroBackground: palette.teal, // Welcome
  heroText: palette.white,
  heroTextSecondary: '#EEF8F8',
  scrim: 'rgba(23,37,42,0.45)', // behind sheets
  checkboxBorder: '#C4C8CA', // unticked terms box
};

export const dark = {
  background: palette.nightRoad,
  surface: '#1B3438',
  surface2: '#24383A',
  fill: '#24403F',
  tinted: '#20484A', // teal at 16% over the dark surface
  text: palette.white,
  textSecondary: '#A9C4C3',
  textTertiary: '#7E9A99',
  textMuted: '#C9DCDB',
  separator: '#2E4B4D',
  primary: palette.teal, // teal buttons unchanged at night
  onPrimary: palette.white,
  link: '#5CC4BE',
  focus: palette.teal,
  success: '#5CC4BE',
  error: '#E06A55',
  errorTint: '#3A2622',
  warningTint: '#3A3022',
  lateBg: '#3A2A1E',
  lateBorder: '#6B4426',
  lateInk: '#FDBA74',
  returnCard: '#1B3438',
  onReturnCard: palette.white,
  onReturnCardMuted: '#C9DCDB',
  dark: palette.white, // Apple button flips to white at night
  onDark: palette.nightRoad,
  heroBackground: '#1B3438',
  heroText: palette.white,
  heroTextSecondary: '#C9DCDB',
  scrim: 'rgba(0,0,0,0.55)',
  checkboxBorder: '#3A5554',
};

/** Follows the device light/dark setting. */
export function useThemeColors() {
  return useColorScheme() === 'dark' ? dark : light;
}

// ---- Typography ----
// Load in App.js with useFonts: CarterOne_400Regular (@expo-google-fonts/carter-one),
// Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold (@expo-google-fonts/nunito).
export const fonts = {
  display: 'CarterOne_400Regular', // main screen titles and prices ONLY, never below 16pt
  regular: 'Nunito_400Regular',
  semibold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  heavy: 'Nunito_800ExtraBold', // buttons, links, labels
};

export const type = {
  heroTitle: { fontFamily: fonts.display, fontSize: 31, lineHeight: 44 }, // Welcome — Carter One needs room
  screenTitle: { fontFamily: fonts.display, fontSize: 30, lineHeight: 42 }, // Log in ("Welcome back")
  screenTitleCompact: { fontFamily: fonts.display, fontSize: 28, lineHeight: 40 }, // forms, results
  sheetTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 34 }, // terms sheet ("One last thing")
  subtitle: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  fieldLabel: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
  fieldValue: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22 },
  helper: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  button: { fontFamily: fonts.heavy, fontSize: 17, lineHeight: 24 },
  buttonSmall: { fontFamily: fonts.heavy, fontSize: 16, lineHeight: 22 },
  link: { fontFamily: fonts.heavy, fontSize: 15, lineHeight: 20 },
  linkSmall: { fontFamily: fonts.heavy, fontSize: 13, lineHeight: 18 },
  codeDigit: { fontFamily: fonts.heavy, fontSize: 24, lineHeight: 30 },
};

// ---- Shape & spacing ----
export const radius = {
  button: 999, // EVERY button and chip is a full capsule (app and website)
  field: 18,
  codeBox: 14,
  card: 24,
  sheet: 28, // top corners of sheets / Welcome bottom panel
  circle: 999,
};

export const size = {
  buttonHeight: 56,
  fieldMinHeight: 62, // label sits INSIDE the field, above the value
  phoneFieldHeight: 54,
  codeBoxHeight: 58,
  iconButton: 40, // round back / close buttons (fill colour background)
  navTop: 54, // top of the nav row (below the status bar on a 390×844 screen)
  contentTop: 110, // top of the title block on form screens
};

export const spacing = {
  screen: 20, // left/right padding on form screens
  welcomePanel: 22,
  sectionGap: 22, // between title block and fields
  fieldGap: 14,
  buttonGap: 10,
  bottomInset: 34, // bottom padding of the button area (home-indicator safe)
};

export const shadow = {
  card: { shadowColor: '#17252A', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 3 },
  pill: { shadowColor: '#17252A', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  panel: { shadowColor: '#17252A', shadowOpacity: 0.12, shadowRadius: 15, shadowOffset: { width: 0, height: -10 }, elevation: 8 },
};

// ---- Motion ----
export const motion = {
  // Entrance: each block rises 18pt and fades in; stagger 80ms per block (title, subtitle, fields, buttons)
  rise: { distance: 18, duration: 700, easing: [0.2, 0.8, 0.2, 1], stagger: 80 },
  press: { scale: 0.97, duration: 150 }, // every button
  stateIllustration: { popDuration: 750, badgeDelay: 650 }, // see 01-get-started/illustrations
  // Respect Reduce Motion (AccessibilityInfo.isReduceMotionEnabled): show final frames, no loops.
};

export default { palette, light, dark, fonts, type, radius, size, spacing, shadow, motion, useThemeColors };
