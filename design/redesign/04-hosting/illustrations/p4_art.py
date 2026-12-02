# Section 4 (Hosting) scenes — same family as p10_art / p3_art: mint stage, dotted orbit, sparkles,
# brand-filled shapes; one-shot scenes settle on a finished frame, loops only for "waiting / earning" states.
import math
from p10_art import TEAL, DEEP, MINT, WH, Y, INK, GROUP, _stage, _spark
from p3_art import _wrap, _car, _host, _confetti, COIN, KEY

GREY = '#C9D3D4'
NF = 'Nunito, sans-serif'
CF = "'Carter One', Nunito, sans-serif"

S4_CSS = (
 # ---- earn (landing): days get booked one by one, coins hop from the calendar into the wallet, the month total pops (6 s loop)
 ".ea-cal{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".ea-day{opacity:.0;animation:eaDay 6s ease infinite}"
 "@keyframes eaDay{0%,4%{opacity:0;transform:scale(.4)}10%,86%{opacity:1;transform:scale(1)}94%,100%{opacity:0;transform:scale(.4)}}"
 ".ea-coin{position:absolute;left:0;top:0;width:24px;height:24px;margin:-12px 0 0 -12px;opacity:0;animation:eaHop 6s cubic-bezier(.45,.05,.35,1) infinite}"
 "@keyframes eaHop{0%,6%{offset-distance:0%;opacity:0;transform:scale(.5)}10%{opacity:1;transform:scale(1)}24%{offset-distance:100%;opacity:1;transform:scale(1)}28%,100%{offset-distance:100%;opacity:0;transform:scale(.5)}}"
 ".ea-wallet{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) .2s both}"
 ".ea-gulp{animation:eaGulp 6s ease infinite}"
 "@keyframes eaGulp{0%,22%,30%,40%,48%,58%,66%,100%{transform:scale(1)}26%,44%,62%{transform:scale(1.06)}}"
 ".ea-chip{animation:eaChip 6s cubic-bezier(.34,1.56,.64,1) infinite}"
 "@keyframes eaChip{0%,64%{opacity:0;transform:translateY(8px) scale(.7)}72%,94%{opacity:1;transform:none}100%{opacity:0;transform:none}}"
 ".ea-road{animation:tsRoad .9s linear infinite}"
 ".ea-wheel{animation:tsWheel .6s linear infinite}"
 ".ea-bob{animation:tsBob .5s ease-in-out infinite}"
 # ---- VIN scan: the beam sweeps the VIN plate, digits light up, the car card pops with a tick (5 s loop)
 ".vs-plate{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".vs-beam{animation:vsBeam 5s cubic-bezier(.45,.05,.35,1) infinite}"
 "@keyframes vsBeam{0%,6%{opacity:0;transform:translateY(-26px)}10%{opacity:1}36%{opacity:1;transform:translateY(26px)}40%,100%{opacity:0;transform:translateY(26px)}}"
 ".vs-ch{animation:vsCh 5s ease infinite}"
 "@keyframes vsCh{0%,8%{fill:#5E7175}14%,90%{fill:#FEFFFF}100%{fill:#5E7175}}"
 ".vs-card{animation:vsCard 5s cubic-bezier(.34,1.56,.64,1) infinite}"
 "@keyframes vsCard{0%,40%{opacity:0;transform:translateY(14px) scale(.85)}50%,92%{opacity:1;transform:none}100%{opacity:0;transform:none}}"
 ".vs-tick{animation:vsTick 5s cubic-bezier(.34,1.56,.64,1) infinite}"
 "@keyframes vsTick{0%,50%{opacity:0;transform:scale(.3)}58%,92%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1)}}"
 # ---- smart price: agency bars grow, your bar grows last in teal and settles below them, the saving chip pops (once, then your bar breathes)
 ".sp-bar{transform-origin:50% 100% !important;animation:spGrow .8s cubic-bezier(.34,1.3,.64,1) both}"
 "@keyframes spGrow{from{transform:scaleY(0)}to{transform:scaleY(1)}}"
 ".sp-you{transform-origin:50% 100% !important;animation:spGrow .9s cubic-bezier(.34,1.56,.64,1) 1.1s both, spBreathe 2.6s ease-in-out 2.4s infinite}"
 "@keyframes spBreathe{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.04)}}"
 ".sp-lab{animation:cfPop .5s cubic-bezier(.34,1.56,.64,1) both}"
 ".sp-line{stroke-dasharray:4 5;animation:spLine 1s ease 1.9s both}"
 "@keyframes spLine{from{opacity:0}to{opacity:1}}"
 ".sp-chip{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 2.1s both}"
 # ---- listing live: the map card pops, the pin drops and bounces, the ride card slides up with "Live", confetti once, the pin keeps a soft ripple
 ".ll-map{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".ll-pin{animation:llDrop .8s cubic-bezier(.3,1.6,.5,1) .5s both}"
 "@keyframes llDrop{0%{opacity:0;transform:translateY(-60px)}60%{opacity:1;transform:translateY(4px)}100%{opacity:1;transform:none}}"
 ".ll-rip{opacity:0;animation:llRip 2.4s ease-out 1.4s infinite}"
 "@keyframes llRip{0%{opacity:.6;transform:scale(.4)}100%{opacity:0;transform:scale(1.9)}}"
 ".ll-card{animation:llCard .8s cubic-bezier(.34,1.56,.64,1) 1.1s both}"
 "@keyframes llCard{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}"
 ".ll-live{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 1.7s both}"
 ".ll-dot{animation:llDot 1.4s ease-in-out 2.2s infinite}"
 "@keyframes llDot{0%,100%{opacity:1}50%{opacity:.3}}"
 ".ll-cf{opacity:0;animation:ibCf 2.2s cubic-bezier(.2,.6,.4,1) 1.7s both}"
 # ---- payouts ready: coins hop along the arc into the bank, the bank bumps, the lock shield checks (5 s loop for coins)
 ".pr-bank{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) .15s both}"
 ".pr-card{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".pr-coin{position:absolute;left:0;top:0;width:24px;height:24px;margin:-12px 0 0 -12px;opacity:0;animation:prHop 5s cubic-bezier(.45,.05,.35,1) infinite}"
 "@keyframes prHop{0%,4%{offset-distance:0%;opacity:0;transform:scale(.5)}9%{opacity:1;transform:scale(1)}26%{offset-distance:100%;opacity:1;transform:scale(1)}30%,100%{offset-distance:100%;opacity:0;transform:scale(.5)}}"
 ".pr-bump{animation:prBump 5s cubic-bezier(.34,1.56,.64,1) infinite}"
 "@keyframes prBump{0%,24%,34%,44%,54%,100%{transform:scale(1)}28%,48%{transform:scale(1.05)}}"
 ".pr-badge{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 1.2s both}"
 ".pr-tick{stroke-dasharray:24;stroke-dashoffset:0;animation:tcTick .4s cubic-bezier(.65,0,.35,1) 1.5s both}"
 # ---- request accepted: the trip days fill across the calendar, keys fly to the guest, check pops, confetti once
 ".ra-cal{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".ra-day{animation:raDay .4s cubic-bezier(.34,1.56,.64,1) both}"
 "@keyframes raDay{from{opacity:0;transform:scale(.3)}to{opacity:1;transform:none}}"
 ".ra-guest{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) .3s both}"
 ".ra-key{position:absolute;left:0;top:0;width:24px;height:24px;margin:-12px 0 0 -12px;opacity:0;animation:tcKey 1s cubic-bezier(.45,.05,.35,1) 1.2s both}"
 ".ra-bump{animation:tcBump .5s cubic-bezier(.34,1.56,.64,1) 2.1s both}"
 ".ra-badge{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 2.2s both}"
 ".ra-tick{stroke-dasharray:24;stroke-dashoffset:0;animation:tcTick .4s cubic-bezier(.65,0,.35,1) 2.5s both}"
 ".ra-cf{opacity:0;animation:ibCf 2.2s cubic-bezier(.2,.6,.4,1) 2.2s both}"
 # ---- request declined: the requested days fade to grey, a calm ✕ pops (once; no confetti)
 ".rd-cal{animation:cfPop .7s cubic-bezier(.34,1.56,.64,1) both}"
 ".rd-day{animation:rdDay 1s ease .6s both}"
 "@keyframes rdDay{0%{fill:#3AAFA9}100%{fill:#C9D3D4}}"
 ".rd-badge{animation:cfPop .6s cubic-bezier(.34,1.56,.64,1) 1.3s both}"
 "@media (prefers-reduced-motion: reduce){.cf .ea-coin,.cf .pr-coin,.cf .ll-rip,.cf .ll-cf,.cf .ra-key,.cf .ra-cf,.cf .vs-beam{display:none}"
 ".cf .ea-day,.cf .ea-chip,.cf .vs-card,.cf .vs-tick{animation:none;opacity:1}.cf .vs-ch{animation:none;fill:#FEFFFF}}"
)

def _cal_frame(uid, x, y, w, h, month, cls=''):
    return (f'<g class="{cls}"><g filter="url(#{uid}s)"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="16" fill="{WH}"/></g>'
            f'<path d="M{x} {y+16} a16 16 0 0 1 16 -16 h{w-32} a16 16 0 0 1 16 16 v6 h-{w}Z" fill="{TEAL}"/>'
            f'<rect x="{x+18}" y="{y-7}" width="6" height="15" rx="3" fill="{DEEP}"/><rect x="{x+w-24}" y="{y-7}" width="6" height="15" rx="3" fill="{DEEP}"/>'
            f'<text x="{x+w/2}" y="{y+16}" text-anchor="middle" font-family="{NF}" font-weight="800" font-size="10.5" letter-spacing="1.5" fill="{WH}">{month}</text>')

def earn(size=300, uid='ea', amt='$1,240 a month'):
    w, h = 280, 200
    cal = _cal_frame(uid, 30, 46, 100, 96, 'DEC', 'ea-cal')
    days = ''
    order = [0, 5, 1, 9, 6, 2, 10, 7, 3, 11, 4, 8]
    for i in range(12):
        r, c = divmod(i, 4)
        x, y = 40 + c * 21, 76 + r * 20
        days += f'<rect x="{x}" y="{y}" width="16" height="14" rx="4" fill="{MINT}"/>'
    for k, i in enumerate(order[:9]):
        r, c = divmod(i, 4)
        x, y = 40 + c * 21, 76 + r * 20
        days += f'<rect class="ea-day" style="animation-delay:{0.25 + k*0.32:.2f}s" x="{x}" y="{y}" width="16" height="14" rx="4" fill="{TEAL}"/>'
    cal += days + '</g>'
    wallet = (f'<g class="ea-wallet"><g class="ea-gulp"><rect x="170" y="56" width="68" height="34" rx="5" fill="{MINT}" stroke="{TEAL}" stroke-width="2" transform="rotate(-7 204 72)"/>'
              f'<g filter="url(#{uid}s)"><rect x="160" y="74" width="92" height="64" rx="14" fill="{TEAL}"/></g>'
              f'<rect x="160" y="74" width="92" height="16" rx="8" fill="{DEEP}" opacity=".5"/>'
              f'<rect x="212" y="96" width="44" height="26" rx="9" fill="{DEEP}"/><circle cx="226" cy="109" r="4.5" fill="{Y}"/></g></g>')
    chip = (f'<g transform="translate(206 36)"><g class="ea-chip"><rect x="-58" y="-14" width="116" height="28" rx="14" fill="{WH}" filter="url(#{uid}s)"/>'
            f'<text x="0" y="5" text-anchor="middle" font-family="{NF}" font-weight="800" font-size="12.5" fill="{DEEP}">{amt}</text></g></g>')
    road = (f'<path class="ea-road" d="M70 182 H210" stroke="{TEAL}" stroke-width="3" stroke-linecap="round" stroke-dasharray="18 16"/>')
    car = f'<ellipse cx="140" cy="177" rx="40" ry="4" fill="{INK}" opacity=".1"/><g class="ea-bob">{_car(140, 178, .82, "", "ea-wheel", "")}</g>'
    p = 'M112 92 C 130 40, 170 40, 196 84'
    coins = ''.join(f'<div class="ea-coin" style="offset-path: path(\'{p}\'); animation-delay: {d}s">{COIN}</div>' for d in (1.0, 2.1, 3.2))
    inner = (_stage(uid, w, h) + _spark(26, 30, .9, Y, 0) + _spark(262, 150, .6, TEAL, 1.1) + _spark(150, 26, .55, Y, 1.9)
             + road + cal + wallet + chip + car)
    return _wrap(inner, w, h, size, coins)

def vin_scan(size=300, uid='vs', vin='1FMCU9GX5HUA12345', name='2017 Ford Escape', trim='SE · AWD · White'):
    w, h = 280, 200
    chars = ''.join(f'<text class="vs-ch" style="animation-delay:{0.6 + i*0.07:.2f}s" x="{52 + i*10.2:.1f}" y="83" font-family="ui-monospace, Menlo, monospace" font-weight="700" font-size="12" fill="#5E7175">{c}</text>' for i, c in enumerate(vin))
    plate = (f'<g class="vs-plate"><g filter="url(#{uid}s)"><rect x="40" y="56" width="200" height="44" rx="10" fill="{INK}"/></g>'
             f'<text x="52" y="69" font-family="{NF}" font-weight="800" font-size="8" letter-spacing="1.2" fill="{TEAL}">VEHICLE IDENTIFICATION NUMBER</text>{chars}'
             f'<clipPath id="{uid}c"><rect x="40" y="56" width="200" height="44" rx="10"/></clipPath>'
             f'<g clip-path="url(#{uid}c)"><g class="vs-beam"><rect x="40" y="76" width="200" height="4" fill="{Y}" opacity=".9"/><rect x="40" y="70" width="200" height="16" fill="{Y}" opacity=".18"/></g></g>'
             + ''.join(f'<path d="{d}" fill="none" stroke="{Y}" stroke-width="3" stroke-linecap="round"/>' for d in ('M32 60v-10h10', 'M238 50h10v10', 'M248 96v10h-10', 'M42 106h-10v-10')) + '</g>')
    card = (f'<g class="vs-card"><g filter="url(#{uid}s)"><rect x="60" y="118" width="160" height="58" rx="16" fill="{WH}"/></g>'
            f'<rect x="70" y="128" width="50" height="38" rx="10" fill="{MINT}"/>{_car(95, 158, .42, "", "", "")}'
            f'<text x="130" y="144" font-family="{NF}" font-weight="800" font-size="12" fill="{INK}">{name}</text>'
            f'<text x="130" y="160" font-family="{NF}" font-weight="700" font-size="10" fill="#5E7175">{trim}</text></g>')
    tick = (f'<g transform="translate(214 122)"><g class="vs-tick"><circle r="13" fill="{TEAL}" stroke="{WH}" stroke-width="3.5"/>'
            f'<path d="M-5.5 .5l3.8 3.8L6-4" fill="none" stroke="{WH}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g></g>')
    inner = _stage(uid, w, h) + _spark(26, 34, .9, Y, 0) + _spark(258, 160, .6, TEAL, 1.1) + _spark(140, 22, .55, Y, 1.9) + plate + card + tick
    return _wrap(inner, w, h, size)

def smart_price(size=320, uid='sp', bars=(('Agency A', 72), ('Agency B', 69), ('Agency C', 66)), you=59, chip='Guests save 11–18%'):
    w, h = 300, 190
    base, top = 158, 46
    mx = max(v for _, v in bars) * 1.05
    sc = (base - top) / mx
    out = ''
    for i, (lab, v) in enumerate(bars):
        x = 34 + i * 62; bh = v * sc
        out += (f'<rect class="sp-bar" style="animation-delay:{0.15 + i*0.18:.2f}s" x="{x}" y="{base-bh:.0f}" width="44" height="{bh:.0f}" rx="10" fill="{GREY}"/>'
                f'<text class="sp-lab" style="animation-delay:{0.8 + i*0.12:.2f}s" x="{x+22}" y="{base-bh-6:.0f}" text-anchor="middle" font-family="{NF}" font-weight="800" font-size="12" fill="#5E7175">${v}</text>'
                f'<text x="{x+22}" y="{base+16}" text-anchor="middle" font-family="{NF}" font-weight="700" font-size="10" fill="#5E7175">{lab}</text>')
    x = 34 + 3 * 62; bh = you * sc
    out += (f'<rect class="sp-you" x="{x}" y="{base-bh:.0f}" width="44" height="{bh:.0f}" rx="10" fill="{TEAL}"/>'
            f'<text class="sp-lab" style="animation-delay:1.7s" x="{x+22}" y="{base-bh-6:.0f}" text-anchor="middle" font-family="{CF}" font-size="15" fill="{DEEP}">${you}</text>'
            f'<text x="{x+22}" y="{base+16}" text-anchor="middle" font-family="{NF}" font-weight="800" font-size="10.5" fill="{DEEP}">You</text>')
    lowest = min(v for _, v in bars) * sc
    out += f'<path class="sp-line" d="M30 {base-lowest:.0f} H214" stroke="{DEEP}" stroke-width="1.4" fill="none"/>'
    chipg = (f'<g transform="translate(150 24)"><g class="sp-chip"><rect x="-70" y="-13" width="140" height="26" rx="13" fill="{Y}"/>'
             f'<text x="0" y="5" text-anchor="middle" font-family="{NF}" font-weight="800" font-size="12" fill="{INK}">{chip}</text></g></g>')
    inner = (f'<defs><filter id="{uid}s" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="{INK}" flood-opacity=".12"/></filter></defs>'
             f'<rect x="8" y="6" width="284" height="178" rx="22" fill="{MINT}" opacity=".55"/><path d="M24 {base} H276" stroke="#B7C6C7" stroke-width="1.5"/>' + out + chipg)
    return _wrap(inner, w, h, size)

def listing_live(size=310, uid='ll', name='2017 Ford Escape', price='$58'):
    w, h = 280, 200
    mp = (f'<g class="ll-map"><g filter="url(#{uid}s)"><rect x="44" y="34" width="192" height="104" rx="18" fill="{WH}"/></g>'
          f'<clipPath id="{uid}m"><rect x="44" y="34" width="192" height="104" rx="18"/></clipPath><g clip-path="url(#{uid}m)">'
          f'<rect x="44" y="34" width="192" height="104" fill="#EAF6F5"/>'
          f'<path d="M44 70 H236 M44 108 H236 M96 34 V138 M176 34 V138" stroke="{WH}" stroke-width="7"/>'
          f'<path d="M44 124 C 100 96, 150 140, 236 92" stroke="{Y}" stroke-opacity=".7" stroke-width="5" fill="none"/>'
          f'<rect x="108" y="78" width="56" height="22" rx="4" fill="{MINT}"/><rect x="190" y="44" width="36" height="18" rx="4" fill="{MINT}"/></g></g>')
    pin = (f'<circle class="ll-rip" cx="140" cy="92" r="20" fill="none" stroke="{TEAL}" stroke-width="2"/>'
           f'<g class="ll-pin"><g transform="translate(140 88)"><path d="M0 16s-14-12-14-22a14 14 0 0 1 28 0c0 10-14 22-14 22z" fill="{TEAL}" stroke="{WH}" stroke-width="2.5"/><circle cy="-6" r="5" fill="{WH}"/></g></g>')
    card = (f'<g class="ll-card"><g filter="url(#{uid}s)"><rect x="52" y="128" width="176" height="56" rx="16" fill="{WH}"/></g>'
            f'<rect x="62" y="137" width="52" height="38" rx="10" fill="{MINT}"/>{_car(88, 167, .44, "", "", "")}'
            f'<text x="124" y="153" font-family="{NF}" font-weight="800" font-size="12" fill="{INK}">{name}</text>'
            f'<text x="124" y="169" font-family="{NF}" font-weight="700" font-size="10.5" fill="#5E7175">{price}/day · Winnipeg</text></g>'
            f'<g transform="translate(206 130)"><g class="ll-live"><rect x="-22" y="-11" width="44" height="22" rx="11" fill="{TEAL}" stroke="{WH}" stroke-width="2.5"/>'
            f'<circle class="ll-dot" cx="-11" cy="0" r="3.2" fill="{Y}"/><text x="4" y="4" text-anchor="middle" font-family="{NF}" font-weight="800" font-size="10.5" fill="{WH}">Live</text></g></g>')
    inner = (_stage(uid, w, h) + _spark(26, 40, .9, Y, 0) + _spark(258, 152, .6, TEAL, 1.1) + _spark(244, 24, .55, Y, 1.9) + _spark(22, 160, .5, TEAL, .6)
             + mp + pin + card + _confetti(140, 70, 'll-cf', 1.7))
    return _wrap(inner, w, h, size)

def payouts_ready(size=300, uid='pr'):
    w, h = 280, 200
    card = (f'<g class="pr-card"><g class="cf-float"><g filter="url(#{uid}s)"><rect x="34" y="96" width="88" height="56" rx="12" fill="{INK}"/></g>'
            f'<rect x="44" y="108" width="20" height="14" rx="3" fill="{Y}"/><rect x="44" y="132" width="40" height="5" rx="2.5" fill="{WH}" opacity=".6"/>'
            f'<text x="112" y="122" text-anchor="end" font-family="{NF}" font-weight="800" font-size="10" fill="{TEAL}">RYR</text></g></g>')
    bank = (f'<g class="pr-bank"><g class="pr-bump"><g filter="url(#{uid}s)"><path d="M160 76 L212 50 L264 76 Z" fill="{TEAL}"/><rect x="164" y="76" width="96" height="10" fill="{DEEP}"/>'
            + ''.join(f'<rect x="{170 + i*22}" y="90" width="12" height="44" rx="3" fill="{WH}"/>' for i in range(4)) +
            f'<rect x="158" y="134" width="108" height="14" rx="4" fill="{DEEP}"/></g><circle cx="212" cy="66" r="5" fill="{Y}"/></g></g>')
    badge = (f'<g transform="translate(252 140)"><g class="pr-badge"><circle r="15" fill="{TEAL}" stroke="{WH}" stroke-width="3.5"/>'
             f'<path class="pr-tick" d="M-6 .5l4 4L6.5-4.5" fill="none" stroke="{WH}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></g></g>')
    p = 'M100 100 C 120 40, 180 30, 212 80'
    coins = ''.join(f'<div class="pr-coin" style="offset-path: path(\'{p}\'); animation-delay: {d}s">{COIN}</div>' for d in (0.6, 1.4, 2.2))
    inner = (_stage(uid, w, h) + _spark(26, 40, .9, Y, 0) + _spark(150, 166, .6, TEAL, 1.1) + _spark(140, 24, .55, Y, 1.9)
             + f'<path d="{p}" fill="none" stroke="{TEAL}" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" opacity=".45"/>' + card + bank + badge)
    return _wrap(inner, w, h, size, coins)

def request_accepted(size=300, uid='ra', month='DEC', days=(4, 5, 6)):
    w, h = 280, 200
    cal = _cal_frame(uid, 36, 44, 132, 116, month, 'ra-cal')
    grid = ''
    for i in range(14):
        r, c = divmod(i, 7)
        n = i + 1
        x, y = 46 + c * 16.5, 82 + r * 32
        on = n in days
        k = list(days).index(n) if on else 0
        grid += (f'<rect class="{"ra-day" if on else ""}" style="animation-delay:{0.5 + k*0.2:.2f}s" x="{x:.1f}" y="{y}" width="14" height="24" rx="5" fill="{TEAL if on else MINT}"/>'
                 f'<text x="{x+7:.1f}" y="{y+16}" text-anchor="middle" font-family="{NF}" font-weight="800" font-size="8.5" fill="{WH if on else "#5E7175"}">{n}</text>')
    cal += grid + '</g>'
    guest = (f'<g class="ra-guest"><g class="ra-bump"><g filter="url(#{uid}s)"><circle cx="226" cy="74" r="24" fill="{WH}"/></g><circle cx="226" cy="74" r="20" fill="#F6C9A0"/>'
             f'<text x="226" y="81" text-anchor="middle" font-family="{NF}" font-weight="800" font-size="18" fill="{INK}">A</text></g></g>')
    badge = (f'<g transform="translate(244 98)"><g class="ra-badge"><circle r="13" fill="{TEAL}" stroke="{WH}" stroke-width="3.5"/>'
             f'<path class="ra-tick" d="M-5.5 .5l3.8 3.8L6-4" fill="none" stroke="{WH}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g></g>')
    p = 'M160 120 C 180 70, 196 60, 216 70'
    key = f'<div class="ra-key" style="offset-path: path(\'{p}\')">{KEY}</div>'
    inner = (_stage(uid, w, h) + _spark(24, 36, .9, Y, 0) + _spark(256, 160, .6, TEAL, 1.1) + _spark(196, 24, .55, Y, 1.9)
             + cal + guest + badge + _confetti(226, 70, 'ra-cf', 2.2))
    return _wrap(inner, w, h, size, key)

def request_declined(size=300, uid='rd', month='DEC', days=(4, 5, 6)):
    w, h = 280, 200
    cal = _cal_frame(uid, 74, 44, 132, 116, month, 'rd-cal')
    grid = ''
    for i in range(14):
        r, c = divmod(i, 7)
        n = i + 1
        x, y = 84 + c * 16.5, 82 + r * 32
        on = n in days
        grid += (f'<rect class="{"rd-day" if on else ""}" x="{x:.1f}" y="{y}" width="14" height="24" rx="5" fill="{TEAL if on else MINT}"/>'
                 f'<text x="{x+7:.1f}" y="{y+16}" text-anchor="middle" font-family="{NF}" font-weight="800" font-size="8.5" fill="{WH if on else "#5E7175"}">{n}</text>')
    cal += grid + '</g>'
    badge = (f'<g transform="translate(204 52)"><g class="rd-badge"><circle r="15" fill="{INK}" stroke="{WH}" stroke-width="3.5"/>'
             f'<path d="M-5-5l10 10M5-5l-10 10" stroke="{WH}" stroke-width="3" stroke-linecap="round"/></g></g>')
    inner = _stage(uid, w, h) + _spark(34, 40, .8, TEAL, 0) + _spark(250, 160, .5, TEAL, 1.1) + cal + badge
    return _wrap(inner, w, h, size)
