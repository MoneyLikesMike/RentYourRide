import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Modal,
  TextInput,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import StateArt from '../components/states/StateArt';
import CardBrandBadge from '../components/CardBrandBadge';
import ApplePayCheckoutButton from '../components/ApplePayCheckoutButton';
import { fonts, palette, radius, shadow, spacing, useThemeColors } from '../constants/theme';
import { usePaymentMethods } from '../context/PaymentMethodsContext';
import { listBookings } from '../services/bookingsApi';
import { useAuth } from '../context/AuthContext';
import { getReferralsSummary } from '../services/referralsApi';
import * as paymentsApi from '../services/paymentsApi';
import { ApiError } from '../services/authApi';
import { useApplePayCheckout } from '../hooks/useApplePayCheckout';
import { isApplePayConfigured } from '../constants/stripe';
import { formatPaymentMethodLabel } from '../utils/walletLabels';

function brandLabel(brand) {
  const b = String(brand || 'card').toLowerCase();
  if (b === 'visa') return 'Visa';
  if (b === 'mastercard' || b === 'master card') return 'Mastercard';
  if (b === 'amex' || b === 'american express') return 'Amex';
  if (b === 'discover') return 'Discover';
  return b.charAt(0).toUpperCase() + b.slice(1);
}

function cardTitle(method) {
  if (method?.walletType) return formatPaymentMethodLabel(method);
  return `${brandLabel(method.brand)} •••• ${method.last4 || '????'}`;
}

function expiryLabel(method) {
  const month = Number(method.expMonth);
  const year = Number(method.expYear);
  if (!month || !year) return null;
  const yy = String(year).slice(-2);
  const mm = String(month).padStart(2, '0');
  return `Expires ${mm}/${yy}`;
}

function errorPayload(err) {
  const body = err?.body;
  if (!body || typeof body !== 'object') return null;
  const m = body.message;
  if (m && typeof m === 'object') return m;
  if (body.code) return body;
  return null;
}

export default function PaymentInformationScreen({ navigation }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const { isAuthenticated, isReady } = useAuth();
  const {
    methods,
    defaultMethodId,
    removePaymentMethod,
    setDefaultPaymentMethod,
    refreshFromApi,
  } = usePaymentMethods();
  const [declinedLast4, setDeclinedLast4] = useState(() => new Set());

  const [manageMethod, setManageMethod] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [blockedRemove, setBlockedRemove] = useState(null);
  const [editingBilling, setEditingBilling] = useState(null);
  const [billingName, setBillingName] = useState('');
  const [billingPostal, setBillingPostal] = useState('');
  const [billingBusy, setBillingBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [creditBalance, setCreditBalance] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cardsReady, setCardsReady] = useState(false);
  const [applePayLoading, setApplePayLoading] = useState(false);
  const [applePayError, setApplePayError] = useState('');
  const { supported: applePaySupported, savePaymentMethod } = useApplePayCheckout();
  const showApplePay =
    Platform.OS === 'ios' && isApplePayConfigured() && applePaySupported && isAuthenticated && isReady;

  const cards = useMemo(
    () => (methods || []).filter((m) => m.type !== 'paypal'),
    [methods],
  );

  const addApplePay = useCallback(async () => {
    if (applePayLoading) return;
    setApplePayLoading(true);
    setApplePayError('');
    try {
      await savePaymentMethod({});
      await refreshFromApi?.();
    } catch (err) {
      setApplePayError(err?.message || 'Could not save Apple Pay.');
    } finally {
      setApplePayLoading(false);
    }
  }, [applePayLoading, refreshFromApi, savePaymentMethod]);

  const sortedCards = useMemo(() => {
    const copy = [...cards];
    copy.sort((a, b) => {
      const aDef = a.id === defaultMethodId || a.isDefault ? 0 : 1;
      const bDef = b.id === defaultMethodId || b.isDefault ? 0 : 1;
      return aDef - bDef;
    });
    return copy;
  }, [cards, defaultMethodId]);

  useFocusEffect(
    useCallback(() => {
      Promise.resolve(refreshFromApi?.()).finally(() => setCardsReady(true));
      let cancelled = false;
      if (isAuthenticated && isReady) {
        listBookings('guest')
          .then((rows) => {
            if (cancelled) return;
            const found = new Set();
            (Array.isArray(rows) ? rows : []).forEach((booking) => {
              const charges = booking?.afterTripCharges;
              if (String(charges?.status || '') !== 'declined') return;
              const last4 = charges.last4 || charges.cardLast4 || booking?.selectedPaymentMethod?.last4;
              if (last4) found.add(String(last4));
            });
            setDeclinedLast4(found);
          })
          .catch(() => {});
        getReferralsSummary()
          .then((row) => {
            if (!cancelled && row) setCreditBalance(Number(row.creditsBalance || 0));
          })
          .catch(() => {});
      }
      return () => {
        cancelled = true;
      };
    }, [refreshFromApi, isAuthenticated, isReady]),
  );

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => setToast(null), 2800);
  };

  const openSheet = (method) => setManageMethod(method);
  const closeSheet = () => setManageMethod(null);

  const onMakeDefault = async () => {
    if (!manageMethod) return;
    setBusy(true);
    try {
      await setDefaultPaymentMethod(manageMethod.id);
      showToast(`${cardTitle(manageMethod)} is now your default`);
      closeSheet();
    } catch (e) {
      showToast(e?.message || 'Could not update default');
    } finally {
      setBusy(false);
    }
  };

  const openEditBilling = () => {
    if (!manageMethod) return;
    setBillingName(manageMethod.cardholderName || '');
    setBillingPostal(manageMethod.postalCode || '');
    setEditingBilling(manageMethod);
    closeSheet();
  };

  const saveBilling = async () => {
    if (!editingBilling) return;
    setBillingBusy(true);
    try {
      await paymentsApi.updatePaymentMethodBilling(editingBilling.id, {
        cardholderName: billingName.trim(),
        postalCode: billingPostal.trim(),
      });
      await refreshFromApi();
      setEditingBilling(null);
      showToast('Billing details updated');
    } catch (e) {
      showToast(e?.message || 'Could not update billing');
    } finally {
      setBillingBusy(false);
    }
  };

  const askRemove = () => {
    if (!manageMethod) return;
    const others = sortedCards.filter((c) => c.id !== manageMethod.id);
    const isDefault = manageMethod.id === defaultMethodId || manageMethod.isDefault;
    setConfirmRemove({
      method: manageMethod,
      isDefault,
      nextDefault: isDefault ? others[0] || null : null,
    });
    closeSheet();
  };

  const doRemove = async () => {
    if (!confirmRemove?.method) return;
    const method = confirmRemove.method;
    setBusy(true);
    try {
      await removePaymentMethod(method.id);
      setConfirmRemove(null);
      showToast(`${cardTitle(method)} removed`);
    } catch (err) {
      setConfirmRemove(null);
      if (err instanceof ApiError) {
        const payload = errorPayload(err);
        if (payload?.code === 'PAYMENT_METHOD_IN_USE') {
          const other = sortedCards.find((c) => c.id !== method.id) || null;
          setBlockedRemove({
            method,
            bookings: Array.isArray(payload.bookings) ? payload.bookings : [],
            otherCard: other,
          });
          setBusy(false);
          return;
        }
      }
      showToast(err?.message || 'Could not remove card');
    } finally {
      setBusy(false);
    }
  };

  const moveTripThenRemove = async () => {
    if (!blockedRemove?.method || !blockedRemove.otherCard) return;
    const { method, bookings, otherCard } = blockedRemove;
    setBusy(true);
    try {
      for (const booking of bookings) {
        if (booking?.id) {
          await paymentsApi.updateBookingPaymentMethod(booking.id, otherCard.id);
        }
      }
      await removePaymentMethod(method.id);
      setBlockedRemove(null);
      showToast(`${cardTitle(method)} removed`);
    } catch (e) {
      showToast(e?.message || 'Could not move the trip');
    } finally {
      setBusy(false);
    }
  };

  const creditLabel =
    creditBalance != null && Number.isFinite(creditBalance)
      ? `$${creditBalance.toFixed(2)}`
      : '—';

  const cardSurface = {
    backgroundColor: colors.surface,
    ...(night ? {} : { ...shadow.card, borderWidth: 1, borderColor: colors.separator }),
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Payments" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, cardSurface]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Cards</Text>
          {!cardsReady ? (
            <ActivityIndicator color={palette.teal} style={{ marginVertical: 24 }} />
          ) : sortedCards.length === 0 ? (
            <View style={styles.emptyPay}>
              <StateArt name="card-outline" badge="add" />
              <Text style={[styles.emptyPayTitle, { color: colors.text }]}>Add a way to pay</Text>
              <Text style={[styles.hint, { color: colors.textSecondary, textAlign: 'center' }]}>
                Book in seconds next time.
              </Text>
              {showApplePay ? (
                <View style={{ width: '100%', gap: 8 }}>
                  <ApplePayCheckoutButton
                    variant="setup"
                    loading={applePayLoading}
                    disabled={applePayLoading}
                    onPress={addApplePay}
                  />
                  {applePayError ? (
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: palette.error }}>
                      {applePayError}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <Button label="Add a card" onPress={() => navigation.navigate('AddCardScreen')} />
            </View>
          ) : sortedCards.map((method, index) => {
            const isDefault = method.id === defaultMethodId || method.isDefault;
            const exp = method.walletType ? null : expiryLabel(method);
            return (
              <Pressable
                key={method.id}
                onPress={() => openSheet(method)}
                style={[
                  styles.cardRow,
                  index > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null,
                ]}
              >
                {method.walletType === 'apple_pay' ? (
                  <View style={[styles.brand, { backgroundColor: '#000', borderRadius: 4, alignItems: 'center', justifyContent: 'center', width: 44, height: 28 }]}>
                    <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 8 }}>APPLE PAY</Text>
                  </View>
                ) : (
                  <CardBrandBadge brand={method.brand} type="card" style={styles.brand} />
                )}
                <View style={styles.cardCopy}>
                  <Text style={[styles.cardName, { color: colors.text }]}>{cardTitle(method)}</Text>
                  <View style={styles.metaRow}>
                    {exp ? (
                      <Text style={[styles.meta, { color: colors.textSecondary }]}>{exp}</Text>
                    ) : method.walletType ? (
                      <Text style={[styles.meta, { color: colors.textSecondary }]}>Saved wallet</Text>
                    ) : null}
                    {isDefault ? (
                      <View style={[styles.defaultPill, { backgroundColor: colors.tinted }]}>
                        <Text style={[styles.defaultPillText, { color: palette.deepTeal }]}>✓ Default</Text>
                      </View>
                    ) : null}
                    {declinedLast4.has(String(method.last4 || '')) ? (
                      <View style={[styles.defaultPill, { backgroundColor: colors.warningTint || palette.yellow }]}>
                        <Text style={[styles.defaultPillText, { color: palette.nightRoad }]}>Last payment declined</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              </Pressable>
            );
          })}
          {cardsReady && sortedCards.length > 0 ? (
          <>
          {showApplePay ? (
            <View style={{ gap: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }}>
              <Text style={[styles.addLabel, { color: colors.textSecondary, marginBottom: 4 }]}>Add Apple Pay</Text>
              <ApplePayCheckoutButton
                variant="setup"
                loading={applePayLoading}
                disabled={applePayLoading}
                onPress={addApplePay}
              />
              {applePayError ? (
                <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: palette.error }}>
                  {applePayError}
                </Text>
              ) : null}
            </View>
          ) : null}
          <Pressable
            onPress={() => navigation.navigate('AddCardScreen')}
            style={[styles.addRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }]}
          >
            <View style={[styles.addBox, { borderColor: palette.teal }]}>
              <Ionicons name="add" size={18} color={palette.teal} />
            </View>
            <Text style={[styles.addLabel, { color: palette.teal }]}>Add a card</Text>
          </Pressable>
          </>
          ) : null}
        </View>
        {cardsReady && sortedCards.length > 0 ? (
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Your default card is used for new trips. Each trip keeps the card it was booked with, for any after-trip charges. For cards, the name on the card must match your licence. Apple Pay and Google Pay don't need this.
          </Text>
        ) : null}

        <View style={[styles.card, cardSurface, styles.gap]}>
          <Pressable style={styles.linkRow} onPress={() => navigation.navigate('TravelCreditScreen')}>
            <View style={[styles.iconTile, { backgroundColor: colors.tinted }]}>
              <Ionicons name="gift-outline" size={18} color={palette.teal} />
            </View>
            <View style={styles.linkCopy}>
              <Text style={[styles.linkTitle, { color: colors.text }]}>Travel credit</Text>
              <Text style={[styles.linkSub, { color: colors.textSecondary }]}>Used automatically on your next trip</Text>
            </View>
            <Text style={[styles.creditValue, { color: colors.text }]}>{creditLabel}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.separator, marginLeft: 64 }} />
          <Pressable
            style={styles.linkRow}
            onPress={() => navigation.getParent()?.navigate('RentalManagerScreen', {
              screen: 'RentalManagerScreen',
              params: { role: 'guest', when: 'past' },
            })}
          >
            <View style={[styles.iconTile, { backgroundColor: colors.tinted }]}>
              <Ionicons name="receipt-outline" size={18} color={palette.teal} />
            </View>
            <View style={styles.linkCopy}>
              <Text style={[styles.linkTitle, { color: colors.text }]}>Receipts</Text>
              <Text style={[styles.linkSub, { color: colors.textSecondary }]}>Every trip, in one place</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
        </View>

        <View style={[styles.card, cardSurface, styles.gap]}>
          <Pressable style={styles.linkRow} onPress={() => navigation.navigate('PayoutsDashboardScreen')}>
            <View style={[styles.iconTile, { backgroundColor: colors.tinted }]}>
              <Ionicons name="business-outline" size={18} color={palette.teal} />
            </View>
            <View style={styles.linkCopy}>
              <Text style={[styles.linkTitle, { color: colors.text }]}>Getting paid as a host?</Text>
              <Text style={[styles.linkSub, { color: colors.textSecondary }]}>Payouts are in Your rides</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
        </View>

        <View style={[styles.secure, { backgroundColor: colors.tinted }]}>
          <Ionicons name="lock-closed" size={16} color={palette.teal} />
          <Text style={[styles.secureText, { color: colors.textMuted }]}>
            Cards are saved with Stripe. Rent Your Ride never sees or stores your full card number.
          </Text>
        </View>
      </ScrollView>

      {toast ? (
        <View style={[styles.toast, { backgroundColor: palette.nightRoad }]}>
          <View style={[styles.toastIcon, { backgroundColor: palette.teal }]}>
            <Ionicons name="checkmark" size={14} color={palette.white} />
          </View>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      <Modal visible={!!manageMethod} transparent animationType="slide" onRequestClose={closeSheet}>
        <Pressable style={[styles.scrim, { backgroundColor: colors.scrim }]} onPress={closeSheet} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.handle, { backgroundColor: colors.separator }]} />
          {manageMethod ? (
            <>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{cardTitle(manageMethod)}</Text>
              <Text style={[styles.sheetSub, { color: colors.textSecondary }]}>
                {[expiryLabel(manageMethod), manageMethod.postalCode].filter(Boolean).join(' · ') || ' '}
              </Text>
              {!(manageMethod.id === defaultMethodId || manageMethod.isDefault) ? (
                <Pressable
                  style={[styles.sheetAction, { backgroundColor: colors.tinted }]}
                  onPress={onMakeDefault}
                  disabled={busy}
                >
                  <Ionicons name="checkmark" size={18} color={colors.text} />
                  <View style={styles.sheetActionCopy}>
                    <Text style={[styles.sheetActionTitle, { color: colors.text }]}>Make this my default</Text>
                    <Text style={[styles.sheetActionSub, { color: colors.textSecondary }]}>Used for new trips from now on.</Text>
                  </View>
                </Pressable>
              ) : null}
              {!manageMethod.walletType ? (
                <Pressable style={[styles.sheetAction, { backgroundColor: colors.fill }]} onPress={openEditBilling}>
                  <Ionicons name="pencil-outline" size={18} color={colors.text} />
                  <View style={styles.sheetActionCopy}>
                    <Text style={[styles.sheetActionTitle, { color: colors.text }]}>Edit billing details</Text>
                    <Text style={[styles.sheetActionSub, { color: colors.textSecondary }]}>Name on card and postal code.</Text>
                  </View>
                </Pressable>
              ) : null}
              <Pressable style={[styles.sheetAction, { backgroundColor: colors.errorTint }]} onPress={askRemove}>
                <Ionicons name="trash-outline" size={18} color={colors.error} />
                <View style={styles.sheetActionCopy}>
                  <Text style={[styles.sheetActionTitle, { color: colors.error }]}>
                    {manageMethod.walletType ? 'Remove' : 'Remove card'}
                  </Text>
                </View>
              </Pressable>
              <Pressable onPress={closeSheet} style={styles.cancelTap}>
                <Text style={[styles.cancelText, { color: colors.textSecondary }]}>Cancel</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </Modal>

      <Modal visible={!!confirmRemove} transparent animationType="fade" onRequestClose={() => setConfirmRemove(null)}>
        <View style={[styles.centerScrim, { backgroundColor: colors.scrim }]}>
          <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
            <View style={[styles.dialogIcon, { backgroundColor: colors.errorTint }]}>
              <Ionicons name="trash" size={22} color={colors.error} />
            </View>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>
              Remove {confirmRemove ? cardTitle(confirmRemove.method) : ''}?
            </Text>
            <Text style={[styles.dialogBody, { color: colors.textSecondary }]}>
              {confirmRemove?.isDefault && confirmRemove?.nextDefault
                ? `It’s your default card. ${cardTitle(confirmRemove.nextDefault)} will become your default for new trips.`
                : confirmRemove?.isDefault
                  ? 'It’s your default card. You’ll need another card before booking again.'
                  : 'You can add it again later.'}
            </Text>
            <Button label="Remove card" variant="secondary" onPress={doRemove} disabled={busy} />
            <View style={{ height: 10 }} />
            <Button label="Keep it" variant="outline" onPress={() => setConfirmRemove(null)} />
          </View>
        </View>
      </Modal>

      <Modal visible={!!blockedRemove} transparent animationType="fade" onRequestClose={() => setBlockedRemove(null)}>
        <View style={[styles.centerScrim, { backgroundColor: colors.scrim }]}>
          <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
            <View style={[styles.dialogIcon, { backgroundColor: colors.warningTint }]}>
              <Ionicons name="calendar" size={22} color={palette.yellow} />
            </View>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>This card is on a trip</Text>
            <Text style={[styles.dialogBody, { color: colors.textSecondary }]}>
              {blockedRemove?.bookings?.[0]?.label
                ? `${blockedRemove.bookings[0].label} uses ${cardTitle(blockedRemove.method)} for any after-trip charges. Move that trip to another card, then you can remove this one.`
                : `A trip still uses ${cardTitle(blockedRemove?.method || {})}. Move it to another card first.`}
            </Text>
            {blockedRemove?.otherCard ? (
              <Button
                label={`Move the trip to ${brandLabel(blockedRemove.otherCard.brand)}`}
                onPress={moveTripThenRemove}
                disabled={busy}
              />
            ) : (
              <Button label="Add another card first" onPress={() => { setBlockedRemove(null); navigation.navigate('AddCardScreen'); }} />
            )}
            <View style={{ height: 10 }} />
            <Button label="Keep this card" variant="outline" onPress={() => setBlockedRemove(null)} />
          </View>
        </View>
      </Modal>

      <Modal visible={!!editingBilling} transparent animationType="slide" onRequestClose={() => setEditingBilling(null)}>
        <Pressable style={[styles.scrim, { backgroundColor: colors.scrim }]} onPress={() => setEditingBilling(null)} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.handle, { backgroundColor: colors.separator }]} />
          <Text style={[styles.sheetTitle, { color: colors.text }]}>Edit billing details</Text>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Name on card</Text>
          <TextInput
            value={billingName}
            onChangeText={setBillingName}
            style={[styles.field, { color: colors.text, backgroundColor: colors.fill, borderColor: colors.separator }]}
            placeholderTextColor={colors.textTertiary}
          />
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Postal code</Text>
          <TextInput
            value={billingPostal}
            onChangeText={setBillingPostal}
            autoCapitalize="characters"
            style={[styles.field, { color: colors.text, backgroundColor: colors.fill, borderColor: colors.separator }]}
            placeholderTextColor={colors.textTertiary}
          />
          <Button label={billingBusy ? 'Saving…' : 'Save'} onPress={saveBilling} disabled={billingBusy} />
          {billingBusy ? <ActivityIndicator style={{ marginTop: 12 }} color={palette.teal} /> : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingBottom: 48 },
  card: { borderRadius: radius.card, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  gap: { marginTop: 16 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 17, marginBottom: 4 },
  emptyPay: { alignItems: 'center', gap: 12, paddingVertical: 12 },
  emptyPayTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, textAlign: 'center' },
  cardRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12 },
  brand: { width: 44, height: 28 },
  cardCopy: { flex: 1 },
  cardName: { fontFamily: fonts.semibold, fontSize: 16 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2, flexWrap: 'wrap' },
  meta: { fontFamily: fonts.regular, fontSize: 13 },
  defaultPill: { borderRadius: radius.button, paddingHorizontal: 8, paddingVertical: 2 },
  defaultPillText: { fontFamily: fonts.bold, fontSize: 12 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 },
  addBox: {
    width: 44,
    height: 28,
    borderRadius: 8,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: { fontFamily: fonts.heavy, fontSize: 16 },
  hint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, marginTop: 10, marginHorizontal: 4 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  iconTile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  linkCopy: { flex: 1 },
  linkTitle: { fontFamily: fonts.semibold, fontSize: 16 },
  linkSub: { fontFamily: fonts.regular, fontSize: 13, marginTop: 2 },
  creditValue: { fontFamily: fonts.semibold, fontSize: 15, marginRight: 4 },
  secure: {
    marginTop: 20,
    borderRadius: radius.card,
    padding: 14,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  secureText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  toast: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 28,
    borderRadius: radius.button,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toastIcon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  toastText: { flex: 1, color: palette.white, fontFamily: fonts.semibold, fontSize: 14 },
  scrim: { flex: 1 },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: 20,
    paddingBottom: 34,
    paddingTop: 10,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 14 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 18 },
  sheetSub: { fontFamily: fonts.regular, fontSize: 14, marginTop: 4, marginBottom: 16 },
  sheetAction: {
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  sheetActionCopy: { flex: 1 },
  sheetActionTitle: { fontFamily: fonts.bold, fontSize: 16 },
  sheetActionSub: { fontFamily: fonts.regular, fontSize: 13, marginTop: 2 },
  cancelTap: { alignItems: 'center', paddingVertical: 12 },
  cancelText: { fontFamily: fonts.bold, fontSize: 16 },
  centerScrim: { flex: 1, justifyContent: 'center', paddingHorizontal: 28 },
  dialog: { borderRadius: radius.card, padding: 22, alignItems: 'stretch' },
  dialogIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  dialogTitle: { fontFamily: fonts.bold, fontSize: 20, textAlign: 'center', marginBottom: 8 },
  dialogBody: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 18 },
  fieldLabel: { fontFamily: fonts.bold, fontSize: 12, marginBottom: 6, marginTop: 8 },
  field: {
    borderRadius: radius.field,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: fonts.semibold,
    fontSize: 16,
    marginBottom: 8,
  },
});
