# Section 3 scenes — same family as p10_art (mint stage, dotted orbit, sparkles, brand-filled shapes, finished frame = still).
import math
from p10_art import TEAL, DEEP, MINT, WH, Y, INK, GROUP, _stage, _spark

S3_CSS = (
 # ---- trip complete: car drives in along the route and parks in the bay, keys fly to the host, check pops, confetti once
 ".tc-route{stroke-dasharray:300;stroke-dashoffset:0;animation:tcRoute 1.3s cubic-bezier(.65,0,.35,1) .3s both}"
 "@keyframes tcRoute{from{stroke-dashoffset:300}to{stroke-dashoffset:0}}"
 ".tc-bay{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) .2s both}"
 ".tc-drive{animation:tcDrive 1.3s cubic-bezier(.2,.75,.25,1) .45s both}"
 "@keyframes tcDrive{0%{opacity:0;transform:translateX(-130px)}12%{opacity:1}84%{transform:translateX(3px)}100%{opacity:1;transform:none}}"
 ".tc-wheel{animation:tcWheel 1.3s cubic-bezier(.2,.75,.25,1) .45s both}"
 "@keyframes tcWheel{from{transform:rotate(-1000deg)}to{transform:rotate(0)}}"
 ".tc-body{animation:tcSettle .5s ease-out 1.75s both}"
 "@keyframes tcSettle{0%{transform:none}40%{transform:translateY(1.6px) rotate(-.8deg)}100%{transform:none}}"
 ".tc-brake{opacity:0;animation:tcBrake .9s ease 1.55s both}"
 "@keyframes tcBrake{0%{opacity:0}20%,60%{opacity:1}100%{opacity:0}}"
 ".tc-key{position:absolute;left:0;top:0;width:24px;height:24px;margin:-12px 0 0 -12px;opacity:0;offset-rotate:0deg;animation:tcKey 1s cubic-bezier(.45,.05,.35,1) 2.05s both}"
 "@keyframes tcKey{0%{offset-distance:0%;opacity:0;transform:scale(.6)}15%{opacity:1;transform:scale(1)}85%{offset-distance:100%;opacity:1}100%{offset-distance:100%;opacity:0}}"
 ".tc-host{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) .35s both}"
 ".tc-bump{animation:tcBump .5s cubic-bezier(.34,1.56,.64,1) 2.95s both}"
 "@keyframes tcBump{0%,100%{transform:scale(1)}45%{transform:scale(1.12)}}"
 ".tc-badge{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 3.05s both}"
 ".tc-tick{stroke-dasharray:24;stroke-dashoffset:0;animation:tcTick .4s cubic-bezier(.65,0,.35,1) 3.35s both}"
 "@keyframes tcTick{from{stroke-dashoffset:24}to{stroke-dashoffset:0}}"
 ".tc-chip{animation:tcChip .6s cubic-bezier(.34,1.56,.64,1) 1.5s both}"
 "@keyframes tcChip{0%{opacity:0;transform:translateY(6px) scale(.7)}100%{opacity:1;transform:none}}"
 ".tc-cf{opacity:0;animation:ibCf 2.2s cubic-bezier(.2,.6,.4,1) 3.05s both}"
 ".tc-lamp{animation:ibLamp 2.8s ease-in-out 3.4s infinite}"
 # ---- trip started: keys swing, headlights flash twice (unlocked), then the road scrolls under the idling car
 ".ts-car{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".ts-keys{animation:tsSwing 2.4s ease-in-out .6s infinite;transform-origin:50% 0 !important}"
 "@keyframes tsSwing{0%,100%{transform:rotate(14deg)}50%{transform:rotate(-14deg)}}"
 ".ts-flash{opacity:0;animation:tsFlash 1.2s ease .8s 1 both}"
 "@keyframes tsFlash{0%,100%{opacity:0}15%,35%{opacity:1}25%{opacity:.2}55%,75%{opacity:1}65%{opacity:.2}}"
 ".ts-road{animation:tsRoad .9s linear 2s infinite}"
 "@keyframes tsRoad{from{stroke-dashoffset:0}to{stroke-dashoffset:-38}}"
 ".ts-wheel{animation:tsWheel .6s linear 2s infinite}"
 "@keyframes tsWheel{to{transform:rotate(360deg)}}"
 ".ts-bob{animation:tsBob .5s ease-in-out 2s infinite}"
 "@keyframes tsBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.2px)}}"
 ".ts-badge{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 1.6s both}"
 ".ts-ripple{opacity:0;animation:tsRipple 1.2s ease-out .8s 2 both}"
 "@keyframes tsRipple{0%{opacity:.6;transform:scale(.6)}100%{opacity:0;transform:scale(1.8)}}"
 # ---- extension requested: the return day flips to the next one, a plane takes the request to the host, a clock waits (5 s loop)
 ".xr-cal{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".xr-old{animation:xrOld 5s ease .6s infinite}"
 "@keyframes xrOld{0%,12%{opacity:1;transform:none}22%,90%{opacity:0;transform:translateY(-14px)}100%{opacity:1;transform:none}}"
 ".xr-new{animation:xrNew 5s cubic-bezier(.34,1.56,.64,1) .6s infinite}"
 "@keyframes xrNew{0%,14%{opacity:0;transform:translateY(14px)}26%,90%{opacity:1;transform:none}100%{opacity:0;transform:translateY(14px)}}"
 ".xr-plus{animation:xrPlus 5s cubic-bezier(.34,1.56,.64,1) .6s infinite}"
 "@keyframes xrPlus{0%,16%{opacity:0;transform:scale(.4)}26%,90%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.4)}}"
 ".xr-plane{position:absolute;left:0;top:0;width:24px;height:24px;margin:-12px 0 0 -12px;opacity:0;offset-rotate:auto 0deg;animation:xrFly 5s cubic-bezier(.45,.05,.35,1) .6s infinite}"
 "@keyframes xrFly{0%,30%{offset-distance:0%;opacity:0}34%{opacity:1}58%{offset-distance:100%;opacity:1}62%,100%{offset-distance:100%;opacity:0}}"
 ".xr-trail{stroke-dasharray:2 7;animation:xrTrail 5s linear .6s infinite}"
 "@keyframes xrTrail{0%,30%{opacity:.15}36%,60%{opacity:.55}70%,100%{opacity:.15}}"
 ".xr-host{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) .2s both}"
 ".xr-clock{animation:xrClock 5s cubic-bezier(.34,1.56,.64,1) .6s infinite}"
 "@keyframes xrClock{0%,58%{opacity:0;transform:scale(.3)}66%,94%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1)}}"
 ".xr-hand{animation:xrHand 1.6s linear infinite;transform-origin:0 0 !important}"
 "@keyframes xrHand{to{transform:rotate(360deg)}}"
 # ---- host: trip closed — coins drop into the wallet one by one, the amount chip pops, check (4.6 s loop)
 ".hc-wallet{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".hc-coin{opacity:0;animation:hcCoin 4.6s cubic-bezier(.5,0,.75,0) infinite}"
 "@keyframes hcCoin{0%{opacity:0;transform:translateY(-46px)}6%{opacity:1}22%{opacity:1;transform:translateY(0)}26%,100%{opacity:0;transform:translateY(4px)}}"
 ".hc-gulp{animation:hcGulp 4.6s ease infinite}"
 "@keyframes hcGulp{0%,20%,30%,42%,52%,64%,100%{transform:scale(1)}24%,46%,68%{transform:scale(1.05)}}"
 ".hc-chip{animation:tcChip .6s cubic-bezier(.34,1.56,.64,1) 1.2s both}"
 ".hc-badge{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) .5s both}"
 "@media (prefers-reduced-motion: reduce){.cf .tc-key,.cf .tc-cf,.cf .tc-brake,.cf .ts-flash,.cf .ts-ripple,.cf .xr-plane,.cf .hc-coin{display:none}}"
)

def _wrap(svg_inner, w, h, size, extra=''):
    sc = size / w
    return (f'<div class="cf" aria-hidden="true" style="width: {size}px; height: {h*sc:.0f}px"><div style="position: absolute; left: 0; top: 0; width: {w}px; height: {h}px; transform: scale({sc:.4f}); transform-origin: 0 0">'
            f'<svg viewBox="0 0 {w} {h}" width="{w}" height="{h}">{svg_inner}</svg>{extra}</div></div>')

def _car(x, y, s, cls_body='', wheel_cls='', lamp_cls='', front=True):
    wheel = lambda wx: (f'<g transform="translate({wx} -5)"><circle r="9" fill="{INK}"/><g class="{wheel_cls}"><circle r="4.2" fill="{WH}"/>'
                        f'<path d="M0-4.2V4.2M-4.2 0H4.2" stroke="{INK}" stroke-width="1.2"/></g></g>')
    return (f'<g transform="translate({x} {y}) scale({s})"><g class="{cls_body}">'
            f'<path d="M-40 -6 C-41 -13 -38 -16 -30 -18 L-17 -21 C-11 -27 -3 -30 8 -30 C19 -30 26 -24 31 -18 L38 -16 C42 -15 43 -11 42 -6 Z" fill="{TEAL}"/>'
            f'<path d="M-40 -6 C-41 -10 -40 -12 -36 -13 L42 -13 C43 -10 43 -8 42 -6Z" fill="{DEEP}" opacity=".35"/>'
            f'<path d="M-13 -20 C-8 -25 -2 -27 6 -27 L6 -19 Z" fill="{MINT}"/><path d="M10 -27 C18 -27 22 -24 26 -19 L10 -19 Z" fill="{MINT}"/>'
            f'<rect x="36" y="-15" width="5" height="3" rx="1.5" fill="{Y}"/><ellipse class="{lamp_cls}" cx="48" cy="-13.5" rx="8" ry="3" fill="{Y}" opacity=".35"/>'
            f'<rect class="tc-brake" x="-41" y="-15" width="4" height="4" rx="1.5" fill="#E8553B"/>'
            f'</g>{wheel(-24)}{wheel(25)}</g>')

def _host(cx, cy, uid, cls='', bump=''):
    return (f'<g class="{cls}"><g class="{bump}"><g filter="url(#{uid}s)"><circle cx="{cx}" cy="{cy}" r="22" fill="{WH}"/></g><circle cx="{cx}" cy="{cy}" r="18" fill="{MINT}"/>'
            f'<circle cx="{cx}" cy="{cy-5}" r="6.2" fill="{DEEP}"/><path d="M{cx-11} {cy+12} c1.5-7 6-10 11-10 s9.5 3 11 10 a18 18 0 0 1 -22 0Z" fill="{DEEP}"/></g></g>')

KEY = (f'<svg viewBox="0 0 24 24" width="24" height="24"><circle cx="8" cy="12" r="6" fill="{Y}" stroke="{INK}" stroke-width="1.4"/><circle cx="8" cy="12" r="2" fill="{WH}"/>'
       f'<path d="M13.5 12h8.5M19 12v3.2M16.5 12v2.4" stroke="{INK}" stroke-width="2" stroke-linecap="round"/></svg>')

def _confetti(cx, cy, cls, t0):
    cols = [Y, TEAL, DEEP, Y, TEAL, Y, DEEP, TEAL, Y, MINT, TEAL, Y, DEEP, Y, TEAL, Y]
    out, n = '', len(cols)
    for i, c in enumerate(cols):
        a = -168 + i * (156 / (n - 1)); d = 56 + (i * 37 % 4) * 12
        dx, dy = d * math.cos(math.radians(a)), d * math.sin(math.radians(a))
        k = i % 3
        shape = (f'<rect x="-3" y="-5" width="6" height="10" rx="1.6" fill="{c}"/>' if k == 0 else f'<circle r="3.6" fill="{c}"/>' if k == 1 else
                 f'<path d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" fill="{c}"/>')
        out += f'<g transform="translate({cx} {cy})"><g class="{cls}" style="--dx:{dx:.0f}px;--dy:{dy:.0f}px;--r:{(i*97)%420-210}deg;animation-delay:{t0+(i%5)*.05:.2f}s">{shape}</g></g>'
    return out

def trip_complete(size=280, uid='tc', km='438 km'):
    w, h = 280, 200
    route = (f'<path class="tc-route" d="M28 150 C 60 100, 96 150, 128 118 S 186 96, 200 128" fill="none" stroke="{TEAL}" stroke-opacity=".35" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 0"/>'
             f'<circle cx="28" cy="150" r="5" fill="{WH}" stroke="{TEAL}" stroke-width="2.5"/>')
    bay = (f'<g class="tc-bay"><rect x="150" y="128" width="104" height="48" rx="10" fill="{WH}" opacity=".7"/>'
           f'<rect x="150" y="128" width="104" height="48" rx="10" fill="none" stroke="{TEAL}" stroke-width="2.2" stroke-dasharray="6 5"/>'
           f'<g transform="translate(240 118)"><path d="M0 14s-10-8.5-10-16a10 10 0 0 1 20 0c0 7.5-10 16-10 16z" fill="{TEAL}"/><circle cy="-2" r="3.6" fill="{WH}"/></g></g>')
    chip = (f'<g transform="translate(108 70)"><g class="tc-chip"><rect x="-34" y="-13" width="68" height="26" rx="13" fill="{WH}" filter="url(#{uid}s)"/>'
            f'<text x="0" y="5" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="13" fill="{INK}">{km}</text></g></g>')
    car = f'<ellipse cx="202" cy="167" rx="46" ry="5" fill="{INK}" opacity=".12"/><g class="tc-drive">{_car(202, 168, 1.05, "tc-body", "tc-wheel", "tc-lamp")}</g>'
    host = _host(244, 52, uid, 'tc-host', 'tc-bump')
    badge = (f'<g transform="translate(260 74)"><g class="tc-badge"><circle r="14" fill="{TEAL}" stroke="{WH}" stroke-width="3.5"/>'
             f'<path class="tc-tick" d="M-6 .5l4 4L6.5-4.5" fill="none" stroke="{WH}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></g></g>')
    path = "M210 136 C 214 100, 226 80, 240 70"
    keyfly = f'<div class="tc-key" style="offset-path: path(\'{path}\')">{KEY}</div>'
    inner = (_stage(uid, w, h) + _spark(40, 52, 1, Y, 0) + _spark(150, 34, .6, TEAL, 1.1) + _spark(268, 150, .5, Y, 1.9) + _spark(20, 104, .5, TEAL, .6)
             + route + bay + chip + host + car + badge + _confetti(244, 60, 'tc-cf', 3.05))
    return _wrap(inner, w, h, size, keyfly)

def trip_started(size=280, uid='ts'):
    w, h = 280, 200
    road = (f'<path class="ts-road" d="M64 176 H216" stroke="{TEAL}" stroke-width="3" stroke-linecap="round" stroke-dasharray="20 18"/>')
    flash = f'<ellipse class="ts-flash" cx="196" cy="150" rx="22" ry="8" fill="{Y}" opacity=".85"/><ellipse class="ts-flash" cx="196" cy="150" rx="34" ry="13" fill="{Y}" opacity=".25"/>'
    car = f'<ellipse cx="140" cy="167" rx="58" ry="6" fill="{INK}" opacity=".12"/><g class="ts-car"><g class="ts-bob">{_car(140, 168, 1.35, "", "ts-wheel", "")}</g></g>'
    keys = (f'<g transform="translate(140 34)"><g class="ts-keys"><path d="M0 0 V18" stroke="{DEEP}" stroke-width="2"/><circle cx="0" cy="22" r="6" fill="none" stroke="{DEEP}" stroke-width="2.4"/>'
            f'<g transform="translate(0 30)"><rect x="-13" y="0" width="26" height="36" rx="10" fill="{INK}"/><circle cx="0" cy="12" r="4.5" fill="{TEAL}"/><rect x="-6" y="22" width="12" height="4" rx="2" fill="{MINT}" opacity=".6"/></g>'
            f'<g transform="translate(18 30) rotate(20)"><circle r="6" fill="{Y}" stroke="{INK}" stroke-width="1.4"/><path d="M5 0h14M15 0v4M11.5 0v3" stroke="{INK}" stroke-width="2" stroke-linecap="round"/></g></g></g>')
    ripple = f'<circle class="ts-ripple" cx="140" cy="76" r="22" fill="none" stroke="{TEAL}" stroke-width="2"/>'
    badge = (f'<g transform="translate(212 70)"><g class="ts-badge"><circle r="16" fill="{TEAL}" stroke="{WH}" stroke-width="4"/>'
             f'<path d="M-7 .5l4.6 4.6L7.5-5" fill="none" stroke="{WH}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g></g>')
    inner = (_stage(uid, w, h) + _spark(44, 58, 1, Y, 0) + _spark(246, 44, .7, TEAL, 1.1) + _spark(70, 130, .5, Y, 1.9) + _spark(250, 128, .5, TEAL, .6)
             + road + flash + car + ripple + keys + badge)
    return _wrap(inner, w, h, size)

def extension_requested(size=280, uid='xr', old='29', new='30'):
    w, h = 280, 200
    cal = (f'<g class="xr-cal"><g class="cf-float"><g filter="url(#{uid}s)"><rect x="46" y="44" width="100" height="108" rx="18" fill="{WH}"/></g>'
           f'<path d="M46 62 a18 18 0 0 1 18 -18 h64 a18 18 0 0 1 18 18 v8 h-100Z" fill="{TEAL}"/>'
           f'<rect x="70" y="36" width="7" height="18" rx="3.5" fill="{DEEP}"/><rect x="115" y="36" width="7" height="18" rx="3.5" fill="{DEEP}"/>'
           f'<text x="96" y="64" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="12" letter-spacing="1.5" fill="{WH}">NOV</text>'
           f'<clipPath id="{uid}c"><rect x="50" y="72" width="92" height="76"/></clipPath><g clip-path="url(#{uid}c)">'
           f'<g class="xr-old"><text x="96" y="122" text-anchor="middle" font-family="\'Carter One\', Nunito, sans-serif" font-size="40" fill="{INK}">{old}</text></g>'
           f'<g class="xr-new"><text x="96" y="122" text-anchor="middle" font-family="\'Carter One\', Nunito, sans-serif" font-size="40" fill="{DEEP}">{new}</text></g></g>'
           f'<g transform="translate(140 146)"><g class="xr-plus"><rect x="-22" y="-12" width="44" height="24" rx="12" fill="{Y}" stroke="{WH}" stroke-width="3"/>'
           f'<text x="0" y="5" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="12" fill="{INK}">+1 day</text></g></g></g></g>')
    path = 'M150 76 C 176 44, 204 40, 222 56'
    trail = f'<path class="xr-trail" d="{path}" fill="none" stroke="{TEAL}" stroke-width="2" stroke-linecap="round"/>'
    host = _host(236, 66, uid, 'xr-host')
    clock = (f'<g transform="translate(254 90)"><g class="xr-clock"><circle r="13" fill="{Y}" stroke="{WH}" stroke-width="3.5"/><circle r="6.5" fill="none" stroke="{INK}" stroke-width="2"/>'
             f'<g class="xr-hand"><path d="M0 0V-4.2" stroke="{INK}" stroke-width="2" stroke-linecap="round"/></g><path d="M0 0h3" stroke="{INK}" stroke-width="2" stroke-linecap="round"/></g></g>')
    plane = (f'<div class="xr-plane" style="offset-path: path(\'{path}\')"><svg viewBox="0 0 26 26" width="24" height="24">'
             f'<path d="M2 12.5 L23 4 L16 22 L12 14.5 Z" fill="{TEAL}"/><path d="M12 14.5 L23 4 L9.5 13.2 Z" fill="{DEEP}"/><path d="M12 14.5 L13 20.5 L15 17" fill="{DEEP}"/></svg></div>')
    inner = (_stage(uid, w, h) + _spark(30, 60, .9, Y, 0) + _spark(250, 160, .7, TEAL, 1.1) + _spark(176, 26, .55, Y, 1.9) + _spark(24, 160, .5, TEAL, .6)
             + trail + cal + host + clock)
    return _wrap(inner, w, h, size, plane)

def host_closed(size=280, uid='hc', amt='+$123'):
    w, h = 280, 200
    wallet = (f'<g class="hc-wallet"><g class="hc-gulp"><rect x="104" y="70" width="74" height="34" rx="5" fill="{MINT}" stroke="{TEAL}" stroke-width="2" transform="rotate(-7 140 86)"/><circle cx="141" cy="84" r="7" fill="none" stroke="{TEAL}" stroke-width="2" transform="rotate(-7 140 86)"/><g filter="url(#{uid}s)"><rect x="82" y="86" width="116" height="78" rx="16" fill="{TEAL}"/></g>'
              f'<rect x="82" y="86" width="116" height="20" rx="10" fill="{DEEP}" opacity=".5"/>'
              f'<rect x="150" y="112" width="52" height="30" rx="10" fill="{DEEP}"/><circle cx="166" cy="127" r="5" fill="{Y}"/>'
              '</g></g>')
    coin = lambda x, d: (f'<g transform="translate({x} 80)"><g class="hc-coin" style="animation-delay:{d}s"><circle r="11" fill="{Y}" stroke="#D98B33" stroke-width="1.6"/>'
                         f'<text x="0" y="4.5" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="12" fill="#8A5A1C">$</text></g></g>')
    chip = (f'<g transform="translate(140 52)"><g class="hc-chip"><rect x="-38" y="-14" width="76" height="28" rx="14" fill="{WH}" filter="url(#{uid}s)"/>'
            f'<text x="0" y="5" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="14" fill="{DEEP}">{amt}</text></g></g>')
    badge = (f'<g transform="translate(196 158)"><g class="hc-badge"><circle r="16" fill="{WH}" stroke="{TEAL}" stroke-width="3"/>'
             f'<path d="M-7 .5l4.6 4.6L7.5-5" fill="none" stroke="{TEAL}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g></g>')
    inner = (_stage(uid, w, h) + _spark(44, 60, 1, Y, 0) + _spark(242, 46, .7, TEAL, 1.1) + _spark(60, 150, .5, Y, 1.9) + _spark(244, 140, .5, TEAL, .6)
             + coin(112, 0) + coin(140, 1.0) + coin(126, 2.0) + wallet + chip + badge)
    return _wrap(inner, w, h, size)

S3_CSS += (
 # ---- extension approved / declined (plays once)
 ".xo-old{opacity:0;animation:xoOld .45s ease .7s both}"
 "@keyframes xoOld{from{opacity:1;transform:none}to{opacity:0;transform:translateY(-16px)}}"
 ".xo-new{animation:xoNew .7s cubic-bezier(.34,1.56,.64,1) .8s both}"
 "@keyframes xoNew{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}"
 ".xo-plus{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 1.2s both}"
 ".xo-badge{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 1.45s both}"
 ".xo-tick{stroke-dasharray:24;stroke-dashoffset:0;animation:tcTick .4s cubic-bezier(.65,0,.35,1) 1.75s both}"
 ".xo-cf{opacity:0;animation:ibCf 2.2s cubic-bezier(.2,.6,.4,1) 1.45s both}"
 ".xn-try{opacity:0;animation:xnTry 1s cubic-bezier(.4,0,.2,1) .7s both}"
 "@keyframes xnTry{0%{opacity:0;transform:translateY(18px)}45%{opacity:.55;transform:translateY(6px)}100%{opacity:0;transform:translateY(18px)}}"
 ".xn-shake{animation:xnShake .5s ease 1.6s both}"
 "@keyframes xnShake{0%,100%{transform:none}20%{transform:translateX(-4px)}40%{transform:translateX(4px)}60%{transform:translateX(-3px)}80%{transform:translateX(2px)}}"
 ".xn-badge{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 1.9s both}"
 ".xn-pin{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 2.2s both}"
 # ---- refund: coins hop from the receipt back into the card, card glows, check (4.8 s loop)
 ".rf-rc{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".rf-card{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) .15s both}"
 ".rf-coin{position:absolute;left:0;top:0;width:24px;height:24px;margin:-12px 0 0 -12px;opacity:0;animation:rfHop 4.8s cubic-bezier(.45,.05,.35,1) infinite}"
 "@keyframes rfHop{0%,4%{offset-distance:0%;opacity:0;transform:scale(.6)}9%{opacity:1;transform:scale(1)}26%{offset-distance:100%;opacity:1;transform:scale(1)}30%,100%{offset-distance:100%;opacity:0;transform:scale(.6)}}"
 ".rf-glow{opacity:0;animation:rfGlow 4.8s ease infinite}"
 "@keyframes rfGlow{0%,22%{opacity:0}34%,60%{opacity:.5}80%,100%{opacity:0}}"
 ".rf-bump{animation:rfBump 4.8s cubic-bezier(.34,1.56,.64,1) infinite}"
 "@keyframes rfBump{0%,24%,36%,46%,56%,100%{transform:scale(1)}28%,40%,50%{transform:scale(1.05)}}"
 ".rf-badge{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 1.6s both}"
 ".rf-arrow{animation:rfArrow 1.6s ease-in-out infinite}"
 "@keyframes rfArrow{0%,100%{transform:translateX(0)}50%{transform:translateX(-4px)}}"
 # ---- report sent: shutter flashes, the photo slides out and flies to the support shield, shield checks (5 s loop)
 ".rp-cam{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".rp-shield{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) .15s both}"
 ".rp-flash{opacity:0;animation:rpFlash 5s ease .6s infinite}"
 "@keyframes rpFlash{0%,6%{opacity:0}9%{opacity:1}16%,100%{opacity:0}}"
 ".rp-press{animation:rpPress 5s ease .6s infinite}"
 "@keyframes rpPress{0%,5%,12%,100%{transform:none}8%{transform:translateY(2px)}}"
 ".rp-photo{position:absolute;left:0;top:0;width:34px;height:28px;margin:-14px 0 0 -17px;opacity:0;offset-rotate:0deg;animation:rpFly 5s cubic-bezier(.45,.05,.35,1) .6s infinite}"
 "@keyframes rpFly{0%,12%{offset-distance:0%;opacity:0;transform:scale(.5) rotate(0)}18%{opacity:1;transform:scale(1) rotate(-6deg)}46%{offset-distance:100%;opacity:1;transform:scale(.8) rotate(8deg)}52%,100%{offset-distance:100%;opacity:0;transform:scale(.4) rotate(8deg)}}"
 ".rp-ok{animation:rpOk 5s cubic-bezier(.34,1.56,.64,1) .6s infinite}"
 "@keyframes rpOk{0%,48%{opacity:0;transform:scale(.3)}56%,94%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1)}}"
 ".rp-ripple{opacity:0;animation:rpRipple 5s ease-out .6s infinite}"
 "@keyframes rpRipple{0%,48%{opacity:0;transform:scale(.8)}51%{opacity:.55;transform:scale(1)}72%,100%{opacity:0;transform:scale(1.6)}}"
 # ---- review sent: five stars pop in one by one along an arc, the heart beats, confetti once
 ".rv-star{animation:rvStar .55s cubic-bezier(.34,1.56,.64,1) both}"
 "@keyframes rvStar{0%{opacity:0;transform:scale(.2) rotate(-40deg)}100%{opacity:1;transform:none}}"
 ".rv-tw{animation:rvTw 2.8s ease-in-out 2s infinite}@keyframes rvTw{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}"
 ".rv-card{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".rv-heart{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 1.5s both}"
 ".rv-beat{animation:rvBeat 1.6s ease-in-out 2.2s infinite}"
 "@keyframes rvBeat{0%,40%,100%{transform:scale(1)}15%{transform:scale(1.15)}30%{transform:scale(1.04)}}"
 ".rv-cf{opacity:0;animation:ibCf 2.2s cubic-bezier(.2,.6,.4,1) 1.5s both}"
 "@media (prefers-reduced-motion: reduce){.cf .rf-coin,.cf .rf-glow,.cf .rp-flash,.cf .rp-photo,.cf .rp-ripple,.cf .xo-cf,.cf .xn-try,.cf .rv-cf{display:none}}"
)

def _calendar(uid, inner_days, cls='', x=46, y=44):
    return (f'<g class="{cls}"><g filter="url(#{uid}s)"><rect x="{x}" y="{y}" width="100" height="108" rx="18" fill="{WH}"/></g>'
            f'<path d="M{x} {y+18} a18 18 0 0 1 18 -18 h64 a18 18 0 0 1 18 18 v8 h-100Z" fill="{TEAL}"/>'
            f'<rect x="{x+24}" y="{y-8}" width="7" height="18" rx="3.5" fill="{DEEP}"/><rect x="{x+69}" y="{y-8}" width="7" height="18" rx="3.5" fill="{DEEP}"/>'
            f'<text x="{x+50}" y="{y+20}" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="12" letter-spacing="1.5" fill="{WH}">NOV</text>'
            f'<clipPath id="{uid}c"><rect x="{x+4}" y="{y+28}" width="92" height="76"/></clipPath><g clip-path="url(#{uid}c)">{inner_days}</g></g>')

def _num(n, col, cls=''):
    return f'<g class="{cls}"><text x="96" y="122" text-anchor="middle" font-family="\'Carter One\', Nunito, sans-serif" font-size="40" fill="{col}">{n}</text></g>'

def extension_approved(size=280, uid='xo', old='29', new='30'):
    w, h = 280, 200
    cal = _calendar(uid, _num(old, INK, 'xo-old') + _num(new, DEEP, 'xo-new'), 'xr-cal')
    plus = (f'<g transform="translate(96 168)"><g class="xo-plus"><rect x="-30" y="-13" width="60" height="26" rx="13" fill="{Y}" stroke="{WH}" stroke-width="3"/>'
            f'<text x="0" y="5" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="13" fill="{INK}">+1 day</text></g></g>')
    badge = (f'<g transform="translate(144 50)"><g class="xo-badge"><circle r="17" fill="{TEAL}" stroke="{WH}" stroke-width="4"/>'
             f'<path class="xo-tick" d="M-7 .5l4.6 4.6L7.5-5" fill="none" stroke="{WH}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g></g>')
    car = f'<ellipse cx="214" cy="161" rx="38" ry="4.5" fill="{INK}" opacity=".12"/><g class="cf-float">{_car(214, 162, .85, "", "", "ib-lamp")}</g>'
    road = f'<path d="M160 167 H262" stroke="{TEAL}" stroke-opacity=".25" stroke-width="2" stroke-linecap="round" stroke-dasharray="10 9"/>'
    inner = (_stage(uid, w, h) + _spark(30, 60, .9, Y, 0) + _spark(250, 48, .7, TEAL, 1.1) + _spark(196, 26, .55, Y, 1.9) + _spark(24, 160, .5, TEAL, .6)
             + road + car + cal + plus + _confetti(144, 50, 'xo-cf', 1.45) + badge)
    return _wrap(inner, w, h, size)

def extension_declined(size=280, uid='xn', old='29', new='30'):
    w, h = 280, 200
    cal = _calendar(uid, f'<g class="xn-shake">{_num(old, INK)}</g>' + _num(new, DEEP, 'xn-try'), 'xr-cal')
    badge = (f'<g transform="translate(144 50)"><g class="xn-badge"><circle r="17" fill="{INK}" stroke="{WH}" stroke-width="4"/>'
             f'<path d="M-5.5-5.5l11 11M5.5-5.5l-11 11" stroke="{WH}" stroke-width="3.4" stroke-linecap="round"/></g></g>')
    pin = (f'<g transform="translate(212 104)"><g class="xn-pin"><g filter="url(#{uid}s)"><rect x="-46" y="-24" width="92" height="48" rx="16" fill="{WH}"/></g>'
           f'<g transform="translate(-26 0)"><circle r="12" fill="{MINT}"/><path d="M0-6v6l4 3" fill="none" stroke="{DEEP}" stroke-width="2.4" stroke-linecap="round"/></g>'
           f'<text x="-8" y="-3" font-family="Nunito, sans-serif" font-weight="800" font-size="11" fill="{INK2 if False else "#5B6B70"}">Return</text>'
           f'<text x="-8" y="12" font-family="Nunito, sans-serif" font-weight="800" font-size="13" fill="{INK}">Nov {old}</text></g></g>')
    inner = (_stage(uid, w, h) + _spark(30, 60, .9, Y, 0) + _spark(250, 160, .7, TEAL, 1.1) + _spark(196, 30, .55, Y, 1.9) + _spark(24, 160, .5, TEAL, .6)
             + cal + pin + badge)
    return _wrap(inner, w, h, size)

COIN = (f'<svg viewBox="0 0 24 24" width="24" height="24"><circle cx="12" cy="12" r="10.5" fill="{Y}" stroke="#D98B33" stroke-width="1.6"/>'
        f'<text x="12" y="16.5" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="12" fill="#8A5A1C">$</text></svg>')

def refund(size=280, uid='rf'):
    w, h = 280, 200
    rc = (f'<g class="rf-rc"><g class="cf-float"><g filter="url(#{uid}s)"><path d="M188 46 h56 v110 l-7 -5 -7 5 -7 -5 -7 5 -7 -5 -7 5 -7 -5 -7 5Z" fill="{WH}"/></g>'
          f'<rect x="198" y="60" width="36" height="5" rx="2.5" fill="{MINT}"/><rect x="198" y="74" width="26" height="5" rx="2.5" fill="{MINT}"/><rect x="198" y="88" width="32" height="5" rx="2.5" fill="{MINT}"/>'
          f'<rect x="198" y="112" width="36" height="16" rx="8" fill="{MINT}"/><text x="216" y="124" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="10" fill="{DEEP}">REFUND</text></g></g>')
    card = (f'<g class="rf-card"><g class="rf-bump"><ellipse class="rf-glow" cx="98" cy="112" rx="70" ry="48" fill="{Y}" opacity=".3"/>'
            f'<g filter="url(#{uid}s)"><rect x="40" y="76" width="116" height="74" rx="14" fill="{TEAL}"/></g>'
            f'<rect x="40" y="92" width="116" height="14" fill="{DEEP}" opacity=".55"/><rect x="54" y="116" width="22" height="16" rx="4" fill="{Y}"/>'
            f'<rect x="84" y="128" width="30" height="5" rx="2.5" fill="{WH}" opacity=".7"/><rect x="118" y="128" width="20" height="5" rx="2.5" fill="{WH}" opacity=".7"/></g></g>')
    arrow = f'<g transform="translate(170 64)"><g class="rf-arrow"><path d="M10 0 H-8 M-2 -6 L-8 0 L-2 6" fill="none" stroke="{TEAL}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/></g></g>'
    badge = (f'<g transform="translate(150 80)"><g class="rf-badge"><circle r="16" fill="{WH}" stroke="{TEAL}" stroke-width="3"/>'
             f'<path d="M-7 .5l4.6 4.6L7.5-5" fill="none" stroke="{TEAL}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g></g>')
    p = 'M214 104 C 196 40, 140 44, 112 104'
    coins = ''.join(f'<div class="rf-coin" style="offset-path: path(\'{p}\'); animation-delay: {d}s">{COIN}</div>' for d in (0, .55, 1.1))
    inner = (_stage(uid, w, h) + _spark(30, 60, .9, Y, 0) + _spark(256, 166, .6, TEAL, 1.1) + _spark(150, 26, .55, Y, 1.9) + _spark(26, 160, .5, TEAL, .6)
             + rc + arrow + card + badge)
    return _wrap(inner, w, h, size, coins)

def report_sent(size=280, uid='rp'):
    w, h = 280, 200
    cam = (f'<g class="rp-cam"><g class="cf-float"><g filter="url(#{uid}s)"><rect x="34" y="78" width="104" height="72" rx="16" fill="{INK}"/></g>'
           f'<g class="rp-press"><rect x="52" y="70" width="22" height="12" rx="4" fill="{INK}"/></g><path d="M74 78 l6 -10 h28 l6 10Z" fill="{INK}"/>'
           f'<circle cx="86" cy="114" r="24" fill="{DEEP}"/><circle cx="86" cy="114" r="16" fill="{TEAL}"/><circle cx="86" cy="114" r="8" fill="{INK}"/><circle cx="81" cy="109" r="3" fill="{WH}" opacity=".8"/>'
           f'<circle cx="124" cy="92" r="4" fill="{Y}"/><circle class="rp-flash" cx="124" cy="92" r="20" fill="{Y}" opacity=".6"/></g></g>')
    shield = (f'<g class="rp-shield"><circle class="rp-ripple" cx="214" cy="96" r="34" fill="none" stroke="{TEAL}" stroke-width="2"/>'
              f'<g filter="url(#{uid}s)"><path d="M214 58 l32 12 v24 c0 22 -14 36 -32 44 c-18 -8 -32 -22 -32 -44 v-24Z" fill="{WH}"/></g>'
              f'<path d="M214 66 l24 9 v19 c0 17 -10 28 -24 34 c-14 -6 -24 -17 -24 -34 v-19Z" fill="{MINT}"/>'
              f'<g transform="translate(214 98)"><g class="rp-ok"><circle r="14" fill="{TEAL}"/><path d="M-6 .5l4 4L6.5-4.5" fill="none" stroke="{WH}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></g></g></g>')
    p = 'M120 92 C 140 30, 190 30, 214 96'
    photo = (f'<div class="rp-photo" style="offset-path: path(\'{p}\')"><svg viewBox="0 0 34 28" width="34" height="28"><rect x="1" y="1" width="32" height="26" rx="5" fill="{WH}" stroke="{TEAL}" stroke-width="2"/>'
             f'<path d="M5 22 l8-9 6 6 4-4 6 7Z" fill="{TEAL}"/><circle cx="24" cy="8" r="3" fill="{Y}"/></svg></div>')
    trail = f'<path class="xr-trail" d="{p}" fill="none" stroke="{TEAL}" stroke-width="2" stroke-linecap="round"/>'
    inner = (_stage(uid, w, h) + _spark(30, 54, .9, Y, 0) + _spark(256, 160, .6, TEAL, 1.1) + _spark(160, 22, .55, Y, 1.9) + _spark(26, 166, .5, TEAL, .6)
             + trail + shield + cam)
    return _wrap(inner, w, h, size, photo)

def _star(cx, cy, r, fill, cls='', delay=0):
    pts = ' '.join(f'{cx + (r if i % 2 == 0 else r*.45) * math.sin(math.radians(i*36)):.1f},{cy - (r if i % 2 == 0 else r*.45) * math.cos(math.radians(i*36)):.1f}' for i in range(10))
    return f'<g class="{cls}" style="animation-delay:{delay:.2f}s"><polygon points="{pts}" fill="{fill}" stroke="#E0952F" stroke-width="1.4" stroke-linejoin="round"/></g>'

def review_sent(size=280, uid='rv'):
    w, h = 280, 200
    card = (f'<g class="rv-card"><g filter="url(#{uid}s)"><rect x="70" y="96" width="140" height="70" rx="18" fill="{WH}"/></g>'
            f'<circle cx="98" cy="122" r="12" fill="{MINT}"/><circle cx="98" cy="119" r="4.5" fill="{DEEP}"/><path d="M90 130 c1-5 4-7 8-7 s7 2 8 7 a12 12 0 0 1 -16 0Z" fill="{DEEP}"/>'
            f'<rect x="118" y="114" width="66" height="6" rx="3" fill="{MINT}"/><rect x="118" y="126" width="46" height="6" rx="3" fill="{MINT}"/>'
            f'<rect x="86" y="144" width="108" height="6" rx="3" fill="{GROUP}"/></g>')
    stars = ''
    for i in range(5):
        a = math.radians(-60 + i * 30); cx, cy = 140 + 92 * math.sin(a), 118 - 78 * math.cos(a)
        stars += f'<g class="rv-tw" style="animation-delay:{2 + i*.3:.1f}s">{_star(round(cx), round(cy), 15 if i == 2 else 12.5, Y, "rv-star", .3 + i*.18)}</g>'
    heart = (f'<g transform="translate(206 150)"><g class="rv-heart"><g class="rv-beat"><circle r="16" fill="{TEAL}" stroke="{WH}" stroke-width="3.5"/>'
             f'<path d="M0 6 C-8 0 -8 -6 -4 -7 C-2 -7.6 -.6 -6.4 0 -5 C.6 -6.4 2 -7.6 4 -7 C8 -6 8 0 0 6Z" fill="{WH}"/></g></g></g>')
    inner = (_stage(uid, w, h) + _spark(30, 150, .9, TEAL, 0) + _spark(256, 166, .6, Y, 1.1) + _spark(140, 182, .5, TEAL, 1.9)
             + card + stars + _confetti(140, 50, 'rv-cf', 1.5) + heart)
    return _wrap(inner, w, h, size)
