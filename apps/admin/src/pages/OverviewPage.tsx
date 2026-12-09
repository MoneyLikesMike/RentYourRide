import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Typography,
} from '@mui/material';
import { fetchOverview } from '../api/overview';
import { colors } from '../constants/brand';
import {
  formatActivityWhen,
  formatKpiDelta,
  formatMoney,
} from '../utils/format';
import {
  rangeForPreset,
  type OverviewPreset,
  ymd,
} from '../utils/overviewRange';

const PRESETS: { key: OverviewPreset; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: 'month', label: 'This month' },
  { key: 'custom', label: 'Custom' },
];

export default function OverviewPage() {
  const [preset, setPreset] = useState<OverviewPreset>('7d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const range = useMemo(
    () => rangeForPreset(preset, customFrom, customTo),
    [preset, customFrom, customTo],
  );

  const { data, isPending, error } = useQuery({
    queryKey: ['admin-overview', range.from, range.to],
    queryFn: () => fetchOverview(range.from, range.to),
    enabled: preset !== 'custom' || !!(customFrom && customTo),
  });

  const attention = data
    ? [
        {
          key: 'requestsExpiringWithin2h',
          label: 'Requests expiring in 2 h',
          count: data.needsAttention.requestsExpiringWithin2h,
          to: '/trips?status=requests',
          tone: 'warn' as const,
        },
        {
          key: 'returnsOverdue',
          label: 'Returns overdue',
          count: data.needsAttention.returnsOverdue,
          to: '/trips?attention=returns_overdue',
          tone: 'err' as const,
        },
        {
          key: 'returnedAwaitingInspection24h',
          label: 'Awaiting inspection 24 h+',
          count: data.needsAttention.returnedAwaitingInspection24h,
          to: '/trips?attention=awaiting_inspection',
          tone: 'warn' as const,
        },
        {
          key: 'declinedAfterTripOrExtensionCharges',
          label: 'After-trip charge declined',
          count: data.needsAttention.declinedAfterTripOrExtensionCharges,
          to: '/trips?status=completed&payout=flagged',
          tone: 'err' as const,
        },
        {
          key: 'breakdownHoldsOpen',
          label: 'Breakdown holds open',
          count: data.needsAttention.breakdownHoldsOpen,
          to: '/trips?status=on_road',
          tone: 'warn' as const,
        },
        {
          key: 'hostPayoutsFailedOrFlagged',
          label: 'Payout failed or flagged',
          count: data.needsAttention.hostPayoutsFailedOrFlagged,
          to: '/payouts?tab=payouts&status=failed_or_flagged',
          tone: 'warn' as const,
        },
        {
          key: 'hostPayoutsOverdueOrHeld',
          label: 'Payouts overdue or held',
          count: data.needsAttention.hostPayoutsOverdueOrHeld ?? 0,
          to: '/payouts?tab=payouts&status=overdue_or_held',
          tone: 'warn' as const,
        },
        {
          key: 'stripeRequirementsPastDue',
          label: 'Stripe requirements past due',
          count: data.needsAttention.stripeRequirementsPastDue,
          to: '/payouts?tab=accounts&filter=past_due',
          tone: 'warn' as const,
        },
        {
          key: 'newSupportCases',
          label: 'New support cases',
          count: data.needsAttention.newSupportCases,
          to: '/support?tab=cases&status=new',
          tone: 'teal' as const,
        },
        {
          key: 'crispChatsWaiting',
          label: data.needsAttention.crispOldestWaitingLabel
            ? `Crisp chats waiting · oldest ${data.needsAttention.crispOldestWaitingLabel}`
            : 'Crisp chats waiting',
          count: data.needsAttention.crispChatsWaiting ?? 0,
          to: '/support?tab=live&state=waiting',
          tone: 'teal' as const,
        },
        {
          key: 'tripReportsUnhandled',
          label: 'Trip reports unhandled',
          count: data.needsAttention.tripReportsUnhandled,
          to: '/support?tab=reports&handled=open',
          tone: 'warn' as const,
        },
        {
          key: 'licencesStuckOver48h',
          label: 'Licences stuck over 48 h',
          count: data.needsAttention.licencesStuckOver48h,
          to: '/licences?group=stuck',
          tone: 'grey' as const,
        },
      ]
    : [];

  const maxChartBookings = Math.max(
    ...(data?.chart.map((d) => d.bookings) ?? [1]),
    1,
  );

  return (
    <Stack spacing={2.5}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        alignItems={{ sm: 'center' }}
        spacing={1.5}
      >
        <Typography variant="h1" sx={{ flex: 1 }}>
          Overview
        </Typography>
        <Stack direction="row" flexWrap="wrap" gap={0.75}>
          {PRESETS.map((p) => (
            <Chip
              key={p.key}
              label={p.label}
              onClick={() => setPreset(p.key)}
              variant={preset === p.key ? 'filled' : 'outlined'}
              sx={{
                fontWeight: 700,
                bgcolor: preset === p.key ? colors.nightRoad : colors.white,
                color: preset === p.key ? '#fff' : colors.nightRoad,
                borderColor: colors.separator,
              }}
            />
          ))}
        </Stack>
      </Stack>

      {preset === 'custom' ? (
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
          <input
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            style={{ padding: 8, borderRadius: 8, border: `1px solid ${colors.separator}` }}
          />
          <Typography color="text.secondary">to</Typography>
          <input
            type="date"
            value={customTo}
            max={ymd(new Date())}
            onChange={(e) => setCustomTo(e.target.value)}
            style={{ padding: 8, borderRadius: 8, border: `1px solid ${colors.separator}` }}
          />
        </Stack>
      ) : null}

      {error ? (
        <Alert severity="error">{(error as Error).message}</Alert>
      ) : null}

      {isPending ? (
        <Box display="flex" justifyContent="center" py={8}>
          <CircularProgress />
        </Box>
      ) : data ? (
        <>
          <Box
            display="grid"
            gridTemplateColumns={{
              xs: '1fr 1fr',
              sm: 'repeat(3, 1fr)',
              lg: 'repeat(5, 1fr)',
            }}
            gap={1.75}
          >
            <Kpi
              label="Bookings made"
              value={String(data.kpis.bookingsMade.value)}
              detail={formatKpiDelta(data.kpis.bookingsMade)}
            />
            <Kpi
              label="On the road now"
              value={String(data.kpis.tripsOnRoadNow.value)}
              detail=""
            />
            <Kpi
              label="Trips completed"
              value={String(data.kpis.tripsCompleted.value)}
              detail={formatKpiDelta(data.kpis.tripsCompleted)}
            />
            <Kpi
              label="Gross booking value"
              value={formatMoney(data.kpis.grossBookingValueCents.value)}
              detail={formatKpiDelta(data.kpis.grossBookingValueCents, {
                moneyCents: true,
              })}
              isMoney
            />
            <Kpi
              label="RYR revenue"
              value={formatMoney(data.kpis.ryrRevenueCents.value)}
              detail={formatKpiDelta(data.kpis.ryrRevenueCents, { moneyCents: true })}
              isMoney
            />
            <Kpi
              label="Host payouts sent"
              value={formatMoney(data.kpis.hostPayoutsSentCents.value)}
              detail={formatKpiDelta(data.kpis.hostPayoutsSentCents, {
                moneyCents: true,
              })}
              isMoney
            />
            <Kpi
              label="Payouts waiting"
              value={String(data.kpis.hostPayoutsWaiting.value)}
              detail=""
            />
            <Kpi
              label="New members"
              value={String(data.kpis.newMembers.value)}
              detail={formatKpiDelta(data.kpis.newMembers)}
            />
            <Kpi
              label="Listings published"
              value={String(data.kpis.newListingsPublished.value)}
              detail={formatKpiDelta(data.kpis.newListingsPublished)}
            />
            <Kpi
              label="Licences verified"
              value={String(data.kpis.licencesVerified.value)}
              detail={formatKpiDelta(data.kpis.licencesVerified)}
            />
          </Box>

          <Box
            display="grid"
            gridTemplateColumns={{ xs: '1fr', lg: '1.55fr 1fr' }}
            gap={2.25}
            alignItems="start"
          >
            <Paper sx={{ p: 2.5 }}>
              <Typography fontWeight={800} mb={1.5}>
                Needs attention
              </Typography>
              <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {attention.map((row) => (
                  <Box
                    component={Link}
                    to={row.to}
                    key={row.key}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.5,
                      py: 1.25,
                      borderBottom: `1px solid ${colors.separator}`,
                      opacity: row.count > 0 ? 1 : 0.55,
                      textDecoration: 'none',
                      color: 'inherit',
                      '&:hover': { bgcolor: colors.page },
                    }}
                  >
                    <AttentionPill label={row.label} tone={row.tone} />
                    <Typography
                      sx={{
                        ml: 'auto',
                        color: colors.nightRoad,
                        fontWeight: 700,
                        bgcolor: colors.page,
                        px: 1.25,
                        py: 0.5,
                        borderRadius: 999,
                      }}
                    >
                      {row.count}
                    </Typography>
                  </Box>
                ))}
              </Stack>
            </Paper>

            <Stack spacing={2.25}>
              <Paper sx={{ p: 2.5 }}>
                <Typography fontWeight={800} mb={1}>
                  Bookings and revenue
                </Typography>
                <Box
                  display="flex"
                  alignItems="flex-end"
                  gap={1}
                  height={150}
                  pt={1}
                >
                  {data.chart.map((day) => (
                    <Box
                      key={day.date}
                      flex={1}
                      sx={{
                        height: `${Math.max(8, (day.bookings / maxChartBookings) * 100)}%`,
                        bgcolor:
                          day.date === data.chart[data.chart.length - 1]?.date
                            ? colors.teal
                            : colors.mint,
                        borderRadius: '8px 8px 3px 3px',
                      }}
                      title={`${day.date}: ${day.bookings} bookings, ${formatMoney(day.revenueCents)}`}
                    />
                  ))}
                </Box>
                <Box display="flex" justifyContent="space-between" mt={0.75}>
                  {data.chart.map((day) => (
                    <Typography
                      key={`${day.date}-lbl`}
                      variant="caption"
                      color="text.secondary"
                      fontWeight={600}
                    >
                      {chartDayLabel(day.date)}
                    </Typography>
                  ))}
                </Box>
              </Paper>

              <Paper sx={{ p: 2.5 }}>
                <Typography fontWeight={800} mb={1}>
                  Latest activity
                </Typography>
                <Table size="small">
                  <TableBody>
                    {data.latestActivity.slice(0, 8).map((item, i) => (
                      <TableRow key={i} hover>
                        <TableCell sx={{ width: 120, color: 'text.secondary' }}>
                          {formatActivityWhen(String(item.at ?? ''))}
                        </TableCell>
                        <TableCell>{activityLine(item)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Paper>
            </Stack>
          </Box>
        </>
      ) : null}
    </Stack>
  );
}

function Kpi({
  label,
  value,
  detail,
  isMoney,
}: {
  label: string;
  value: string;
  detail: string;
  isMoney?: boolean;
}) {
  const down = detail.includes('-') && detail.includes('%');
  return (
    <Paper sx={{ p: 2 }}>
      <Typography
        variant="caption"
        fontWeight={700}
        color="text.secondary"
        display="block"
      >
        {label}
      </Typography>
      <Typography
        sx={{
          fontFamily: '"Carter One", serif',
          fontSize: isMoney ? '1.35rem' : '1.75rem',
          my: 0.75,
        }}
      >
        {value}
      </Typography>
      {detail ? (
        <Typography
          variant="caption"
          fontWeight={700}
          color={down ? 'error.main' : 'secondary.main'}
        >
          {detail}
        </Typography>
      ) : null}
    </Paper>
  );
}

function AttentionPill({
  label,
  tone,
}: {
  label: string;
  tone: 'err' | 'warn' | 'teal' | 'grey';
}) {
  const map = {
    err: { bg: colors.errorTint, color: colors.error },
    warn: { bg: colors.warningTint, color: '#9A5B12' },
    teal: { bg: colors.mint, color: colors.deepTeal },
    grey: { bg: '#EEF0F0', color: colors.textSecondary },
  }[tone];
  return (
    <Chip
      label={label}
      size="small"
      sx={{ bgcolor: map.bg, color: map.color, fontWeight: 800, fontSize: '0.72rem' }}
    />
  );
}

function chartDayLabel(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00`);
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

function activityLine(item: Record<string, unknown>): string {
  const type = String(item.type ?? '');
  if (type === 'booking_created') {
    const car = item.listingTitle ? ` · ${item.listingTitle}` : '';
    return `New booking · ${item.tripNumber ?? item.bookingId}${car}`;
  }
  if (type === 'member_joined') {
    return `New member · ${item.email ?? item.userId}`;
  }
  if (type === 'listing_published') {
    return `Listing published · ${item.title ?? item.listingId}`;
  }
  if (type === 'listing_created') {
    return `Listing created · ${item.title ?? item.listingId}`;
  }
  if (type === 'booking_cancelled') {
    return `Trip ${item.status} · ${item.tripNumber ?? item.bookingId}`;
  }
  return JSON.stringify(item);
}