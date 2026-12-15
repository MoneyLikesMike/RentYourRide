import React, { useState, useEffect, useMemo } from 'react';
import { uiScale } from '../utils/uiScale';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  Alert,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardField } from '@stripe/stripe-react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette, radius, type, useThemeColors } from '../constants/theme';
import IconButton from '../components/ui/IconButton';
import { usePaymentMethods } from '../context/PaymentMethodsContext';
import { useAuth } from '../context/AuthContext';
import { detectCardBrand } from '../utils/paymentMethodUtils';
import { navigateAfterPaymentMethodSaved } from '../utils/navigateAfterPaymentSave';
import { isStripeConfigured } from '../constants/stripe';
import * as paymentsApi from '../services/paymentsApi';
import { useSavePaymentCard } from '../hooks/useSavePaymentCard';
import { NUMBER_PAD_ACCESSORY_ID } from '../components/ui/NumberPadAccessory';

function AddCardStripeBridge(props) {
  const { saveCard } = useSavePaymentCard();
  return <AddCardForm {...props} saveCard={saveCard} />;
}

export default function AddCardScreen(props) {
  const { isAuthenticated, isReady } = useAuth();
  const stripeFlow = isAuthenticated && isReady && isStripeConfigured();
  if (stripeFlow) {
    return <AddCardStripeBridge {...props} />;
  }
  return <AddCardForm {...props} saveCard={null} />;
}

const BASE_WIDTH = 375;
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const scale = uiScale;

const COUNTRIES = [
  { code: 'CA', label: 'Canada' },
  { code: 'US', label: 'United States' },
];

/** Stripe CardField on iOS only accepts hex colors (rgba parses as black).
 *  borderWidth / borderRadius / fontSize must stay integers (New Arch casts). */
const CARD_FIELD_STYLE = {
  backgroundColor: '#F4F6F6',
  textColor: '#17252A',
  placeholderColor: '#8A9396',
  borderColor: '#D5DBDD',
  borderWidth: 1,
  borderRadius: 12,
  fontSize: 16,
};

function AddCardForm({ navigation, route, saveCard }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { addPaymentMethod, updatePaymentMethod, methods, refreshFromApi } =
    usePaymentMethods();
  const { isAuthenticated, isReady } = useAuth();
  const editId = route.params?.editId;
  const existing = useMemo(
    () => (editId ? methods.find((m) => m.id === editId && m.type === 'card') : null),
    [editId, methods]
  );

  const useStripeCard =
    Boolean(saveCard) &&
    isAuthenticated &&
    isReady &&
    (!existing || existing.id?.startsWith('pm_'));

  const [country, setCountry] = useState('CA');
  const [showDropdown, setShowDropdown] = useState(false);
  const [cardholder, setCardholder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expDate, setExpDate] = useState('');
  const [cvc, setCvc] = useState('');
  const [zip, setZip] = useState('');
  const [cardComplete, setCardComplete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [makeDefault, setMakeDefault] = useState(true);

  useEffect(() => {
    if (!existing) return;
    setCardholder(existing.cardholderName || '');
    setExpDate(existing.expDate || '');
    setCountry(existing.country || 'CA');
    setZip(existing.zip || '');
    setCardNumber('');
  }, [existing]);

  const zipPlaceholder = country === 'US' ? 'Zip code' : 'Postal code';

  const finishSave = (isEdit) => {
    navigateAfterPaymentMethodSaved(navigation, {
      returnAfterPayment: route.params?.returnAfterPayment === true,
      isEdit,
    });
  };

  const handleAddCard = async () => {
    const name = cardholder.trim();
    const exp = expDate.trim();
    const z = zip.trim();

    if (!name) {
      Alert.alert('Missing name', 'Please enter the name on the card.');
      return;
    }
    if (!useStripeCard && (!exp || exp.length < 4)) {
      Alert.alert('Invalid expiry', 'Please enter the expiration date (MM/YY).');
      return;
    }
    if (!z) {
      Alert.alert('Missing postal code', `Please enter your ${country === 'US' ? 'ZIP' : 'postal'} code.`);
      return;
    }

    if (existing && !useStripeCard) {
      const digits = cardNumber.replace(/\D/g, '');
      const partial = {
        cardholderName: name,
        expDate: exp,
        country,
        zip: z,
      };
      if (digits.length >= 13) {
        partial.brand = detectCardBrand(digits);
        partial.last4 = digits.slice(-4);
      }
      updatePaymentMethod(existing.id, partial);
      finishSave(true);
      return;
    }

    const replacingStripeCard = useStripeCard && existing && cardComplete;
    const addingStripeCard = useStripeCard && !existing;

    if (addingStripeCard || replacingStripeCard) {
      if (!cardComplete) {
        Alert.alert('Incomplete card', 'Please enter your full card details.');
        return;
      }
      setSaving(true);
      try {
        const paymentMethodId = await saveCard({
          billingDetails: {
            name,
            address: { postalCode: z, country },
          },
          makeDefault,
        });
        await refreshFromApi();
        if (paymentMethodId) {
          await addPaymentMethod({ type: 'card', paymentMethodId, makeDefault });
        }
        finishSave(!!existing);
      } catch (e) {
        if (e?.code === 'STRIPE_NOT_CONFIGURED') {
          Alert.alert(
            'Payments unavailable',
            'Add EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY and STRIPE_SECRET_KEY on the API to save cards securely.',
          );
        } else {
          Alert.alert('Could not save card', e?.message || 'Try again later.');
        }
      } finally {
        setSaving(false);
      }
      return;
    }

    if (existing && useStripeCard) {
      setSaving(true);
      try {
        await paymentsApi.updatePaymentMethodBilling(existing.id, {
          cardholderName: name,
          country,
          postalCode: z,
        });
        updatePaymentMethod(existing.id, {
          cardholderName: name,
          country,
          zip: z,
        });
        finishSave(true);
      } catch (e) {
        Alert.alert('Could not save card', e?.message || 'Try again later.');
      } finally {
        setSaving(false);
      }
      return;
    }

    const digits = cardNumber.replace(/\D/g, '');
    if (digits.length < 13) {
      Alert.alert('Invalid card', 'Please enter a valid card number.');
      return;
    }
    const cvcDigits = cvc.replace(/\D/g, '');
    if (cvcDigits.length < 3) {
      Alert.alert('Invalid CVC', 'Please enter the security code.');
      return;
    }

    setSaving(true);
    try {
      await addPaymentMethod({
        type: 'card',
        brand: detectCardBrand(digits),
        last4: digits.slice(-4),
        cardholderName: name,
        expDate: exp,
        country,
        zip: z,
      });
      finishSave(false);
    } catch (e) {
      Alert.alert('Could not save card', e?.message || 'Try again later.');
    } finally {
      setSaving(false);
    }
  };

  const title = existing ? 'Edit card' : 'Add a card';

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.topBar, { paddingTop: insets.top }]}>
        <IconButton icon="close" onPress={() => navigation.goBack()} accessibilityLabel="Close" />
        <Text style={[styles.navTitle, { color: colors.text }]}>{title}</Text>
        <View style={styles.navSpacer} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
        keyboardShouldPersistTaps="always"
        showsVerticalScrollIndicator={false}
      >
        <Text style={[type.screenTitleCompact, { color: colors.text }]}>{title}</Text>
        {!existing ? (
          <Text style={[styles.lead, { color: colors.textSecondary }]}>
            Debit or credit. It&apos;s checked with a small temporary hold that disappears right away.
          </Text>
        ) : null}
        <View style={styles.securedRow}>
          <Ionicons name="lock-closed" size={14} color="#635BFF" />
          <Text style={styles.securedText}>Secured by Stripe</Text>
        </View>

        {existing && !useStripeCard ? (
          <>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Card on file</Text>
            <View style={[styles.inputBox, { backgroundColor: colors.fill, borderColor: colors.separator }]}>
              <Text style={[styles.input, { color: colors.text }]}>XXXX - {existing.last4}</Text>
            </View>
            <Text style={[styles.replaceHint, { color: colors.textSecondary }]}>
              Enter a new card number below only if you want to replace this card.
            </Text>
          </>
        ) : null}

        {useStripeCard ? (
          <>
            {existing ? (
              <Text style={[styles.replaceHint, { color: colors.textSecondary }]}>
                Enter new card details below to replace this card on file.
              </Text>
            ) : null}
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Card number</Text>
            <View style={styles.cardFieldBox}>
              <CardField
                postalCodeEnabled={false}
                placeholders={{ number: '4242 4242 4242 4242' }}
                cardStyle={CARD_FIELD_STYLE}
                style={styles.cardField}
                onCardChange={(details) => setCardComplete(Boolean(details.complete))}
              />
            </View>
            <Text style={[styles.cardFieldHint, { color: colors.textTertiary }]}>
              Expiry and CVC are entered in the same secure field.
            </Text>
          </>
        ) : (
          <>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Card number</Text>
            <View style={[styles.inputBox, { backgroundColor: colors.fill, borderColor: colors.separator }]}>
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder="Card number"
                placeholderTextColor={colors.textTertiary}
                keyboardType="number-pad"
                  inputAccessoryViewID={NUMBER_PAD_ACCESSORY_ID}
                value={cardNumber}
                onChangeText={setCardNumber}
                editable={!saving}
              />
            </View>
            <View style={styles.rowInputs}>
              <View style={styles.halfField}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Expiry</Text>
                <View style={[styles.inputBox, { backgroundColor: colors.fill, borderColor: colors.separator }]}>
                  <TextInput
                    style={[styles.input, { color: colors.text }]}
                    placeholder="MM / YY"
                    placeholderTextColor={colors.textTertiary}
                    value={expDate}
                    onChangeText={setExpDate}
                    keyboardType="number-pad"
                  inputAccessoryViewID={NUMBER_PAD_ACCESSORY_ID}
                    maxLength={5}
                    editable={!saving}
                  />
                </View>
              </View>
              <View style={styles.halfField}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>CVC</Text>
                <View style={[styles.inputBox, { backgroundColor: colors.fill, borderColor: colors.separator }]}>
                  <TextInput
                    style={[styles.input, { color: colors.text }]}
                    placeholder="3 digits"
                    placeholderTextColor={colors.textTertiary}
                    value={cvc}
                    onChangeText={setCvc}
                    keyboardType="number-pad"
                  inputAccessoryViewID={NUMBER_PAD_ACCESSORY_ID}
                    maxLength={4}
                    editable={!existing && !saving}
                  />
                </View>
              </View>
            </View>
          </>
        )}

        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Name on card</Text>
        <View style={[styles.inputBox, { backgroundColor: colors.fill, borderColor: colors.separator }]}>
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder="Name on card"
            placeholderTextColor={colors.textTertiary}
            value={cardholder}
            onChangeText={setCardholder}
            editable={!saving}
            autoCapitalize="words"
          />
        </View>

        <View style={styles.rowInputs}>
          <View style={[styles.halfField, styles.countrySection]}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Country</Text>
            <TouchableOpacity
              style={[styles.inputBox, styles.countryTouch, { backgroundColor: colors.fill, borderColor: colors.separator }]}
              onPress={() => setShowDropdown(!showDropdown)}
              disabled={saving}
            >
              <Text style={[styles.input, { color: colors.text, flex: 1 }]}>
                {COUNTRIES.find((c) => c.code === country)?.label}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </TouchableOpacity>
            {showDropdown ? (
              <View style={[styles.dropdownMenu, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
                {COUNTRIES.map((c) => (
                  <TouchableOpacity
                    key={c.code}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setCountry(c.code);
                      setShowDropdown(false);
                    }}
                  >
                    <Text style={[styles.input, { color: colors.text }]}>{c.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </View>
          <View style={styles.halfField}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Postal code</Text>
            <View style={[styles.inputBox, { backgroundColor: colors.fill, borderColor: colors.separator }]}>
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder={zipPlaceholder}
                placeholderTextColor={colors.textTertiary}
                value={zip}
                onChangeText={setZip}
                editable={!saving}
                autoCapitalize="characters"
              />
            </View>
          </View>
        </View>

        {!existing ? (
          <View style={[styles.defaultRow, { backgroundColor: colors.surface }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.defaultTitle, { color: colors.text }]}>Make this my default</Text>
              <Text style={[styles.defaultSub, { color: colors.textSecondary }]}>Use it for new trips</Text>
            </View>
            <Switch
              value={makeDefault}
              onValueChange={setMakeDefault}
              trackColor={{ false: '#C4C8CA', true: palette.teal }}
              thumbColor="#FEFFFF"
              disabled={saving}
            />
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.addButton, saving && styles.addButtonDisabled]}
          onPress={handleAddCard}
          disabled={saving}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <View style={styles.saveRow}>
              <Ionicons name="lock-closed" size={18} color="#fff" />
              <Text style={styles.addButtonText}>{existing ? 'Save' : 'Save card'}</Text>
            </View>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: SCREEN_WIDTH,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 44,
  },
  navTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: 16,
  },
  navSpacer: {
    width: 40,
  },
  scrollContent: {
    paddingHorizontal: 22 * scale,
    paddingTop: 8,
  },
  lead: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
  },
  securedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    marginBottom: 20,
  },
  securedText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: '#635BFF',
  },
  fieldLabel: {
    fontFamily: fonts.bold,
    fontSize: 12,
    marginBottom: 6,
    marginTop: 4,
  },
  inputBox: {
    minHeight: 52,
    borderRadius: radius.field || 12,
    borderWidth: 1,
    justifyContent: 'center',
    marginBottom: 12,
    paddingHorizontal: 14,
  },
  cardFieldBox: {
    marginBottom: 4,
  },
  cardField: {
    width: '100%',
    height: 52,
  },
  cardFieldHint: {
    fontFamily: fonts.regular,
    fontSize: 12,
    marginBottom: 12,
  },
  input: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    paddingVertical: 12,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 12,
  },
  halfField: {
    flex: 1,
  },
  countryTouch: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  countrySection: {
    zIndex: 2,
  },
  dropdownMenu: {
    borderRadius: 12,
    borderWidth: 1,
    marginTop: -8,
    marginBottom: 12,
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  replaceHint: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    marginBottom: 10,
  },
  defaultRow: {
    marginTop: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
      },
      android: { elevation: 1 },
    }),
  },
  defaultTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
  },
  defaultSub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    marginTop: 2,
  },
  addButton: {
    backgroundColor: palette.teal,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  addButtonDisabled: {
    opacity: 0.7,
  },
  saveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addButtonText: {
    color: '#fff',
    fontFamily: fonts.heavy,
    fontSize: 17,
  },
});
