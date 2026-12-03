import React, { useCallback, useState } from 'react';
import { uiScale } from '../utils/uiScale';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { FONTS } from '../constants/fonts';
import { useAuth } from '../context/AuthContext';
import { payoutsSummary } from '../services/payoutsApi';

const scale = uiScale;
const TAB_CLEARANCE = 96 * scale;

export default function PayoutsDashboardScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isReady } = useAuth();
  const [stripeBalance, setStripeBalance] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      if (!isAuthenticated || !isReady) {
        setStripeBalance(null);
        setLoaded(true);
        return undefined;
      }
      (async () => {
        try {
          const data = await payoutsSummary();
          if (!cancelled && data && typeof data.pendingAmount === 'number') {
            setStripeBalance({
              pendingAmount: data.pendingAmount,
              currency: typeof data.currency === 'string' ? data.currency : 'cad',
            });
          } else if (!cancelled) {
            setStripeBalance(null);
          }
        } catch {
          if (!cancelled) setStripeBalance(null);
        } finally {
          if (!cancelled) setLoaded(true);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [isAuthenticated, isReady]),
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Svg width={23 * scale} height={23 * scale} viewBox="0 0 48 48" fill="none">
            <Path
              d="M31 8L17 24L31 40"
              stroke={COLORS.MANGO_TWO}
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </TouchableOpacity>
        <View style={styles.headerTextFlexWrapper}>
          <Text style={styles.headerText}>PAYOUTS</Text>
        </View>
        <View style={styles.headerRightSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + TAB_CLEARANCE },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.lead}>
          Pending balance from Stripe Connect. Earnings charts arrive with the Payouts redesign.
        </Text>

        {loaded && stripeBalance && isAuthenticated ? (
          <View style={styles.apiBanner}>
            <Text style={styles.apiBannerLabel}>Stripe Connect · pending balance</Text>
            <Text style={styles.apiBannerValue}>
              ${stripeBalance.pendingAmount.toFixed(2)} {stripeBalance.currency.toUpperCase()}
            </Text>
          </View>
        ) : null}

        {loaded && !stripeBalance ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No payouts yet</Text>
            <Text style={styles.emptyBody}>
              When trips complete, pending and paid-out amounts will show up here.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12 * scale,
    paddingHorizontal: 20 * scale,
    backgroundColor: '#fff',
  },
  backButton: {
    width: 44 * scale,
    height: 44 * scale,
    marginRight: 8 * scale,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTextFlexWrapper: {
    flex: 1,
    marginLeft: 39,
    marginRight: 39,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerRightSpacer: {
    width: 39,
  },
  headerText: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 15 * scale,
    color: 'rgb(100,100,100)',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  scroll: {
    paddingHorizontal: 20 * scale,
    paddingTop: 8 * scale,
  },
  lead: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 13 * scale,
    lineHeight: 19 * scale,
    color: 'rgb(140, 140, 140)',
    marginBottom: 18 * scale,
  },
  apiBanner: {
    backgroundColor: 'rgb(250, 250, 250)',
    borderRadius: 12 * scale,
    padding: 14 * scale,
    marginBottom: 16 * scale,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgb(235, 235, 235)',
  },
  apiBannerLabel: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 11 * scale,
    color: 'rgb(140, 140, 140)',
    marginBottom: 6 * scale,
    letterSpacing: 0.2,
  },
  apiBannerValue: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 18 * scale,
    color: COLORS.GREENY_BLUE_TWO,
  },
  empty: {
    backgroundColor: 'rgb(250, 250, 250)',
    borderRadius: 12 * scale,
    padding: 18 * scale,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgb(235, 235, 235)',
    gap: 8 * scale,
  },
  emptyTitle: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 16 * scale,
    color: COLORS.BLACK,
  },
  emptyBody: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 13 * scale,
    lineHeight: 19 * scale,
    color: 'rgb(140, 140, 140)',
  },
});
