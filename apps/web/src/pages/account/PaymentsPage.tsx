import { useEffect, useState } from 'react';
import { ApiError } from '../../api/http';
import { updateBookingPaymentMethod } from '../../api/bookings';
import {
  deletePaymentMethod,
  formatCardExpiry,
  listPaymentMethods,
  setDefaultPaymentMethod,
  updatePaymentMethodBilling,
  type StripePaymentMethod,
} from '../../api/payments';
import { getReferralsSummary } from '../../api/referrals';
import AccountShell, { useAccount } from '../../components/account/AccountShell';
import { brandLabel, cardTitle, formatMoney, moneyAmount } from '../../components/account/format';
import AddCardPanel from '../../components/AddCardPanel';
import WalletExpressCheckout, { walletMethodLabel } from '../../components/WalletExpressCheckout';
import { trackEvent } from '../../utils/analytics';
import {
  Button,
  CardIcon,
  Dialog,
  Note,
  Pill,
  PlusIcon,
  TextField,
  useToast,
} from '../../components/ui';

type InUseBooking = { id?: string; label?: string };

type InUse = {
  method: StripePaymentMethod;
  bookings: InUseBooking[];
  other: StripePaymentMethod | null;
};

function errorPayload(err: unknown): Record<string, unknown> | null {
  if (!(err instanceof ApiError) || !err.body || typeof err.body !== 'object') return null;
  const body = err.body as Record<string, unknown>;
  const message = body.message;
  if (message && typeof message === 'object') return message as Record<string, unknown>;
  if (body.code) return body;
  return null;
}

function PaymentsBody() {
  const { me } = useAccount();
  const toast = useToast();
  const [methods, setMethods] = useState<StripePaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [credit, setCredit] = useState(moneyAmount(me.creditsBalance));
  const [menuId, setMenuId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [billing, setBilling] = useState<StripePaymentMethod | null>(null);
  const [billName, setBillName] = useState('');
  const [billPostal, setBillPostal] = useState('');
  const [billBusy, setBillBusy] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<StripePaymentMethod | null>(null);
  const [blocked, setBlocked] = useState<InUse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [cards, summary] = await Promise.all([
        listPaymentMethods(),
        getReferralsSummary().catch(() => null),
      ]);
      setMethods(cards);
      if (summary) setCredit(moneyAmount(summary.creditsBalance));
      setError(null);
    } catch {
      setError('We couldn’t load your cards. Try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const sorted = [...methods].sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault));
  const nextOther = (method: StripePaymentMethod) => methods.find((card) => card.id !== method.id) ?? null;

  const makeDefault = async (method: StripePaymentMethod) => {
    setMenuId(null);
    try {
      await setDefaultPaymentMethod(method.id);
      trackEvent('default_card_changed');
      toast.show('New default set');
      await load();
    } catch {
      toast.show('We couldn’t change your default card. Try again.', 'error');
    }
  };

  const saveBilling = async () => {
    if (!billing) return;
    setBillBusy(true);
    try {
      await updatePaymentMethodBilling(billing.id, {
        cardholderName: billName.trim(),
        postalCode: billPostal.trim(),
        country: billing.country || 'CA',
      });
      toast.show('Billing details updated');
      setBilling(null);
      await load();
    } catch {
      toast.show('We couldn’t update those billing details. Try again.', 'error');
    } finally {
      setBillBusy(false);
    }
  };

  const doRemove = async () => {
    if (!removeTarget) return;
    setBusy(true);
    try {
      await deletePaymentMethod(removeTarget.id);
      trackEvent('card_removed');
      toast.show(`${cardTitle(removeTarget.brand, removeTarget.last4)} removed`);
      setRemoveTarget(null);
      await load();
    } catch (err) {
      const payload = errorPayload(err);
      if (payload?.code === 'PAYMENT_METHOD_IN_USE') {
        const bookings = Array.isArray(payload.bookings) ? (payload.bookings as InUseBooking[]) : [];
        setBlocked({ method: removeTarget, bookings, other: nextOther(removeTarget) });
        setRemoveTarget(null);
      } else {
        toast.show('We couldn’t remove that card. Try again.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const moveThenRemove = async () => {
    if (!blocked?.other) return;
    setBusy(true);
    try {
      for (const booking of blocked.bookings) {
        if (booking.id) await updateBookingPaymentMethod(booking.id, blocked.other.id);
      }
      await deletePaymentMethod(blocked.method.id);
      trackEvent('trip_card_moved');
      trackEvent('card_removed');
      toast.show(`${cardTitle(blocked.method.brand, blocked.method.last4)} removed`);
      setBlocked(null);
      await load();
    } catch {
      toast.show('We couldn’t move the trip to the other card. This card stays on the trip.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const removing = removeTarget;
  const successor = removing ? nextOther(removing) : null;

  return (
    <div className="acct-page">
      <div className="acct-head">
        <h1 className="acct-title">Payments</h1>
      </div>
      {error ? <Note tone="error">{error}</Note> : null}

      <section>
        <h2 className="acct-section">Payment methods</h2>
        <WalletExpressCheckout
          className="acct-wallet"
          footer="payments-hint"
          dark={typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'}
          onSaved={async () => {
            trackEvent('card_added');
            toast.show('Wallet saved');
            await load();
          }}
          onError={(message) => toast.show(message, 'error')}
        />
        {loading ? <p className="acct-muted">Loading…</p> : null}
        {!loading && sorted.length === 0 ? (
          <div className="acct-empty">
            <h2>Add a way to pay</h2>
            <p>Book in seconds next time.</p>
            <Button onClick={() => setAddOpen(true)}>Add a card</Button>
          </div>
        ) : null}
        {!loading && sorted.length > 0 ? (
          <div className="acct-cards-panel">
            <ul className="acct-cards">
              {sorted.map((method) => (
                <li key={method.id} className="acct-card">
                  <span className="acct-card__brand" aria-hidden="true">
                    {method.walletType === 'apple_pay'
                      ? 'AP'
                      : method.walletType === 'google_pay'
                        ? 'GP'
                        : brandLabel(method.brand).slice(0, 4)}
                  </span>
                  <span>
                    <b>
                      {walletMethodLabel({
                        walletType: method.walletType,
                        brand: method.brand,
                        last4: method.last4,
                      })}
                    </b>
                    <span className="acct-muted">
                      {method.walletType
                        ? 'Saved wallet'
                        : formatCardExpiry(method.expMonth, method.expYear)
                          ? `Expires ${formatCardExpiry(method.expMonth, method.expYear)}`
                          : 'Saved card'}
                    </span>
                  </span>
                  {method.isDefault ? <Pill>Default</Pill> : <span />}
                  <div className="acct-card__menu">
                    <button
                      type="button"
                      className="acct-more"
                      aria-label={`Options for ${walletMethodLabel(method)}`}
                      aria-haspopup="menu"
                      aria-expanded={menuId === method.id}
                      onClick={() => setMenuId((id) => (id === method.id ? null : method.id))}
                    >
                      ⋯
                    </button>
                    {menuId === method.id ? (
                      <div className="acct-menu" role="menu">
                        {!method.isDefault ? (
                          <button type="button" role="menuitem" onClick={() => void makeDefault(method)}>
                            Make this my default
                          </button>
                        ) : null}
                        {!method.walletType ? (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuId(null);
                              setBillName(method.cardholderName || '');
                              setBillPostal(method.postalCode || '');
                              setBilling(method);
                            }}
                          >
                            Edit billing details
                          </button>
                        ) : null}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuId(null);
                            setRemoveTarget(method);
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" className="acct-card-add" onClick={() => setAddOpen(true)}>
              <span className="acct-card-add__icon" aria-hidden="true">
                <PlusIcon size={20} />
              </span>
              <span>Add a card</span>
            </button>
          </div>
        ) : null}
        <p className="acct-muted">
          Your default card is used for new trips. Each trip keeps the card it was booked with, for any after-trip charges. For cards, the name on the card must match your licence. Apple Pay and Google Pay don't need this.
        </p>
      </section>

      <div className="acct-pay-tiles">
        <a href="/profile/credit" className="acct-pay-tile acct-pay-tile--credit">
          <div className="acct-pay-tile__head">
            <span className="acct-pay-tile__kicker">Travel credit</span>
            <span className="acct-pay-tile__action">Manage</span>
          </div>
          <b className="acct-pay-tile__amount">{formatMoney(credit)}</b>
          <span className="acct-muted">Used automatically on your next trip</span>
        </a>
        <a href="/profile/trips?tab=past" className="acct-pay-tile">
          <div className="acct-pay-tile__head">
            <span className="acct-pay-tile__kicker">Receipts</span>
            <span className="acct-pay-tile__action">See all</span>
          </div>
          <b className="acct-pay-tile__title">Every trip, in one place</b>
          <span className="acct-muted">Download a PDF for any trip</span>
        </a>
      </div>
      <div className="acct-pay-note">
        <span className="acct-pay-note__icon" aria-hidden="true">
          <CardIcon size={20} />
        </span>
        <span>
          Getting paid as a host? Payouts are in <a href="/hosting/payouts">Your rides → Payouts</a>.
        </span>
      </div>
      <p className="acct-muted">Cards are saved with Stripe. Rent Your Ride never sees or stores your full card number.</p>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} title="Add a card">
        <div className="acct-dialog">
          <p>Debit or credit. It’s checked with a small temporary hold that disappears right away.</p>
          <AddCardPanel
            redesigned
            billing
            onCancel={() => setAddOpen(false)}
            onSaved={() => {
              trackEvent('card_added');
              setAddOpen(false);
              toast.show('Card saved');
              void load();
            }}
          />
        </div>
      </Dialog>

      <Dialog open={!!billing} onClose={() => setBilling(null)} title="Edit billing details">
        <div className="acct-dialog">
          <p>Name on card and postal code.</p>
          <TextField label="Name on card" value={billName} onChange={(e) => setBillName(e.target.value)} />
          <TextField label="Postal code" value={billPostal} onChange={(e) => setBillPostal(e.target.value)} />
          <div className="acct-actions">
            <Button variant="secondary" onClick={() => setBilling(null)}>Cancel</Button>
            <Button loading={billBusy} onClick={() => void saveBilling()}>Save</Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={!!removing} onClose={() => setRemoveTarget(null)} title={removing ? `Remove ${cardTitle(removing.brand, removing.last4)}?` : 'Remove card'}>
        <div className="acct-dialog">
          {removing?.isDefault && successor ? (
            <p>It’s your default card. {cardTitle(successor.brand, successor.last4)} will become your default for new trips.</p>
          ) : (
            <p>New trips won’t be able to use this card.</p>
          )}
          <div className="acct-actions">
            <Button variant="secondary" onClick={() => setRemoveTarget(null)}>Keep it</Button>
            <Button variant="danger" loading={busy} onClick={() => void doRemove()}>Remove card</Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={!!blocked} onClose={() => setBlocked(null)} title="This card is on a trip">
        <div className="acct-dialog">
          {blocked ? (
            <p>
              {blocked.bookings[0]?.label
                ? `${blocked.bookings[0].label} uses ${cardTitle(blocked.method.brand, blocked.method.last4)} for any after-trip charges.`
                : `A trip uses ${cardTitle(blocked.method.brand, blocked.method.last4)} for any after-trip charges.`}
              {' '}Move that trip to another card, then you can remove this one.
            </p>
          ) : null}
          <div className="acct-actions">
            <Button variant="secondary" onClick={() => setBlocked(null)}>Keep this card</Button>
            {blocked?.other ? (
              <Button loading={busy} onClick={() => void moveThenRemove()}>
                Move the trip to {brandLabel(blocked.other.brand)}
              </Button>
            ) : (
              <Button onClick={() => { setBlocked(null); setAddOpen(true); }}>Add another card</Button>
            )}
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export default function PaymentsPage() {
  return (
    <AccountShell title="Payments">
      <PaymentsBody />
    </AccountShell>
  );
}
