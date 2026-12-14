/**
 * Shared layout for every transactional email (design/redesign/08-emails/EMAILS.md).
 *
 * Emails are plain table-based HTML with inline styles, built from these helpers by `build.mjs`.
 * Variables are Pinpoint Handlebars ({{Var.Name}}). The only helper used is {{#eq Var ''}}…{{else}}…{{/eq}},
 * which every legacy template already relies on. Pinpoint drops an email if a variable the template uses is
 * missing, so builders must always set every variable (use '' for "not applicable").
 *
 * Common variables that PinpointService adds to every send (see common-email-vars.ts):
 *   Url.Home Url.Assets Url.Fonts Url.Help Url.Contact Url.NotificationSettings
 *   Url.CancellationPolicy Url.GuestGuidelines Url.HostGuidelines Url.Terms
 */

export const COLORS = {
  page: '#F4F6F8',
  card: '#E2F2F2',
  white: '#FFFFFF',
  body: '#3E5F66',
  ink: '#17252A',
  muted: '#6B8186',
  teal: '#3AAFA9',
  tealDark: '#2B7A78',
  mintLine: '#CDE9E8',
  calloutMint: '#F3FBFB',
  calloutMintBorder: '#BFE3E1',
  calloutOrange: '#FFF1E6',
  calloutOrangeBorder: '#F7C9A6',
  calloutOrangeText: '#7A3410',
  orangeLine: '#F5B86C',
  pillBorder: '#C9E3E2',
};

// apps/web/src/constants/appStore.ts (it notes the app is iOS only). The Google Play listing is the one every
// existing email already links; the design asks for both badges, so it stays until Michael decides.
export const APP_STORE_URL = 'https://apps.apple.com/us/app/rent-your-ride/id1495074000';
export const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.rentyourrideca';

const FONT = "Nunito, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const S = (o) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';');

/** A row/section that disappears when `variable` is empty. */
export const whenSet = (variable, html) => `{{#eq ${variable} ''}}{{else}}${html}{{/eq}}`;
/** html shown only when `variable` is empty. */
export const whenEmpty = (variable, html) => `{{#eq ${variable} ''}}${html}{{/eq}}`;

const block = (inner, { pad = 18, align = 'center' } = {}) =>
  `<tr><td align="${align}" style="padding:0 36px ${pad}px 36px;" class="px">${inner}</td></tr>`;

/* ----------------------------- body blocks ----------------------------- */

/** Centred paragraph. `html` may contain {{Vars}}, <b>, <a>. */
export const text = (html, opts = {}) =>
  block(
    `<p style="${S({ margin: 0, 'font-family': FONT, 'font-size': '16px', 'line-height': '1.6', color: COLORS.body, 'text-align': 'center' })}">${html}</p>`,
    opts,
  );

export const small = (html) =>
  block(
    `<p style="${S({ margin: 0, 'font-family': FONT, 'font-size': '14px', 'line-height': '1.5', color: COLORS.muted, 'text-align': 'center' })}">${html}</p>`,
  );

export const link = (label, href, extra = '') =>
  `<a href="${href}" target="_blank" style="${S({ color: COLORS.tealDark, 'font-weight': 800, 'text-decoration': 'none' })}" ${extra}>${label}</a>`;

/** Plain underlined inline link (used in policy lines and text). */
export const inlineLink = (label, href) =>
  `<a href="${href}" target="_blank" style="${S({ color: COLORS.muted, 'text-decoration': 'underline' })}">${label}</a>`;

const whiteCard = (inner) =>
  block(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.white}" style="${S({ background: COLORS.white, 'border-radius': '16px' })}"><tr><td style="padding:16px 20px;">${inner}</td></tr></table>`,
    {},
  );

/**
 * A key/value row. `value` may be a {{Var}} or text. Pass `optional: '{{Var}} name'` to hide the row
 * when that variable is ''.
 */
export const row = (label, value, { optional } = {}) => {
  const html = `<tr><td align="left" valign="top" style="${S({ 'font-family': FONT, 'font-size': '14px', 'font-weight': 600, color: COLORS.muted, padding: '7px 12px 7px 0', 'line-height': '1.4' })}">${label}</td><td align="right" valign="top" style="${S({ 'font-family': FONT, 'font-size': '14px', 'font-weight': 800, color: COLORS.ink, padding: '7px 0', 'line-height': '1.4', 'text-align': 'right' })}">${value}</td></tr>`;
  return optional ? whenSet(optional, html) : html;
};

const rows = (items) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items.join('')}</table>`;

/** Vehicle header used by trip cards: cover photo (hidden when there is none), name and trip code. */
const vehicleHeader = ({ name = '{{Vehicle.Model}}', sub = 'Trip {{Booking.TripCode}}', cover = 'Vehicle.CoverImage' } = {}) => {
  const photo = whenSet(
    cover,
    `<td width="92" valign="middle" style="padding:0 14px 0 0;"><img src="{{${cover}}}" width="92" height="66" alt="" style="${S({ display: 'block', width: '92px', height: '66px', 'border-radius': '12px', 'object-fit': 'cover', border: 0 })}"></td>`,
  );
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${photo}<td valign="middle" align="left" style="font-family:${FONT};"><div style="${S({ 'font-size': '17px', 'font-weight': 800, color: COLORS.ink, 'line-height': '1.3' })}">${name}</div>${sub ? `<div style="${S({ 'font-size': '13px', color: COLORS.muted, 'line-height': '1.5' })}">${sub}</div>` : ''}</td></tr></table>`;
};

const divider = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="1" style="height:1px;line-height:1px;font-size:1px;background:${COLORS.mintLine};margin:0;" bgcolor="${COLORS.mintLine}">&nbsp;</td></tr></table>`;
const spacer = (h) => `<div style="height:${h}px;line-height:${h}px;font-size:${h}px;">&nbsp;</div>`;

/**
 * White trip card. `header: false` skips the vehicle header; `header: {name, sub}` customises it.
 * `rows`: array of row() strings (label/value pairs).
 */
export const tripCard = ({ header = {}, rows: items = [] } = {}) =>
  whiteCard(
    `${header === false ? '' : vehicleHeader(header)}${header === false || !items.length ? '' : spacer(10) + divider + spacer(4)}${items.length ? rows(items) : ''}`,
  );

/** Plain white card of rows with no vehicle header (reviews, security, payouts…). */
export const infoCard = (items) => whiteCard(rows(items));

/** White card with arbitrary inner HTML (use sparingly). */
export const customCard = (inner) => whiteCard(inner);

/**
 * Price box. `lines`: row() strings; `total`: [label, value]. A 2px mint line sits above the total.
 * Hosts: label the fee line "Service fee" (minus) and the total "You earn". Guests: "Trip fee".
 */
export const priceBox = ({ lines, total }) =>
  whiteCard(
    `<div style="${S({ 'font-family': FONT, 'font-size': '13px', 'font-weight': 800, color: COLORS.tealDark, 'letter-spacing': '0.06em', 'text-transform': 'uppercase', padding: '0 0 6px 0' })}">Price details</div>${rows(lines)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td colspan="2" height="2" style="height:2px;line-height:2px;font-size:2px;background:${COLORS.mintLine};" bgcolor="${COLORS.mintLine}">&nbsp;</td></tr><tr><td align="left" style="${S({ 'font-family': FONT, 'font-size': '16px', 'font-weight': 800, color: COLORS.ink, padding: '10px 12px 0 0' })}">${total[0]}</td><td align="right" style="${S({ 'font-family': FONT, 'font-size': '16px', 'font-weight': 800, color: COLORS.ink, padding: '10px 0 0 0', 'text-align': 'right' })}">${total[1]}</td></tr></table>`,
  );

/* Standard guest / host price lines built from the shared booking variables (see booking-context.ts). */
const optionalRow = (label, variable) => row(label, `{{${variable}}}`, { optional: variable });

/** Guest price box for a booking. Extras and discount rows appear only when the booking has them. */
export const guestPriceBox = ({ totalLabel = 'Total', totalValue = '{{Booking.GuestPayTotal}}' } = {}) =>
  priceBox({
    lines: [
      row('{{Booking.PricePerDay}} × {{Booking.TripDaysLabel}}', '{{Booking.BaseTripSubtotal}}'),
      row('{{Booking.DiscountLabel}}', '{{Booking.DiscountAmount}}', { optional: 'Booking.DiscountAmount' }),
      optionalRow('Unlimited kms', 'Booking.ExtraKms'),
      optionalRow('Pre-paid fuel', 'Booking.ExtraFuel'),
      optionalRow('Pre-paid clean', 'Booking.ExtraClean'),
      optionalRow('Delivery', 'Booking.ExtraDelivery'),
      row('Trip fee', '{{Booking.TripFee}}'),
    ],
    total: [totalLabel, totalValue],
  });

/** Host price box: service fee as a minus line, "You earn" as the total. */
export const hostPriceBox = () =>
  priceBox({
    lines: [
      row('{{Booking.PricePerDay}} × {{Booking.TripDaysLabel}}', '{{Booking.BaseTripSubtotal}}'),
      row('{{Booking.DiscountLabel}}', '{{Booking.DiscountAmount}}', { optional: 'Booking.DiscountAmount' }),
      optionalRow('Unlimited kms', 'Booking.ExtraKms'),
      optionalRow('Pre-paid fuel', 'Booking.ExtraFuel'),
      optionalRow('Pre-paid clean', 'Booking.ExtraClean'),
      optionalRow('Delivery', 'Booking.ExtraDelivery'),
      row('Service fee', '{{Booking.ServiceFeeMinus}}'),
    ],
    total: ['You earn', '{{Booking.HostRecieveTotal}}'],
  });

/** Callout. kind: 'info' (mint) | 'warn' (orange). */
export const callout = (kind, html) => {
  const warn = kind === 'warn';
  return block(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${warn ? COLORS.calloutOrange : COLORS.calloutMint}" style="${S({ background: warn ? COLORS.calloutOrange : COLORS.calloutMint, border: `1px solid ${warn ? COLORS.calloutOrangeBorder : COLORS.calloutMintBorder}`, 'border-radius': '14px' })}"><tr><td align="left" style="${S({ padding: '14px 18px', 'font-family': FONT, 'font-size': '15px', 'line-height': '1.55', color: warn ? COLORS.calloutOrangeText : COLORS.body })}">${html}</td></tr></table>`,
  );
};

/** Numbered steps card: 1 · … 2 · … */
export const steps = (items) =>
  whiteCard(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items
      .map(
        (t, i) =>
          `<tr><td width="30" valign="top" style="padding:6px 10px 6px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" width="22" height="22" bgcolor="#D5EEEC" style="${S({ width: '22px', height: '22px', 'border-radius': '11px', background: '#D5EEEC', 'font-family': FONT, 'font-size': '12px', 'font-weight': 800, color: COLORS.tealDark, 'text-align': 'center', 'line-height': '22px' })}">${i + 1}</td></tr></table></td><td align="left" valign="top" style="${S({ 'font-family': FONT, 'font-size': '15px', 'line-height': '1.5', color: COLORS.body, padding: '6px 0' })}">${t}</td></tr>`,
      )
      .join('')}</table>`,
  );

/**
 * White card of stacked items: a bold title and a sentence under it. For rules that are too long for a
 * label/value row (e.g. "Extend now" / "Return late" on a late notice).
 */
export const infoStack = (items) =>
  whiteCard(
    items
      .map(
        ([title, body], i) =>
          `${i ? `<div style="height:1px;line-height:1px;font-size:1px;background:${COLORS.mintLine};margin:10px 0;">&nbsp;</div>` : ''}<div style="${S({ 'font-family': FONT, 'font-size': '15px', 'font-weight': 800, color: COLORS.ink, 'text-align': 'left' })}">${title}</div><div style="${S({ 'font-family': FONT, 'font-size': '14px', 'line-height': '1.5', color: COLORS.body, 'text-align': 'left', 'padding-top': '2px' })}">${body}</div>`,
      )
      .join(''),
  );

/** Big one-off value card, e.g. a verification code. */
export const codeCard = (valueHtml) =>
  whiteCard(
    `<div style="${S({ 'font-family': FONT, 'font-size': '36px', 'font-weight': 800, 'letter-spacing': '0.25em', color: COLORS.ink, 'text-align': 'center', padding: '6px 0 6px 0.25em' })}">${valueHtml}</div>`,
  );

/** Quote card used for reviews: stars + quote + attribution. */
export const reviewCard = ({ stars = '{{Review.Stars}}', quote = '{{Review.Comment}}', by = '{{Review.By}}' } = {}) =>
  whiteCard(
    `<div style="${S({ 'font-family': FONT, 'font-size': '24px', color: COLORS.orangeLine, 'letter-spacing': '0.1em', 'text-align': 'center' })}">${stars}</div>${whenSet(
      'Review.Comment',
      `<div style="${S({ 'font-family': FONT, 'font-size': '16px', 'line-height': '1.55', color: COLORS.ink, 'text-align': 'center', padding: '8px 0 0 0', 'font-style': 'italic' })}">“${quote}”</div><div style="${S({ 'font-family': FONT, 'font-size': '14px', 'font-weight': 800, color: COLORS.muted, 'text-align': 'center', padding: '6px 0 0 0' })}">— ${by}</div>`,
    )}`,
  );

/** Message bubble card: initial avatar + name + message. */
export const messageCard = ({ initial = '{{Sender.Initial}}', name = '{{Sender.FirstName}}', message = '{{Message.Text}}' } = {}) =>
  whiteCard(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="44" valign="top" style="padding:0 12px 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" width="40" height="40" bgcolor="${COLORS.teal}" style="${S({ width: '40px', height: '40px', 'border-radius': '20px', background: COLORS.teal, 'font-family': FONT, 'font-size': '17px', 'font-weight': 800, color: '#FFFFFF', 'text-align': 'center', 'line-height': '40px' })}">${initial}</td></tr></table></td><td align="left" valign="top" style="font-family:${FONT};"><div style="${S({ 'font-size': '15px', 'font-weight': 800, color: COLORS.ink })}">${name}</div><div style="${S({ 'font-size': '15px', 'line-height': '1.55', color: COLORS.body, padding: '4px 0 0 0' })}">${message}</div></td></tr></table>`,
  );

/* ------------------------------ buttons ------------------------------ */

const pillWidth = (label) => Math.max(150, Math.round(label.replace(/\{\{[^}]*\}\}/g, 'XXXXXXXX').length * 10 + 68));

/**
 * Bulletproof pill button (VML roundrect for Outlook, padded <a> everywhere else).
 * `primary` false = white pill with a #C9E3E2 border (Decline).
 */
const pill = (label, href, { primary = true, cta = 'main' } = {}) => {
  const w = pillWidth(label);
  const fill = primary ? COLORS.teal : COLORS.white;
  const color = primary ? '#FFFFFF' : COLORS.ink;
  const stroke = primary ? 'false' : 'true';
  return `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:50px;v-text-anchor:middle;width:${w}px;" arcsize="50%" strokecolor="${COLORS.pillBorder}" strokeweight="2px" stroked="${stroke}" fillcolor="${fill}"><w:anchorlock/><center style="color:${color};font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${label}</center></v:roundrect><![endif]--><!--[if !mso]><!-- --><a href="${href}" target="_blank" data-cta="${cta}" style="${S({ display: 'inline-block', background: fill, color, 'font-family': FONT, 'font-size': '16px', 'font-weight': 800, 'line-height': '20px', padding: '15px 34px', 'border-radius': '999px', 'text-decoration': 'none', border: `2px solid ${primary ? COLORS.teal : COLORS.pillBorder}`, 'text-align': 'center' })}">${label}</a><!--<![endif]-->`;
};

/**
 * The main call to action, plus an optional second link under it.
 *   button('View your trip', '{{Url.Trip}}', { secondary: ['Message {{Host.FirstName}}', '{{Url.Messages}}'] })
 *   buttonPair(['Accept', href1], ['Decline', href2], { secondary: [...] })
 */
export const button = (label, href, { secondary } = {}) =>
  block(
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td align="center" style="${S({ 'border-radius': '999px', 'box-shadow': '0 6px 14px rgba(58,175,169,0.28)' })}">${pill(label, href)}</td></tr></table>${secondary ? secondaryLink(secondary) : ''}`,
    { pad: 14 },
  );

/** Link under the main button. A third item names a variable: the link is hidden when that variable is ''. */
const secondaryLink = ([label, href, optional]) => {
  const html = `<div style="${S({ 'padding-top': '14px', 'font-family': FONT, 'font-size': '14px', 'text-align': 'center' })}">${link(label, href, 'data-cta="link"')}</div>`;
  return optional ? whenSet(optional, html) : html;
};

export const buttonPair = ([l1, h1], [l2, h2], { secondary } = {}) =>
  block(
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" class="btn-pair"><tr><td align="center" style="padding:0 6px;">${pill(l1, h1, { primary: true, cta: 'main' })}</td><td align="center" style="padding:0 6px;">${pill(l2, h2, { primary: false, cta: 'main' })}</td></tr></table>${secondary ? secondaryLink(secondary) : ''}`,
    { pad: 14 },
  );

/** Policy line under a 1.5px orange rule (shown above the road picture). */
export const policyLine = (html) =>
  `<tr><td align="center" style="padding:6px 36px 6px 36px;" class="px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="${S({ 'border-top': `1.5px solid ${COLORS.orangeLine}`, padding: '14px 0 0 0', 'font-family': FONT, 'font-size': '13px', 'line-height': '1.55', color: COLORS.muted, 'text-align': 'center' })}">${html}</td></tr></table></td></tr>`;

/* ------------------------------ page ------------------------------ */

const titleBlock = ({ image, alt }) =>
  `<tr><td align="center" style="padding:0 0 14px 0;"><img src="{{Url.Assets}}/titles/${image}.png" width="600" alt="${alt}" style="${S({ display: 'block', width: '100%', 'max-width': '600px', height: 'auto', border: 0 })}"></td></tr>`;

const footer = () => `<tr><td align="center" style="padding:6px 36px 30px 36px;" class="px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="left" style="padding:0 0 10px 0;"><a href="{{Url.Home}}" target="_blank"><img src="{{Url.Assets}}/logo-footer.png" width="96" alt="Rent Your Ride" style="display:block;width:96px;height:auto;border:0;"></a></td></tr>
<tr><td align="left" style="${S({ 'font-family': FONT, 'font-size': '13px', 'line-height': '1.6', color: COLORS.muted })}"><b style="color:${COLORS.body};">Rent Your Ride</b> · <a href="{{Url.Contact}}" target="_blank" style="color:${COLORS.muted};text-decoration:none;">800-136 Market Ave, Winnipeg, Manitoba R3B 3N2, Canada</a><br>You’re getting this because you have a Rent Your Ride account.</td></tr>
<tr><td align="left" style="padding:12px 0 12px 0;"><a href="${APP_STORE_URL}" target="_blank" style="text-decoration:none;"><img src="{{Url.Assets}}/badge-app-store.png" height="36" alt="Download on the App Store" style="height:36px;width:auto;border:0;"></a>&nbsp;&nbsp;<a href="${GOOGLE_PLAY_URL}" target="_blank" style="text-decoration:none;"><img src="{{Url.Assets}}/badge-google-play.png" height="36" alt="Get it on Google Play" style="height:36px;width:auto;border:0;"></a></td></tr>
<tr><td align="left" style="${S({ 'font-family': FONT, 'font-size': '13px', 'font-weight': 800 })}"><a href="{{Url.Help}}" target="_blank" style="color:${COLORS.tealDark};text-decoration:none;">Help centre</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="{{Url.Contact}}" target="_blank" style="color:${COLORS.tealDark};text-decoration:none;">Contact support</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="{{Url.NotificationSettings}}" target="_blank" style="color:${COLORS.tealDark};text-decoration:none;">Notification settings</a></td></tr>
</table></td></tr>`;

/**
 * Whole email.
 *  title: { image: 'BookingRequestHost', alt: '…' }   (titles/<Id>.png, every email has one)
 *  body:  array of block strings
 *  policy: policy line HTML (above the road picture) or null
 */
export function page({ subject, preheader, title, body, policy = null }) {
  const pre = `${preheader}${'&zwnj;&nbsp;'.repeat(40)}`;
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${subject}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><style>td,th,div,p,a,h1,h2,h3{font-family:Arial,sans-serif !important;}</style><![endif]-->
<style type="text/css">
@font-face{font-family:'Nunito';font-style:normal;font-weight:400;src:url('{{Url.Fonts}}/nunito-latin-400-normal.woff2') format('woff2');}
@font-face{font-family:'Nunito';font-style:normal;font-weight:600;src:url('{{Url.Fonts}}/nunito-latin-600-normal.woff2') format('woff2');}
@font-face{font-family:'Nunito';font-style:normal;font-weight:800;src:url('{{Url.Fonts}}/nunito-latin-800-normal.woff2') format('woff2');}
html,body{margin:0 !important;padding:0 !important;width:100% !important;}
body{-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;}
img{-ms-interpolation-mode:bicubic;}
a[x-apple-data-detectors]{color:inherit !important;text-decoration:none !important;}
@media only screen and (max-width:620px){
  .wrap{width:100% !important;border-radius:0 !important;}
  .px{padding-left:20px !important;padding-right:20px !important;}
  .btn-pair td{display:block !important;padding:6px 0 !important;}
}
</style>
</head>
<body style="margin:0;padding:0;background:${COLORS.page};">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${pre}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.page}" style="background:${COLORS.page};">
<tr><td align="center" style="padding:24px 8px;">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.card}" style="width:600px;max-width:600px;background:${COLORS.card};border-radius:14px;">
<tr><td align="center" style="padding:0;border-radius:14px 14px 0 0;"><a href="{{Url.Home}}" target="_blank"><img src="{{Url.Assets}}/header.png" width="600" height="150" alt="Rent Your Ride" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:14px 14px 0 0;"></a></td></tr>
${titleBlock({ image: title.image, alt: title.alt })}
${body.join('\n')}
${policy ? policyLine(policy) : ''}
<tr><td align="center" style="padding:14px 20px 0 20px;"><img src="{{Url.Assets}}/road.png" width="560" alt="" style="display:block;width:100%;max-width:560px;height:auto;border:0;"></td></tr>
${footer()}
</table>
</td></tr>
</table>
</body>
</html>
`;
}
