import { SvgXml } from 'react-native-svg';

/**
 * Final frame of illustrations/host-cancelled.html.
 * Orange glow, the ride card, and the orange ! badge. The second car is the swap that stays hidden.
 */
const XML = `<svg viewBox="0 0 280 200" width="280" height="200">
  <g transform="translate(60 20)">
    <defs>
      <radialGradient id="hcg2" cx="50%" cy="40%" r="62%">
        <stop offset="0" stop-color="#FEFFFF"/>
        <stop offset=".72" stop-color="#FCE4C6"/>
        <stop offset="1" stop-color="#FCE4C6"/>
      </radialGradient>
    </defs>
    <circle cx="80" cy="80" r="74" fill="#FCE4C6" opacity=".55"/>
    <circle cx="80" cy="80" r="70" fill="url(#hcg2)"/>
    <circle cx="80" cy="80" r="70" fill="none" stroke="#E59A45" stroke-opacity=".10" stroke-width="1"/>
    <circle cx="80" cy="80" r="77" fill="none" stroke="#E59A45" stroke-opacity=".28" stroke-width="1.6" stroke-dasharray="1.5 8" stroke-linecap="round"/>
    <g transform="translate(22 50)"><path d="M0-6C.8-1.6 1.6-.8 6 0 1.6.8.8 1.6 0 6-.8 1.6-1.6.8-6 0-1.6-.8-.8-1.6 0-6Z" fill="#FBAF5D"/></g>
    <g transform="translate(138 40) scale(0.7)"><path d="M0-6C.8-1.6 1.6-.8 6 0 1.6.8.8 1.6 0 6-.8 1.6-1.6.8-6 0-1.6-.8-.8-1.6 0-6Z" fill="#E59A45"/></g>
    <g transform="translate(142 96) scale(0.55)"><path d="M0-6C.8-1.6 1.6-.8 6 0 1.6.8.8 1.6 0 6-.8 1.6-1.6.8-6 0-1.6-.8-.8-1.6 0-6Z" fill="#FBAF5D"/></g>
    <g transform="translate(28 118) scale(0.5)"><path d="M0-6C.8-1.6 1.6-.8 6 0 1.6.8.8 1.6 0 6-.8 1.6-1.6.8-6 0-1.6-.8-.8-1.6 0-6Z" fill="#E59A45"/></g>
    <ellipse cx="80" cy="128" rx="30" ry="4.5" fill="#17252A" opacity=".1"/>
    <g>
      <rect x="38" y="52" width="84" height="64" rx="14" fill="#FEFFFF"/>
      <rect x="44" y="58" width="72" height="40" rx="10" fill="#DEF2F1"/>
      <g transform="translate(80 92) scale(0.62)">
        <path d="M-40 -6 C-41 -13 -38 -16 -30 -18 L-17 -21 C-11 -27 -3 -30 8 -30 C19 -30 26 -24 31 -18 L38 -16 C42 -15 43 -11 42 -6 Z" fill="#3AAFA9"/>
        <path d="M-13 -20 C-8 -25 -2 -27 6 -27 L6 -19 Z" fill="#DEF2F1"/>
        <path d="M10 -27 C18 -27 22 -24 26 -19 L10 -19 Z" fill="#DEF2F1"/>
        <rect x="-40" y="-9" width="82" height="4" rx="2" fill="#17252A" opacity=".12"/>
        <circle cx="-24" cy="-5" r="8" fill="#17252A"/>
        <circle cx="-24" cy="-5" r="3.2" fill="#FEFFFF"/>
        <circle cx="25" cy="-5" r="8" fill="#17252A"/>
        <circle cx="25" cy="-5" r="3.2" fill="#FEFFFF"/>
        <rect x="36" y="-15" width="5" height="3" rx="1.5" fill="#FBAF5D"/>
      </g>
      <rect x="46" y="104" width="30" height="5" rx="2.5" fill="#17252A" opacity=".7"/>
      <rect x="96" y="103" width="18" height="7" rx="3.5" fill="#3AAFA9"/>
    </g>
    <g transform="translate(112 112)">
      <circle cx="0" cy="0" r="17" fill="#FBAF5D" stroke="#FEFFFF" stroke-width="4"/>
      <path d="M0-7v8" stroke="#17252A" stroke-width="3.6" stroke-linecap="round"/>
      <circle cx="0" cy="6.5" r="2.1" fill="#17252A"/>
    </g>
  </g>
</svg>`;

export default function HostCancelledArt() {
  return <SvgXml xml={XML} width={310} height={221} />;
}
