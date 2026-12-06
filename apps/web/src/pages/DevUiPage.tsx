import { useEffect, useState, type ReactNode } from 'react';
import PageMeta from '../components/PageMeta';
import '../styles/dev-ui.css';
import {
  Avatar,
  BoltIcon,
  Button,
  Card,
  Checkbox,
  Chip,
  ChipGroup,
  CodeInput,
  Dialog,
  IconButton,
  Illustration,
  ListGroup,
  ListingCard,
  ListRow,
  Logo,
  Note,
  Pill,
  Radio,
  Segmented,
  SideNav,
  SiteFooter,
  SiteHeader,
  Skeleton,
  StateScreen,
  TabBar,
  TextField,
  Toggle,
  BellIcon,
  CheckIcon,
  CloseIcon,
  ErrorIcon,
  HeartIcon,
  MessagesIcon,
  SearchIcon,
  TripsIcon,
  AppleLogoIcon,
  GoogleLogoIcon,
  useRegisterOwnChrome,
} from '../components/ui';
import { ART_HTML, type ArtName } from '../components/illustrations/art.generated';

type Theme = 'light' | 'dark';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="devui-section">
      <h2 className="devui-h2">{title}</h2>
      <div className="devui-stack">{children}</div>
    </section>
  );
}

function Row({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div>
      {label ? <div className="devui-label">{label}</div> : null}
      <div className="devui-row">{children}</div>
    </div>
  );
}

const SWATCHES = [
  ['bg', '--ui-bg'],
  ['surface', '--ui-surface'],
  ['fill', '--ui-fill'],
  ['page', '--ui-page'],
  ['text', '--ui-text'],
  ['text-2', '--ui-text-2'],
  ['text-3', '--ui-text-3'],
  ['sep', '--ui-sep'],
  ['primary', '--ui-primary'],
  ['link', '--ui-link'],
  ['success', '--ui-success'],
  ['error', '--ui-error'],
  ['yellow', '--ui-yellow'],
  ['dark', '--ui-dark'],
] as const;

function Showcase({ theme }: { theme: Theme }) {
  const [dialog, setDialog] = useState(false);
  const [sheetDialog, setSheetDialog] = useState(false);
  const [checked, setChecked] = useState(false);
  const [on, setOn] = useState(true);
  const [radio, setRadio] = useState('card');
  const [chip, setChip] = useState<string | null>('suv');
  const [multi, setMulti] = useState<string[]>(['ev']);
  const [seg, setSeg] = useState('active');
  const [code, setCode] = useState('123');
  const [fav, setFav] = useState(true);
  const [pw, setPw] = useState('hunter22!');
  const [email, setEmail] = useState('amara@example.com');

  return (
    <div className="devui-panel" data-theme={theme}>
      <h1 className="devui-h1">{theme === 'light' ? 'Light' : 'Dark'}</h1>

      <Section title="Type and colour">
        <div>
          <div style={{ font: '400 40px/1.1 var(--ui-font-display)' }}>Experience more, together.</div>
          <div style={{ font: '400 24px/1.2 var(--ui-font-display)', marginTop: 8 }}>$89 / day</div>
          <div style={{ font: '800 17px/24px var(--ui-font)', marginTop: 8 }}>Nunito 800 body strong</div>
          <div style={{ font: '600 15px/22px var(--ui-font)', color: 'var(--ui-text-2)' }}>
            Nunito 600 secondary text, hints and labels.
          </div>
        </div>
        <div className="devui-swatches">
          {SWATCHES.map(([name, v]) => (
            <div key={name} className="devui-swatch">
              <span style={{ background: `var(${v})` }} />
              {name}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Buttons">
        <Row label="Variants (md, 54px)">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="dark" icon={<AppleLogoIcon />}>
            Continue with Apple
          </Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Delete</Button>
          <Button variant="link">Forgot password?</Button>
        </Row>
        <Row label="Small (44px), white, icon, loading, disabled">
          <Button size="sm">Sign up</Button>
          <Button size="sm" variant="secondary">
            Cancel
          </Button>
          <Button variant="secondary" icon={<GoogleLogoIcon />}>
            Continue with Google
          </Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <span style={{ background: 'var(--ui-night-road)', padding: 12, borderRadius: 999 }}>
            <Button variant="white" size="sm">
              White on photo
            </Button>
          </span>
        </Row>
        <Button full>Full width</Button>
        <Row label="IconButton (40px)">
          <IconButton label="Search">
            <SearchIcon />
          </IconButton>
          <IconButton label="Notifications" badge>
            <BellIcon />
          </IconButton>
          <IconButton label="Messages" badge={3}>
            <MessagesIcon />
          </IconButton>
          <IconButton label="Close" plain>
            <CloseIcon />
          </IconButton>
          <IconButton label="Save" disabled>
            <HeartIcon />
          </IconButton>
        </Row>
      </Section>

      <Section title="Fields">
        <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField
          label="First name"
          placeholder="First name"
          hint="Exactly as it appears on your driver's licence"
        />
        <TextField
          label="Password"
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          hint="At least 8 characters"
        />
        <TextField label="Postal code" defaultValue="R3C 0A1" error="Enter a valid postal code" />
        <TextField label="Daily price" defaultValue="89" right="CAD" />
        <TextField label="About your ride" multiline rows={3} placeholder="Tell guests what makes it special" />
        <TextField label="Disabled" defaultValue="Locked" disabled />
        <div>
          <div className="devui-label">CodeInput</div>
          <CodeInput value={code} onChange={setCode} />
        </div>
        <div>
          <div className="devui-label">CodeInput error</div>
          <CodeInput value="482915" onChange={() => undefined} error />
        </div>
      </Section>

      <Section title="Selection">
        <Checkbox checked={checked} onChange={setChecked}>
          I agree to the{' '}
          <a className="ui-link" href="/terms-conditions?section=terms-of-service">
            Terms of Service
          </a>{' '}
          and{' '}
          <a className="ui-link" href="/terms-conditions?section=privacy">
            Privacy Policy
          </a>
        </Checkbox>
        <Checkbox checked={false} onChange={() => undefined} error>
          Required, with error
        </Checkbox>
        <Row label="Toggle">
          <Toggle label="Push notifications" checked={on} onChange={setOn} />
          <Toggle label="Off" checked={false} onChange={() => undefined} />
          <Toggle label="Disabled" checked disabled onChange={() => undefined} />
        </Row>
        <div className="devui-stack" style={{ gap: 10 }}>
          <Radio name={`pay-${theme}`} value="card" checked={radio === 'card'} onChange={setRadio} title="Visa ending 4242" sub="Expires 08/28" />
          <Radio name={`pay-${theme}`} value="apple" checked={radio === 'apple'} onChange={setRadio} title="Apple Pay" />
        </div>
        <ChipGroup
          label="Vehicle type"
          value={chip}
          onChange={setChip}
          options={[
            { value: 'suv', label: 'SUV' },
            { value: 'sedan', label: 'Sedan' },
            { value: 'truck', label: 'Truck' },
          ]}
        />
        <ChipGroup
          multiple
          label="Features"
          value={multi}
          onChange={setMulti}
          options={[
            { value: 'ev', label: 'Electric', icon: <BoltIcon size={16} /> },
            { value: 'awd', label: 'AWD' },
            { value: 'pets', label: 'Pet friendly' },
          ]}
        />
        <Row>
          <Chip>Plain chip</Chip>
          <Chip selected icon={<CheckIcon size={14} />}>
            Selected
          </Chip>
        </Row>
        <Segmented
          label="Trips"
          value={seg}
          onChange={setSeg}
          options={[
            { value: 'requests', label: 'Requests', count: 2 },
            { value: 'active', label: 'Active' },
            { value: 'history', label: 'History' },
          ]}
        />
      </Section>

      <Section title="Cards, lists, pills, notes">
        <Card padding="pad">
          <b style={{ font: '400 24px/32px var(--ui-font-display)' }}>Card, 40px padding</b>
          <p style={{ margin: '8px 0 0', color: 'var(--ui-text-2)', font: '600 15px/22px var(--ui-font)' }}>
            Surface with the soft card shadow.
          </p>
        </Card>
        <ListGroup>
          <ListRow icon={<TripsIcon />} title="Upcoming trips" sub="2 active" chevron href="/profile/trips" />
          <ListRow icon={<BellIcon />} title="Notifications" right={<Toggle label="Notifications" checked={on} onChange={setOn} />} />
          <ListRow icon={<HeartIcon />} title="Favourites" right={<Pill tone="mint">3 saved</Pill>} chevron onClick={() => undefined} />
        </ListGroup>
        <Row label="Pills">
          <Pill tone="mint">Booked</Pill>
          <Pill tone="yellow">Pending</Pill>
          <Pill tone="grey">Completed</Pill>
          <Pill tone="red">Declined</Pill>
          <Pill tone="dark">Host</Pill>
        </Row>
        <Note title="Heads up">Your licence is still being verified.</Note>
        <Note tone="warning" title="Almost there">Add a payout method to get paid.</Note>
        <Note tone="error" title="Card declined">Try another card or contact your bank.</Note>
      </Section>

      <Section title="Dialog and toast">
        <Row>
          <Button size="sm" onClick={() => setDialog(true)}>
            Open dialog
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setSheetDialog(true)}>
            Open (not dismissible)
          </Button>
        </Row>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Verify your phone" theme={theme}>
          <p style={{ margin: '0 0 18px', font: '600 15px/22px var(--ui-font)', color: 'var(--ui-text-2)' }}>
            Centred on desktop, bottom sheet on phones. Esc and the scrim close it.
          </p>
          <Button full onClick={() => setDialog(false)}>
            Done
          </Button>
        </Dialog>
        <Dialog open={sheetDialog} onClose={() => setSheetDialog(false)} title="One last thing" dismissible={false} theme={theme}>
          <Checkbox checked={checked} onChange={setChecked}>
            I agree to the Terms of Service
          </Checkbox>
          <div style={{ height: 16 }} />
          <Button full disabled={!checked} onClick={() => setSheetDialog(false)}>
            Agree and continue
          </Button>
          <div style={{ height: 8 }} />
          <Button full variant="ghost" onClick={() => setSheetDialog(false)}>
            Cancel
          </Button>
        </Dialog>
        <div className="devui-static-toasts">
          <div className="ui-toast" style={{ animation: 'none' }}>
            <span className="ui-toast__icon">
              <CheckIcon size={14} />
            </span>
            You're booked!
          </div>
          <div className="ui-toast ui-toast--error" style={{ animation: 'none' }}>
            <span className="ui-toast__icon">
              <ErrorIcon size={14} />
            </span>
            Couldn't save. Try again.
          </div>
        </div>
      </Section>

      <Section title="Avatar and skeleton">
        <Row>
          <Avatar firstName="Amara" lastName="Okoye" size={56} />
          <Avatar firstName="Dana" lastName="Host" size={40} />
          <Avatar firstName="Sam" lastName="Lee" size={32} />
        </Row>
        <Skeleton height={20} width="60%" />
        <Skeleton height={120} radius={24} />
        <Row>
          <Skeleton width={48} height={48} radius="circle" />
          <Skeleton width={120} height={44} radius="pill" />
        </Row>
      </Section>

      <Section title="ListingCard">
        <div className="devui-cards">
          <ListingCard
            href="/find-your-car"
            imageUrl="/person-driving-car.jpg"
            title="2022 Tesla Model 3"
            sub="Winnipeg · 4.9 (12 trips)"
            price="$89"
            instantBook
            favourite={fav}
            onToggleFavourite={() => setFav((v) => !v)}
          />
          <ListingCard
            href="/find-your-car"
            imageUrl="/person-driving-car.jpg"
            title="2019 Honda CR-V"
            sub="Brandon"
            price="$64"
            isNew
            onToggleFavourite={() => undefined}
          />
        </div>
      </Section>

      <Section title="Logo, header, tab bar, side nav">
        <Row label="Logo (auto)">
          <Logo />
        </Row>
        <div>
          <div className="devui-label">SiteHeader signed out</div>
          <div className="devui-header-box">
            <SiteHeader static signedIn={false} activePath="/find-your-car" />
          </div>
        </div>
        <div>
          <div className="devui-label">SiteHeader signed in (bell dot, 3 messages)</div>
          <div className="devui-header-box">
            <SiteHeader static signedIn notificationsUnread messagesUnread={3} activePath="/profile/trips" />
          </div>
        </div>
        <div>
          <div className="devui-label">SiteHeader hero tone</div>
          <div className="devui-header-box devui-hero">
            <SiteHeader static tone="hero" signedIn={false} />
          </div>
        </div>
        <div>
          <div className="devui-label">TabBar (phones only in the app; shown inline here)</div>
          <TabBar inline signedIn activeKey="trips" messagesUnread={2} />
        </div>
        <SideNav
          title="Trips"
          activePath="/profile/trips/active"
          items={[
            { to: '/profile/trips/requests', label: 'Requests', badge: 2 },
            { to: '/profile/trips/active', label: 'Active' },
            { to: '/profile/trips/history', label: 'History' },
          ]}
        />
      </Section>

      <Section title="StateScreen">
        <StateScreen
          card
          illustration="notFound"
          title="We can't find that page"
          text="The link may be old, or the ride may no longer be listed."
          actions={
            <>
              <Button>Find a ride</Button>
              <Button variant="secondary">Go home</Button>
            </>
          }
        />
      </Section>

      <Section title="State illustrations">
        <div className="devui-art">
          {(Object.keys(ART_HTML) as ArtName[]).map((n) => (
            <figure key={n}>
              <Illustration name={n} size={140} />
              <figcaption>{n}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section title="Footer">
        <div className="devui-footer-box">
          <SiteFooter />
        </div>
      </Section>
    </div>
  );
}

export default function DevUiPage() {
  useRegisterOwnChrome();
  useEffect(() => {
    document.documentElement.classList.add('devui-active');
    return () => document.documentElement.classList.remove('devui-active');
  }, []);
  return (
    <div className="devui">
      <PageMeta title="UI kit | Rent Your Ride" noindex />
      <header className="devui-top">
        <b>/dev/ui</b>
        <span>
          Every foundation component in light and dark. Not linked from the site. Breakpoints: phone
          &lt; 768, tablet 768-1023, desktop 1024+. Resize the window to check the phone layouts.
        </span>
      </header>
      <div className="devui-grid">
        <Showcase theme="light" />
        <Showcase theme="dark" />
      </div>
    </div>
  );
}
