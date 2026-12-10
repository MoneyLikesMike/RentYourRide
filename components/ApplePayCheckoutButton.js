import React from 'react';
import { uiScale } from '../utils/uiScale';
import { View, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import { PlatformPayButton, PlatformPay } from '@stripe/stripe-react-native';
import { isApplePayConfigured } from '../constants/stripe';

const scale = uiScale;
const BUTTON_HEIGHT = 52 * scale;
const BUTTON_RADIUS = 12 * scale;

/**
 * Official Apple Pay button — iOS + flag only. Android renders nothing.
 * @param {'book'|'setup'|'plain'} [variant='plain']
 */
export default function ApplePayCheckoutButton({
  onPress,
  loading = false,
  disabled = false,
  variant = 'plain',
}) {
  if (Platform.OS !== 'ios' || !isApplePayConfigured()) return null;

  const type =
    variant === 'book'
      ? PlatformPay.ButtonType.Book
      : variant === 'setup'
        ? PlatformPay.ButtonType.SetUp
        : PlatformPay.ButtonType.Default;

  if (loading) {
    return (
      <View style={[styles.buttonShell, styles.loadingShell]}>
        <ActivityIndicator color="#FFF" />
      </View>
    );
  }

  return (
    <View style={styles.buttonShell}>
      <PlatformPayButton
        onPress={onPress}
        type={type}
        appearance={PlatformPay.ButtonStyle.Black}
        // New Arch / stripe-react-native 0.77: buttonBorderRadius is Int32.
        borderRadius={Math.round(BUTTON_RADIUS)}
        disabled={disabled}
        style={styles.nativeButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  buttonShell: {
    width: '100%',
    height: BUTTON_HEIGHT,
    borderRadius: BUTTON_RADIUS,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  loadingShell: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111',
  },
  nativeButton: {
    width: '100%',
    height: BUTTON_HEIGHT,
  },
});
