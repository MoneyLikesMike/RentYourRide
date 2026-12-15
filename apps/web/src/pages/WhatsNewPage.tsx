import type { ReactNode } from 'react';
import PageMeta, { SITE_ORIGIN } from '../components/PageMeta';
import { SiteFooter, useRegisterOwnChrome } from '../components/ui';
import { APP_STORE_URL } from '../constants/appStore';
import '../styles/whats-new.css';

/**
 * /whats-new — the full guide the "What's new" emails link to.
 * Design and copy: design/redesign/10-whats-new/index.html. Public, no sign-in.
 * It brings its own teal header, so the site header is not shown; the site footer is.
 */

const IMG = '/whats-new-images';

type Card = {
  title: string;
  text: ReactNode;
  /** The optional "Try it:" line. */
  tryIt?: ReactNode;
  app: ReactNode;
  web: ReactNode;
};

type Section = {
  id: string;
  eyebrow: string;
  before: string;
  mark: string;
  lead: string;
  image: string;
  cards: Card[];
};

function Mark({ children }: { children: string }) {
  return (
    <span className="wn-mark">
      {children}
      <span className="wn-mark__bar" aria-hidden="true" />
    </span>
  );
}

function Phone({ src, small, className }: { src: string; small?: boolean; className?: string }) {
  return (
    <div className={['wn-phone', small ? 'wn-phone--sm' : '', className ?? ''].filter(Boolean).join(' ')}>
      <div className="wn-phone__screen">
        <img className="wn-phone__img" src={`${IMG}/${src}`} alt="" />
      </div>
    </div>
  );
}

function WhereTo({ app, web }: { app: ReactNode; web: ReactNode }) {
  return (
    <div className="wn-where-to">
      <div className="wn-where-to__row">
        <span className="wn-where-to__tag">App</span>
        <span>{app}</span>
      </div>
      <div className="wn-where-to__row">
        <span className="wn-where-to__tag">Web</span>
        <span>{web}</span>
      </div>
    </div>
  );
}

function CardView({ card }: { card: Card }) {
  return (
    <div className="wn-card">
      <h3 className="wn-card__title">{card.title}</h3>
      <p className="wn-card__text">{card.text}</p>
      {card.tryIt ? (
        <p className="wn-card__try">
          <b>Try it:</b> {card.tryIt}
        </p>
      ) : null}
      <div className="wn-card__spacer" />
      <WhereTo app={card.app} web={card.web} />
    </div>
  );
}

const SECTIONS: Section[] = [
  {
    id: 'everyone',
    eyebrow: 'For everyone',
    before: 'A fresh start, for ',
    mark: 'all.',
    lead: 'The basics got simpler, whether you rent, host, or both.',
    image: 'AppHomeDark.png',
    cards: [
      {
        title: 'A new look, day and night',
        text: <>Cleaner screens, bigger text and fewer steps. The app and the website follow your device&apos;s light or dark setting automatically.</>,
        app: <>Automatic: switch your phone&apos;s appearance to change it</>,
        web: <>Automatic: follows your computer&apos;s setting</>,
      },
      {
        title: 'Sign up in three quick steps',
        text: <>Continue with Apple, Google or email. Your phone code fills itself in. Not ready for an account? Look around first.</>,
        app: <>Welcome screen › <b>Explore rides first</b></>,
        web: <><b>Sign up</b> or <b>Log in</b> at the top of any page</>,
      },
      {
        title: 'Verify only when you need to',
        text: <>Guests verify their driver&apos;s licence right before their first booking; hosts verify before publishing a ride. It&apos;s a secure ID check by Didit, and you come straight back to where you were.</>,
        app: <>Profile › <b>Add your driver&apos;s licence</b></>,
        web: <>Account menu › Profile › <b>verify your licence</b></>,
      },
    ],
  },
  {
    id: 'guests',
    eyebrow: 'For guests',
    before: 'Find it, book it, ',
    mark: 'go.',
    lead: 'Everything from search to return, in fewer taps.',
    image: 'AppResultsMap.png',
    cards: [
      {
        title: 'Smarter search and a map',
        text: <>Search by place with <b>Where to?</b>, pick up a recent search, or see rides as price pins on a map. Instant-book rides wear a yellow bolt.</>,
        tryIt: <>Filter by kilometres per day, make and model, year, colour, fuel type and transmission, or tap <b>Book instantly</b>.</>,
        app: <>Explore › <b>Where to?</b> · <b>Map</b> · <b>Filters</b> › More filters</>,
        web: <>Explore: the list and map sit side by side</>,
      },
      {
        title: 'Listings that tell you more',
        text: <>Each ride shows its own rating, trips and reviews, its features, an optional video, the kilometres included each day, the pickup area on a map, and any weekly or monthly discount the host offers.</>,
        app: <>Tap any ride</>,
        web: <>Click any ride</>,
      },
      {
        title: 'Book in a few taps',
        text: <>Choose <b>Pick up</b> or <b>Delivery</b> (with your address), add extras like Unlimited km, Prepaid fuel or Prepaid clean, and watch the price update as you go. With instant book, your trip is confirmed the moment you book.</>,
        tryIt: <>Waiting on your licence check? Your request is saved and goes to the host as soon as you&apos;re approved.</>,
        app: <>Ride › <b>Continue</b> › Review and request</>,
        web: <>Ride › <b>Continue</b> › checkout</>,
      },
      {
        title: 'Your trips, all in one place',
        text: <>Upcoming and Past tabs, a live progress bar, and quick buttons for Message, Directions, Extend and Get help. Your photos, agreement and receipts (with a PDF download) are saved with each trip.</>,
        tryIt: <>Need more time? Tap <b>Extend</b> on your trip and the host approves it.</>,
        app: <><b>Trips</b> tab › Guest</>,
        web: <><b>Trips</b> in the top menu</>,
      },
      {
        title: 'Guided check-in and return',
        text: <>Check-in opens 1 hour before pickup. Take 10 guided photos, read the short version of the agreement, then type your full name to sign. Returning takes 8 photos.</>,
        app: <>Trips › your trip › <b>Check in</b></>,
        web: <>Works in your phone&apos;s browser. On a computer, scan the QR code to continue on your phone.</>,
      },
      {
        title: 'A clear cancellation policy',
        text: <>Cancel for free more than 24 hours before pickup, or within 1 hour of booking for trips that start within 24 hours. You see your refund before you confirm.</>,
        app: <>Trips › your trip › <b>Cancel</b></>,
        web: <>Trips › your trip › <b>Cancel</b></>,
      },
    ],
  },
  {
    id: 'hosts',
    eyebrow: 'For hosts',
    before: 'Hosting, made ',
    mark: 'easier.',
    lead: 'More control over your rides, your calendar and your earnings.',
    image: 'TripsHosting.png',
    cards: [
      {
        title: 'Your rides',
        text: <>One home for every ride: earnings this month, and each ride as Listed, Snoozed or Draft. Snooze a ride until a date when you need a break.</>,
        app: <>Trips › Host › <b>Your rides</b></>,
        web: <><b>Host your ride</b> › <b>Your rides</b></>,
      },
      {
        title: 'List a ride in 8 guided steps',
        text: <>Scan or type your VIN to fill in the details, take 6 guided photos (plus an optional short video), then set features, price, extras, hours, instant book and payouts. Drafts save as you go.</>,
        tryIt: <>Smart pricing suggests a daily price you can adjust, with weekly and monthly discounts.</>,
        app: <>Your rides › <b>List another ride</b></>,
        web: <>Footer › <b>List your ride</b> (or <b>List your first ride</b> on Host your ride)</>,
      },
      {
        title: 'Calendar and requests',
        text: <>Tap a day to block it, and see same-day turnovers at a glance. Each request shows a reply countdown, the guest&apos;s rating and verified badges, and exactly what you&apos;ll earn.</>,
        tryIt: <>Reply within 8 hours (or before pickup, if that&apos;s sooner), or the request is cancelled.</>,
        app: <>Trips › Host › <b>Needs your reply</b> · ride › <b>Calendar</b></>,
        web: <>Host your ride › <b>Requests and trips</b> · <b>Calendar</b></>,
      },
      {
        title: 'Get paid when the trip ends',
        text: <>Payouts go out as soon as each trip ends, and trips longer than 7 days are paid weekly. The Payouts screen shows money on the way and your recent payouts.</>,
        app: <>Your rides › <b>Payouts</b></>,
        web: <>Host your ride › <b>Payouts</b></>,
      },
      {
        title: 'After-trip charges, your call',
        text: <>At the return inspection, choose whether to charge for extra kilometres, fuel, cleaning, smoking or pets, or a late return, with photos. You have 24 hours to send them; guests see every charge and can ask for help within 48 hours.</>,
        app: <>Trips › Host › the trip › <b>Return inspection</b></>,
        web: <>Host your ride › <b>Requests and trips</b> › the trip</>,
      },
      {
        title: 'Automatic messages',
        text: <>Set up messages that go to guests on their own, so check-in details arrive on time.</>,
        app: <><b>Messages</b> tab</>,
        web: <>Host your ride › <b>Automatic messages</b></>,
      },
    ],
  },
  {
    id: 'account',
    eyebrow: 'Your account',
    before: 'Everything else, ',
    mark: 'sorted.',
    lead: 'Your profile, payments, messages and help, rebuilt.',
    image: 'AppNightTripDay.png',
    cards: [
      {
        title: 'Profile and security',
        text: <>Edit your personal info, see your public profile, connect Apple or Google, and change your email, phone or password.</>,
        app: <><b>Profile</b> tab › Personal info · Login and security</>,
        web: <>Account menu › Profile › <b>Personal info</b> · <b>Login and security</b></>,
      },
      {
        title: 'Payments',
        text: <>Save your cards and choose a default. A card a trip still needs can&apos;t be removed by mistake.</>,
        app: <>Profile › <b>Payments</b></>,
        web: <>Account menu › <b>Payments</b></>,
      },
      {
        title: 'Invite friends',
        text: <>Give $25, get $25: share your invite and you and your friend each get travel credit.</>,
        app: <>Profile › <b>Invite friends</b></>,
        web: <>Account menu › <b>Invite friends</b> · <b>Travel credit</b></>,
      },
      {
        title: 'Messages',
        text: <>Search, filter and archive chats. Each chat pins its trip at the top, with quick replies and location sharing. Mute, report or block when you need to.</>,
        app: <><b>Messages</b> tab</>,
        web: <><b>Messages</b> in the top menu</>,
      },
      {
        title: 'Notifications',
        text: <>A notification inbox, plus switches for each type of update so you only get what you want.</>,
        app: <>Profile › <b>Notifications</b></>,
        web: <>The bell in the top menu · Profile › <b>Notifications</b></>,
      },
      {
        title: 'Help when you need it',
        text: <>Help articles by topic, help for the trip you&apos;re on, accident and breakdown steps, and <b>Message us</b> to reach our team.</>,
        app: <>Profile › <b>Help</b> · Trip › <b>Get help</b></>,
        web: <><b>Help centre</b> in the footer, or the chat button on any page</>,
      },
    ],
  },
];

const JUMPS: Array<[string, string]> = [
  ['everyone', 'For everyone'],
  ['guests', 'For guests'],
  ['hosts', 'For hosts'],
  ['account', 'Your account'],
];

export default function WhatsNewPage() {
  // The page has its own header, so there is no site header. The site footer (dark, link columns) sits under it;
  // registering here makes the app-level legacy footer step aside so a footer is not shown twice.
  useRegisterOwnChrome();

  return (
    <>
    <div className="wn">
      <PageMeta
        title="What's new on Rent Your Ride"
        description="Everything that's new on the Rent Your Ride app and website, for guests and hosts, and where to find it."
        canonical={`${SITE_ORIGIN}/whats-new`}
      />

      <div className="wn-head">
        <div className="wn-head__inner">
          <div className="wn-head__bar">
            <img className="wn-head__logo" src={`${IMG}/logo-teal.png`} alt="Rent Your Ride" />
            <a className="wn-getapp" href={APP_STORE_URL}>
              Get the app
            </a>
          </div>
          <div className="wn-hero">
            <div className="wn-hero__copy">
              <span className="wn-badge">The full guide</span>
              <h1 className="wn-hero__title">
                Everything that&apos;s <Mark>new.</Mark>
              </h1>
              <p className="wn-hero__lead">
                Every update to the Rent Your Ride app and website, what it does, and exactly where to find it.
              </p>
              <div className="wn-jump">
                {JUMPS.map(([id, label]) => (
                  <a key={id} className="wn-jump__btn" href={`#${id}`}>
                    {label}
                  </a>
                ))}
              </div>
            </div>
            <div className="wn-hero__phones">
              <Phone small src="AppHome.png" />
              <Phone small className="wn-hero__second" src="AppHomeDark.png" />
            </div>
          </div>
        </div>
      </div>

      <div className="wn-main">
        <div className="wn-where">
          <div className="wn-where__intro">
            <div className="wn-eyebrow-light">Where things live</div>
            <p className="wn-where__text">
              Use the same account on the app and the website. Your trips, rides and messages are in both.
            </p>
          </div>
          <div className="wn-where__box wn-where__box--app">
            <div className="wn-where__label">iPhone app</div>
            <div className="wn-where__line">
              Bottom bar: <b>Explore · Trips · Messages · Profile</b>
            </div>
          </div>
          <div className="wn-where__box wn-where__box--web">
            <div className="wn-where__label">www.rentyourride.ca</div>
            <div className="wn-where__line">
              Top menu: <b>Explore · Trips · Host your ride · Messages</b>, the bell, and your photo for the Account menu
            </div>
          </div>
        </div>

        {SECTIONS.map((s) => (
          <section key={s.id} id={s.id} className="wn-section">
            <div className="wn-section__side">
              <div className="wn-eyebrow">{s.eyebrow}</div>
              <h2 className="wn-section__title">
                {s.before}
                <Mark>{s.mark}</Mark>
              </h2>
              <p className="wn-section__lead">{s.lead}</p>
              <div>
                <Phone src={s.image} />
              </div>
            </div>
            <div className="wn-cards">
              {s.cards.map((card) => (
                <CardView key={card.title} card={card} />
              ))}
            </div>
          </section>
        ))}

        <div className="wn-next">
          <span className="wn-badge wn-badge--yellow">Coming next</span>
          <h2 className="wn-next__title">Apple Pay and Google Pay</h2>
          <p className="wn-next__text">
            Pay with Apple Pay in the iPhone app and on the website, or Google Pay on the website. Guests will also
            get a notification the moment a host accepts, declines or a request expires.
          </p>
        </div>
        <p className="wn-foot">
          Questions? Tap <b>Message us</b> in Help, or email{' '}
          <a href="mailto:support@rentyourride.ca">support@rentyourride.ca</a>.
          <br />
          RentYourRide Ltd.
        </p>
      </div>
    </div>
    <SiteFooter />
    </>
  );
}
