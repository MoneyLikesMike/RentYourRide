import SmartLink from './SmartLink';

type LinkItem = { label: string; to: string };

const COLUMNS: { title: string; links: LinkItem[] }[] = [
  {
    title: 'Rent',
    links: [
      { label: 'Find a ride', to: '/find-your-car' },
      { label: 'How it works', to: '/how-it-works' },
      { label: 'Protection and insurance', to: '/insurance' },
      { label: 'Help centre', to: '/insurance#faq' },
    ],
  },
  {
    title: 'Host',
    links: [
      { label: 'List your ride', to: '/profile/list-your-ride' },
      { label: 'Earnings and smart pricing', to: '/how-it-works' },
      { label: 'Host rules', to: '/terms-conditions?section=host-guidelines' },
      { label: 'Payouts', to: '/profile/trips/payouts' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', to: '/about' },
      { label: 'Learn', to: '/learn' },
      { label: 'News', to: '/news' },
      { label: 'Contact', to: '/contact' },
      { label: 'Get the app', to: '/download' },
    ],
  },
  {
    title: 'Policies',
    links: [
      { label: 'Terms of Service', to: '/terms-conditions?section=terms-of-service' },
      { label: 'Privacy Policy', to: '/terms-conditions?section=privacy' },
      { label: 'Cancellation policy', to: '/terms-conditions?section=cancelation' },
      { label: 'Fees and charges', to: '/terms-conditions?section=terms-of-service' },
    ],
  },
];

type Props = {
  /** Legal entity shown in the copyright line. Default matches the live site footer. */
  legalName?: string;
};

/** Four link columns plus the brand block with support email and phone. */
export default function SiteFooter({ legalName = 'RentYourRide Ltd.' }: Props) {
  return (
    <footer className="ui-footer">
      <div className="ui-footer__inner">
        <div className="ui-footer__cols">
          <div className="ui-footer__brand">
            <b>Rent Your Ride</b>
            <span>
              Experience more, together. Peer-to-peer car rental in Manitoba and Saskatchewan.
            </span>
            <span>
              <a href="mailto:support@rentyourride.ca">support@rentyourride.ca</a>
              <br />
              <a href="tel:+12049777677">204-977-7677</a>
            </span>
          </div>
          {COLUMNS.map((col) => (
            <nav key={col.title} className="ui-footer__col" aria-label={col.title}>
              <h2>{col.title}</h2>
              {col.links.map((l) => (
                <SmartLink key={l.label} href={l.to}>
                  {l.label}
                </SmartLink>
              ))}
            </nav>
          ))}
        </div>
        <div className="ui-footer__rule" />
        <div className="ui-footer__legal">
          <span>
            © {new Date().getFullYear()} {legalName} · Winnipeg, Manitoba
          </span>
          <span>Prices in CAD</span>
        </div>
      </div>
    </footer>
  );
}
