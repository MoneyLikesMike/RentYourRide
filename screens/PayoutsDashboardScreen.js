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

function formatMoney(amount, currency = 'cad') {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '$0.00';
  return `$${value.toFixed(2)} ${String(currency || 'cad').toUpperCase()}`;
}

function formatPayoutDate(value) {
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleDateString('en-CA', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function statusLabel(status) {
  const key = String(status || '').toLowerCase();
  if (key === 'paid') return 'Paid';
  if (key === 'in_transit') return 'In transit';
  if (key === 'canceled' || key === 'cancelled') return 'Cancelled';
  if (key === 'failed') return 'Failed';
  return 'Pending';
}

export default function PayoutsDashboardScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isReady } = useAuth();
  const [pendingAmount, setPendingAmount] = useState(null);
  const [currency, setCurrency] = useState('cad');
  const [payouts, setPayouts] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      if (!isAuthenticated || !isReady) {
        setPendingAmount(null);
        setPayouts([]);
        setLoaded(true);
        return undefined;
      }
      (async () => {
        try {
          const data = await payoutsSummary();
          if (cancelled) return;
          if (data && typeof data.pendingAmount === 'number') {
            setPendingAmount(data.pendingAmount);
            setCurrency(typeof data.currency === 'string' ? data.currency : 'cad');
          } else {
            setPendingAmount(null);
          }
          const rows = Array.isArray(data?.payouts)
            ? data.payouts
            : Array.isArray(data?.transfers)
              ? data.transfers
              : [];
          setPayouts(rows);
        } catch {
          if (!cancelled) {
            setPendingAmount(null);
            setPayouts([]);
          }
        } finally {
          if (!cancelled) setLoaded(true);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [isAuthenticated, isReady]),
  );

  const showPending = loaded && pendingAmount != null && isAuthenticated;
  const showEmpty = loaded && payouts.length === 0;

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
        {showPending ? (
          <View style={styles.apiBanner}>
            <Text style={styles.apiBannerLabel}>Pending balance</Text>
            <Text style={styles.apiBannerValue}>
              {formatMoney(pendingAmount, currency)}
            </Text>
          </View>
        ) : null}

        {payouts.length ? (
          <View style={styles.list}>
            <Text style={styles.listTitle}>Recent payouts</Text>
            {payouts.map((row) => (
              <View key={row.id || `${row.date}-${row.amount}`} style={styles.row}>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowDate}>{formatPayoutDate(row.date)}</Text>
                  <Text style={styles.rowMeta}>
                    {[
                      row.bankLast4 ? `Bank ending ${row.bankLast4}` : null,
                      statusLabel(row.status),
                    ].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Text style={styles.rowAmount}>
                  {formatMoney(row.amount, row.currency || currency)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {showEmpty ? (
          <View style={styles.empty}>
            <Text style={styles.emptyBody}>
              Your payouts will show here after your first trip.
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
  list: {
    gap: 4 * scale,
    marginBottom: 12 * scale,
  },
  listTitle: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 15 * scale,
    color: COLORS.BLACK,
    marginBottom: 8 * scale,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12 * scale,
    paddingVertical: 12 * scale,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgb(235, 235, 235)',
  },
  rowCopy: {
    flex: 1,
    gap: 2 * scale,
  },
  rowDate: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 14 * scale,
    color: COLORS.BLACK,
  },
  rowMeta: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 12 * scale,
    color: 'rgb(140, 140, 140)',
  },
  rowAmount: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 14 * scale,
    color: COLORS.GREENY_BLUE_TWO,
  },
  empty: {
    backgroundColor: 'rgb(250, 250, 250)',
    borderRadius: 12 * scale,
    padding: 18 * scale,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgb(235, 235, 235)',
  },
  emptyBody: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14 * scale,
    lineHeight: 20 * scale,
    color: 'rgb(140, 140, 140)',
  },
});
