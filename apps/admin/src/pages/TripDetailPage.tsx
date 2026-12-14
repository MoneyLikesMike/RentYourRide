import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  IconButton,
  Paper,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import {
  declineBreakdown,
  fetchBookingFull,
  refundAfterTripCharge,
  refundBreakdown,
} from '../api/bookings';
import { markTripReportHandled } from '../api/support';
import CrispMessageDialog from '../components/CrispMessageDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import MergeIntoExtensionDialog from '../components/MergeIntoExtensionDialog';
import StatusPill from '../components/StatusPill';
import { colors } from '../constants/brand';
import {
  formatMoney,
  formatMoneyDollars,
  formatWinnipegDateTime,
} from '../utils/format';
type PhotoRow = {
  photo: string;
  createdAt: string | null;
  takenBy?: string;
  step?: string;
};

type TripReportView = {
  id: string | number;
  issues?: string[];
  issue?: string | null;
  note?: string;
  reportedBy?: string | null;
  reportedAt?: string | null;
  createdAt?: string | null;
  photos?: string[];
  handledAt?: string | null;
  handledBy?: string | null;
};

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [photoTab, setPhotoTab] = useState(0);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    action: () => void;
  } | null>(null);
  const [markReportId, setMarkReportId] = useState<string | null>(null);
  const [crispOpen, setCrispOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [crispToast, setCrispToast] = useState<{
    message: string;
    severity: 'success' | 'error';
  } | null>(null);

  const { data, isPending, error } = useQuery({
    queryKey: ['admin-trip', id],
    queryFn: () => fetchBookingFull(id!),
    enabled: !!id,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-trip', id] });
  };

  const refundCharge = useMutation({
    mutationFn: (chargeKey: string) => refundAfterTripCharge(id!, chargeKey),
    onSuccess: invalidate,
  });
  const breakdownDecline = useMutation({
    mutationFn: () => declineBreakdown(id!),
    onSuccess: invalidate,
  });
  const breakdownRefund = useMutation({
    mutationFn: () => refundBreakdown(id!),
    onSuccess: invalidate,
  });
  const markReport = useMutation({
    mutationFn: (reportId: string) => markTripReportHandled(id!, reportId),
    onSuccess: invalidate,
  });

  const photoTabs = useMemo(() => {
    if (!data) return [];
    return [
      {
        key: 'hostCheckIn',
        label: 'Host check-in',
        who: 'Host',
        reg: data.checkInAndReturn.hostCheckIn,
      },
      {
        key: 'guestCheckIn',
        label: 'Guest check-in',
        who: 'Guest',
        reg: data.checkInAndReturn.guestCheckIn,
      },
      {
        key: 'hostReturn',
        label: 'Host return',
        who: 'Host',
        reg: data.checkInAndReturn.hostReturn,
      },
      {
        key: 'guestReturn',
        label: 'Guest return',
        who: 'Guest',
        reg: data.checkInAndReturn.guestReturn,
      },
    ];
  }, [data]);

  const activeWho = photoTabs[photoTab]?.who ?? 'Guest';
  const activePhotos = useMemo(() => {
    const rows = photoTabs[photoTab]?.reg?.conditionPhotos ?? [];
    return rows
      .filter((p) => typeof p.photo === 'string' && p.photo.trim())
      .map((p) => ({ ...p, takenBy: activeWho })) as PhotoRow[];
  }, [photoTabs, photoTab, activeWho]);

  useEffect(() => {
    if (lightboxIndex == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((i) =>
          i == null ? i : Math.min(activePhotos.length - 1, i + 1),
        );
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i == null ? i : Math.max(0, i - 1)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, activePhotos.length]);

  if (isPending) {
    return (
      <Box display="flex" justifyContent="center" py={10}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !data) {
    return (
      <Alert severity="error">{(error as Error)?.message ?? 'Trip not found'}</Alert>
    );
  }

  const { summary, pricing, paymentMethod } = data;
  const guestPaid = (pricing.guestPaid ?? null) as Record<string, unknown> | null;
  const pi = summary.stripePaymentIntentId;
  const stripePiUrl = pi ? `https://dashboard.stripe.com/payments/${pi}` : null;
  const holdOpen = !!data.breakdown.holdOpen;
  const readings = data.checkInAndReturn.readings as {
    checkIn?: { fuel?: string | null; odometerLabel?: string | null; fuelLabel?: string | null } | null;
    return?: { fuel?: string | null; odometerLabel?: string | null; fuelLabel?: string | null } | null;
    guestCheckIn?: Record<string, unknown> | null;
    hostCheckIn?: Record<string, unknown> | null;
    guestReturn?: Record<string, unknown> | null;
    hostReturn?: Record<string, unknown> | null;
    difference?: {
      fuel?: {
        checkIn?: unknown;
        return?: unknown;
        label?: string | null;
        guestCheckIn?: unknown;
        hostCheckIn?: unknown;
        guestReturn?: unknown;
        hostReturn?: unknown;
      };
      km?: {
        checkIn?: number | null;
        return?: number | null;
        delta?: number | null;
        checkInLabel?: string | null;
        returnLabel?: string | null;
        deltaLabel?: string | null;
        guestCheckInLabel?: string | null;
        hostCheckInLabel?: string | null;
        guestReturnLabel?: string | null;
        hostReturnLabel?: string | null;
        returnLower?: boolean;
        warning?: string | null;
      };
    } | null;
  };
  const agreement = data.agreement as {
    host?: { signerName?: string | null; signedAt?: string | null; termsVersion?: string | null };
    guest?: { signerName?: string | null; signedAt?: string | null; termsVersion?: string | null };
  };
  const conversation = data.conversation as {
    id: string;
    messages: Array<{
      id: string;
      text: string | null;
      createdAt: string;
      senderFullName: string;
    }>;
  } | null;
  const tripReports = data.reports as TripReportView[];
  const helpRequests = data.helpRequests ?? [];

  const lightboxPhoto =
    lightboxIndex != null ? activePhotos[lightboxIndex] ?? null : null;

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 1400, width: '100%', mx: 'auto' }}>
      <Paper sx={{ p: 2.5 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start">
          {summary.listingCoverUrl ? (
            <Box
              component="img"
              src={summary.listingCoverUrl}
              alt=""
              sx={{ width: 120, height: 80, borderRadius: 2, objectFit: 'cover', flexShrink: 0 }}
            />
          ) : null}
          <Box flex={1} minWidth={0}>
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" mb={1}>
              <Typography variant="h1" sx={{ fontSize: '1.5rem' }}>
                {summary.listingTitle}
              </Typography>
              <StatusPill status={summary.status} />
            </Stack>
            <Typography fontWeight={800} mb={1} sx={{ whiteSpace: 'nowrap' }}>
              {summary.tripNumber}
            </Typography>
            {summary.mergedInto ? (
              <Alert severity="info" sx={{ mb: 1 }}>
                Merged into{' '}
                <Link to={`/trips/${summary.mergedInto.bookingId}`} style={{ fontWeight: 800 }}>
                  {summary.mergedInto.tripNumber}
                </Link>{' '}
                as an extension ·{' '}
                {summary.mergedInto.mergedAt
                  ? formatWinnipegDateTime(summary.mergedInto.mergedAt)
                  : 'time not recorded'}{' '}
                · {summary.mergedInto.by}
              </Alert>
            ) : null}
            <Stack direction="row" gap={1} flexWrap="wrap">
              <ChipLink to={`/members/${summary.host.id}`} label={`Host · ${summary.host.fullName}`} />
              <ChipLink to={`/members/${summary.guest.id}`} label={`Guest · ${summary.guest.fullName}`} />
            </Stack>
          </Box>
          <Stack direction="row" flexWrap="wrap" gap={1}>
            <Button variant="contained" onClick={() => setCrispOpen(true)}>
              Message in Crisp
            </Button>
            {summary.status === 'confirmed' ? (
              <Button variant="outlined" onClick={() => setMergeOpen(true)}>
                Merge into extension…
              </Button>
            ) : null}
            {stripePiUrl ? (
              <Button href={stripePiUrl} target="_blank" rel="noopener noreferrer" variant="outlined">
                Open in Stripe
              </Button>
            ) : null}
          </Stack>
        </Stack>
      </Paper>

      <Box
        display="grid"
        gridTemplateColumns={{ xs: '1fr', lg: 'minmax(0, 1.05fr) minmax(0, 0.95fr)' }}
        gap={2.5}
        alignItems="start"
        sx={{ width: '100%', overflow: 'hidden' }}
      >
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Section title="Timeline">
            {data.timeline.length === 0 ? (
              <Typography color="text.secondary" fontWeight={600}>
                No timeline events yet.
              </Typography>
            ) : (
              <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {data.timeline.map((ev) => (
                  <Box
                    component="li"
                    key={ev.key}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '12px minmax(0, 1fr) auto',
                      gap: 1.5,
                      py: 1,
                      alignItems: 'center',
                    }}
                  >
                    <Box
                      sx={{
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        bgcolor: colors.teal,
                        flexShrink: 0,
                      }}
                    />
                    <Typography fontWeight={700}>{ev.label}</Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      fontWeight={600}
                      sx={{ whiteSpace: 'nowrap' }}
                    >
                      {formatWinnipegDateTime(ev.at)}
                    </Typography>
                  </Box>
                ))}
              </Stack>
            )}
          </Section>

          <Section title="Check-in and return">
            <Tabs
              value={photoTab}
              onChange={(_, v) => setPhotoTab(v)}
              variant="scrollable"
              sx={{ mb: 1.5, borderBottom: 1, borderColor: 'divider' }}
            >
              {photoTabs.map((t) => (
                <Tab
                  key={t.key}
                  label={`${t.label}${t.reg?.conditionPhotos?.length ? ` (${t.reg.conditionPhotos.length})` : ''}`}
                  sx={{ fontWeight: 800, textTransform: 'none' }}
                />
              ))}
            </Tabs>
            {activePhotos.length ? (
              <PhotoGrid
                photos={activePhotos}
                onOpen={(i) => setLightboxIndex(i)}
              />
            ) : (
              <Typography color="text.secondary" fontWeight={600}>
                No photos in this tab.
              </Typography>
            )}
            {photoTabs[photoTab]?.reg?.damageNotes ? (
              <Typography mt={1.5} fontWeight={600} color="text.secondary">
                Notes: {photoTabs[photoTab]?.reg?.damageNotes}
              </Typography>
            ) : null}

            <Typography fontWeight={800} mt={2.5} mb={1}>
              Readings
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell />
                  <TableCell>Check-in</TableCell>
                  <TableCell>Return</TableCell>
                  <TableCell>Difference</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Fuel</TableCell>
                  <TableCell>
                    {sideBySideReading(
                      readings.difference?.fuel?.guestCheckIn ?? readings.guestCheckIn?.fuel,
                      readings.difference?.fuel?.hostCheckIn ?? readings.hostCheckIn?.fuel,
                    )}
                  </TableCell>
                  <TableCell>
                    {sideBySideReading(
                      readings.difference?.fuel?.guestReturn ?? readings.guestReturn?.fuel,
                      readings.difference?.fuel?.hostReturn ?? readings.hostReturn?.fuel,
                    )}
                  </TableCell>
                  <TableCell>{readings.difference?.fuel?.label ?? '—'}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Odometer</TableCell>
                  <TableCell>
                    {sideBySideReading(
                      readings.difference?.km?.guestCheckInLabel ??
                        readingKm(readings.guestCheckIn),
                      readings.difference?.km?.hostCheckInLabel ??
                        readingKm(readings.hostCheckIn),
                    )}
                  </TableCell>
                  <TableCell
                    sx={
                      readings.difference?.km?.returnLower
                        ? { color: 'error.main', fontWeight: 800 }
                        : undefined
                    }
                  >
                    {sideBySideReading(
                      readings.difference?.km?.guestReturnLabel ??
                        readingKm(readings.guestReturn),
                      readings.difference?.km?.hostReturnLabel ??
                        readingKm(readings.hostReturn),
                    )}
                  </TableCell>
                  <TableCell
                    sx={
                      readings.difference?.km?.returnLower
                        ? { color: 'error.main', fontWeight: 800 }
                        : undefined
                    }
                  >
                    {readings.difference?.km?.deltaLabel ?? '—'}
                    {readings.difference?.km?.warning ? (
                      <Typography
                        component="span"
                        display="block"
                        variant="caption"
                        color="error"
                        fontWeight={800}
                      >
                        {readings.difference.km.warning}
                      </Typography>
                    ) : null}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Section>

          <Section title="Reports">
            {tripReports.length === 0 ? (
              <Typography color="text.secondary" fontWeight={600}>
                No reports.
              </Typography>
            ) : (
              tripReports.map((r) => {
                const reportId = String(r.id);
                const issues =
                  Array.isArray(r.issues) && r.issues.length
                    ? r.issues.map((item) => String(item))
                    : r.issue
                      ? [String(r.issue)]
                      : [];
                const photos = Array.isArray(r.photos)
                  ? r.photos.filter((p): p is string => typeof p === 'string' && !!p)
                  : [];
                return (
                  <Box
                    key={reportId}
                    mb={2}
                    pb={2}
                    sx={{
                      borderBottom: `1px solid ${colors.separator}`,
                      '&:last-child': { borderBottom: 'none', mb: 0, pb: 0 },
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={0.5}>
                      <Typography fontWeight={800}>
                        {issues.length ? issues.join(' · ') : 'Report'}
                        {r.reportedBy ? ` · ${String(r.reportedBy)}` : ''}
                      </Typography>
                      {r.handledAt ? (
                        <StatusPill status="handled" label="Handled" />
                      ) : (
                        <StatusPill status="new" label="Open" />
                      )}
                    </Stack>
                    <Typography fontWeight={600} sx={{ whiteSpace: 'pre-wrap' }}>
                      {String(r.note ?? '')}
                    </Typography>
                    {r.reportedAt || r.createdAt ? (
                      <Typography variant="caption" color="text.secondary" fontWeight={700}>
                        {formatWinnipegDateTime(String(r.reportedAt ?? r.createdAt))}
                      </Typography>
                    ) : null}
                    {r.handledAt ? (
                      <Typography variant="caption" display="block" color="text.secondary" fontWeight={700}>
                        Handled {formatWinnipegDateTime(String(r.handledAt))}
                        {r.handledBy ? ` · staff ${String(r.handledBy).slice(0, 8)}` : ''}
                      </Typography>
                    ) : null}
                    {photos.length > 0 ? (
                      <Box
                        display="grid"
                        gridTemplateColumns="repeat(auto-fill, minmax(100px, 1fr))"
                        gap={1}
                        mt={1}
                      >
                        {photos.map((url) => (
                          <Box
                            key={url}
                            component="a"
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            sx={{ borderRadius: '12px', overflow: 'hidden' }}
                          >
                            <Box
                              component="img"
                              src={url}
                              alt=""
                              sx={{
                                width: '100%',
                                height: 96,
                                objectFit: 'cover',
                                display: 'block',
                              }}
                            />
                          </Box>
                        ))}
                      </Box>
                    ) : null}
                    {!r.handledAt ? (
                      <Button
                        size="small"
                        variant="outlined"
                        sx={{ mt: 1 }}
                        onClick={() => setMarkReportId(reportId)}
                      >
                        Mark handled
                      </Button>
                    ) : null}
                  </Box>
                );
              })
            )}
            {helpRequests.length > 0 ? (
              <Box mt={tripReports.length > 0 ? 2.5 : 0}>
                <Typography fontWeight={800} mb={1}>
                  Help requests
                </Typography>
                <Stack spacing={1.25}>
                  {helpRequests.map((req) => (
                    <Box key={req.id}>
                      <Typography variant="caption" color="text.secondary" fontWeight={700}>
                        {formatWinnipegDateTime(req.createdAt)}
                      </Typography>
                      <Typography fontWeight={600}>{req.text || '(no text)'}</Typography>
                    </Box>
                  ))}
                </Stack>
              </Box>
            ) : null}
          </Section>

          <Section title="Agreement">
            <Line
              label="Host"
              value={agreementLine(agreement.host)}
            />
            <Line
              label="Guest"
              value={agreementLine(agreement.guest)}
            />
          </Section>

          <Section title="Conversation">
            {conversation?.messages?.length ? (
              <Stack spacing={1.25}>
                {conversation.messages.map((m) => (
                  <Box key={m.id}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      {m.senderFullName || 'Member'} · {formatWinnipegDateTime(m.createdAt)}
                    </Typography>
                    <Typography fontWeight={600}>{m.text || '(no text)'}</Typography>
                  </Box>
                ))}
              </Stack>
            ) : conversation?.id ? (
              <Typography fontWeight={700} color="text.secondary">
                No messages yet.
              </Typography>
            ) : (
              <Typography color="text.secondary" fontWeight={600}>
                No conversation.
              </Typography>
            )}
          </Section>

          <Section title="Notifications sent">
            {Array.isArray(data.notifyAttempts) && data.notifyAttempts.length > 0 ? (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>When</TableCell>
                    <TableCell>Channel</TableCell>
                    <TableCell>What was sent</TableCell>
                    <TableCell>Result</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.notifyAttempts.map((n, i) => {
                    const row = n as Record<string, unknown>;
                    return (
                      <TableRow key={i}>
                        <TableCell>
                          {formatWinnipegDateTime(
                            (row.createdAt ?? row.at ?? row.sentAt) as string,
                          )}
                        </TableCell>
                        <TableCell>
                          {String(row.channelLabel ?? row.channel ?? '—')}
                        </TableCell>
                        <TableCell>
                          {String(row.templateLabel ?? row.template ?? row.event ?? '—')}
                        </TableCell>
                        <TableCell>{String(row.resultLabel ?? '—')}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <Typography color="text.secondary" fontWeight={600}>
                No notifications logged.
              </Typography>
            )}
          </Section>
        </Stack>

        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Section title="Guest paid">
            {guestPaid ? (
              <>
                {Array.isArray(
                  (guestPaid as { lines?: GuestPaidLine[] }).lines,
                ) && (guestPaid as { lines: GuestPaidLine[] }).lines.length > 0 ? (
                  (guestPaid as { lines: GuestPaidLine[] }).lines.map((line, i) => (
                    <GuestPaidLineBlock key={i} line={line} />
                  ))
                ) : guestPaid.hasExtension ? (
                  <>
                    <Line
                      label="Original trip"
                      value={`${formatMoneyDollars(Number(guestPaid.pricePerDay))} × ${guestPaid.tripDays} = ${formatMoneyDollars(Number(guestPaid.rateTimesDays))}`}
                    />
                    <Line
                      label="Extension"
                      value={formatMoneyDollars(Number(guestPaid.extensionTotal))}
                    />
                  </>
                ) : (
                  <Line
                    label="Rate × days"
                    value={`${formatMoneyDollars(Number(guestPaid.pricePerDay))} × ${guestPaid.tripDays} = ${formatMoneyDollars(Number(guestPaid.rateTimesDays))}`}
                  />
                )}
                <Line
                  label="Total"
                  value={formatMoneyDollars(Number(guestPaid.total))}
                  bold
                />
              </>
            ) : (
              <Line label="Guest total" value={formatMoney(pricing.guestTotalCents)} bold />
            )}
            <Line
              label="Payment method"
              value={
                (paymentMethod as { label?: string } | null)?.label ||
                (paymentMethod?.last4
                  ? `${paymentMethod.brand ?? 'Card'} •••• ${paymentMethod.last4}`
                  : paymentMethod?.brand
                    ? `${paymentMethod.brand} (saved)`
                    : '—')
              }
            />
            {pi ? <Line label="PaymentIntent" value={pi} mono /> : null}
          </Section>

          <Section title="Charges">
            {data.chargeAttempts.length === 0 ? (
              <Typography color="text.secondary" fontWeight={600}>
                No extra charges
              </Typography>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Charge</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.chargeAttempts.map((c) => {
                    const label =
                      (c as { chargeLabel?: string }).chargeLabel || c.chargeKey;
                    return (
                      <TableRow key={c.id}>
                        <TableCell>{label}</TableCell>
                        <TableCell align="right">{formatMoney(c.amountCents)}</TableCell>
                        <TableCell>{c.status}</TableCell>
                        <TableCell align="right">
                          {c.canRefund !== false && c.status !== 'refunded' && c.chargeKey ? (
                            <Button
                              size="small"
                              onClick={() =>
                                setConfirm({
                                  title: 'Refund charge?',
                                  description: `Refund ${formatMoney(c.amountCents)} for ${label}?`,
                                  action: () => refundCharge.mutate(c.chargeKey),
                                })
                              }
                            >
                              Refund
                            </Button>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Section>

          <Section title="Extensions">
            {data.extensions.length === 0 ? (
              <Typography color="text.secondary" fontWeight={600}>
                No extensions.
              </Typography>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Old end → new</TableCell>
                    <TableCell align="right">Days</TableCell>
                    <TableCell align="right">Price</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Host payout</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.extensions.map((ext) => {
                    const row = ext as {
                      id: string;
                      previousEndMs?: number | string | null;
                      newEndMs?: number | string | null;
                      days?: number;
                      priceCents?: number;
                      status?: string;
                      hostPayoutStatus?: string | null;
                      hostPayoutCents?: number | null;
                    };
                    return (
                      <TableRow key={row.id}>
                        <TableCell>
                          {formatWinnipegDateTime(row.previousEndMs)}
                          <br />
                          <Typography variant="caption" color="text.secondary">
                            → {formatWinnipegDateTime(row.newEndMs)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">{row.days ?? '—'}</TableCell>
                        <TableCell align="right">
                          {row.priceCents != null ? formatMoney(row.priceCents) : '—'}
                        </TableCell>
                        <TableCell>{row.status ?? '—'}</TableCell>
                        <TableCell>
                          {row.hostPayoutStatus ?? '—'}
                          {row.hostPayoutCents != null
                            ? ` · ${formatMoney(row.hostPayoutCents)}`
                            : ''}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Section>

          <Section title="Breakdown">
            <Typography fontWeight={600} mb={1}>
              Hold open: {holdOpen ? 'Yes' : 'No'}
            </Typography>
            {holdOpen ? (
              <Stack direction="row" gap={1}>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() =>
                    setConfirm({
                      title: 'Decline breakdown refund?',
                      description: 'This records the decline on the trip breakdown hold.',
                      action: () => breakdownDecline.mutate(),
                    })
                  }
                >
                  Decline refund
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  onClick={() =>
                    setConfirm({
                      title: 'Refund breakdown?',
                      description: 'Refund unused days for breakdown on this trip?',
                      action: () => breakdownRefund.mutate(),
                    })
                  }
                >
                  Refund
                </Button>
              </Stack>
            ) : (
              <Typography color="text.secondary" fontWeight={600}>
                No open breakdown hold.
              </Typography>
            )}
          </Section>

          <Section title="Host payout">
            <Line
              label="Status"
              value={String(
                (data.hostPayout as { label?: string; status?: string }).label ??
                  (data.hostPayout as { status?: string }).status ??
                  '—',
              )}
            />
            <Line
              label="Host earnings"
              value={
                summary.mergedInto
                  ? `Moved to ${summary.mergedInto.tripNumber}`
                  : formatMoneyDollars(pricing.hostEarningsDollars)
              }
            />
            {(data.hostPayout as { summaryLabel?: string }).summaryLabel ? (
              <Line
                label="Parts"
                value={String((data.hostPayout as { summaryLabel?: string }).summaryLabel)}
              />
            ) : null}
            {Array.isArray((data.hostPayout as { slices?: unknown[] }).slices) &&
            ((data.hostPayout as { slices: Array<Record<string, unknown>> }).slices.length >
              0) ? (
              <Box mt={1}>
                {(
                  data.hostPayout as {
                    slices: Array<{
                      label?: string;
                      amountCents?: number;
                      statusLabel?: string;
                      status?: string | null;
                      transferId?: string | null;
                      transferAmountCents?: number | null;
                    }>;
                  }
                ).slices.map((slice, index) => (
                  <Box
                    key={`${slice.label}-${index}`}
                    sx={{
                      py: 0.75,
                      borderTop: index === 0 ? 'none' : `1px solid ${colors.separator}`,
                    }}
                  >
                    <Typography fontWeight={800}>
                      {slice.label} · {formatMoney(Number(slice.amountCents) || 0)}
                    </Typography>
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      color={
                        slice.status === 'amount_mismatch' ? colors.error : undefined
                      }
                    >
                      {slice.statusLabel || '—'}
                    </Typography>
                    {slice.status === 'amount_mismatch' &&
                    slice.transferAmountCents != null ? (
                      <Typography variant="body2" fontWeight={700} color={colors.error}>
                        Row {formatMoney(Number(slice.amountCents) || 0)} · Transfer{' '}
                        {formatMoney(Number(slice.transferAmountCents) || 0)}
                      </Typography>
                    ) : null}
                    {slice.transferId ? (
                      <Typography
                        variant="caption"
                        sx={{ fontFamily: 'ui-monospace, Menlo, monospace' }}
                      >
                        {slice.transferId}
                      </Typography>
                    ) : null}
                  </Box>
                ))}
              </Box>
            ) : null}
          </Section>

          {data.cancellation ? (
            <Section title="Cancellation">
              <Line label="By" value={String(data.cancellation.cancelledBy ?? '—')} />
              <Line
                label="When"
                value={formatWinnipegDateTime(data.cancellation.cancelledAt as string)}
              />
              <Line
                label="Refund"
                value={formatMoney(data.cancellation.refundCents as number)}
              />
            </Section>
          ) : null}
        </Stack>
      </Box>

      <CrispMessageDialog
        open={crispOpen}
        onClose={() => setCrispOpen(false)}
        recipients={[
          { userId: summary.guest.id, label: `Guest · ${summary.guest.fullName}` },
          { userId: summary.host.id, label: `Host · ${summary.host.fullName}` },
        ]}
        defaultTemplate="trip"
        templateData={{ tripNumber: summary.tripNumber }}
        onSent={() => setCrispToast({ message: 'Sent in Crisp', severity: 'success' })}
        onError={(message) => setCrispToast({ message, severity: 'error' })}
      />
      <Snackbar
        open={!!crispToast}
        autoHideDuration={4000}
        onClose={() => setCrispToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {crispToast ? (
          <Alert severity={crispToast.severity} variant="filled" onClose={() => setCrispToast(null)}>
            {crispToast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ''}
        description={confirm?.description ?? ''}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          confirm?.action();
          setConfirm(null);
        }}
      />
      <MergeIntoExtensionDialog
        guestName={summary.guest.fullName}
        bookingId={id!}
        tripNumber={summary.tripNumber}
        open={mergeOpen}
        onClose={() => setMergeOpen(false)}
        onDone={invalidate}
      />
      <ConfirmDialog
        open={!!markReportId}
        title="Mark report handled?"
        description="Mark this trip report as handled. This is audited on the server."
        confirmLabel="Mark handled"
        busy={markReport.isPending}
        onClose={() => setMarkReportId(null)}
        onConfirm={() => {
          if (markReportId) {
            markReport.mutate(markReportId, { onSettled: () => setMarkReportId(null) });
          }
        }}
      />

      <Dialog
        open={lightboxPhoto != null}
        onClose={() => setLightboxIndex(null)}
        maxWidth={false}
        PaperProps={{
          sx: {
            m: 1,
            bgcolor: '#0b1214',
            maxWidth: 'min(96vw, 1200px)',
            width: '96vw',
          },
        }}
      >
        {lightboxPhoto ? (
          <Box sx={{ position: 'relative', p: 1.5 }}>
            <IconButton
              onClick={() => setLightboxIndex(null)}
              sx={{ position: 'absolute', top: 8, right: 8, color: '#fff', zIndex: 2 }}
              aria-label="Close"
            >
              <CloseIcon />
            </IconButton>
            <IconButton
              disabled={lightboxIndex === 0}
              onClick={() => setLightboxIndex((i) => (i == null ? i : Math.max(0, i - 1)))}
              sx={{
                position: 'absolute',
                left: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#fff',
                zIndex: 2,
              }}
              aria-label="Previous"
            >
              <ChevronLeftIcon fontSize="large" />
            </IconButton>
            <IconButton
              disabled={lightboxIndex === activePhotos.length - 1}
              onClick={() =>
                setLightboxIndex((i) =>
                  i == null ? i : Math.min(activePhotos.length - 1, i + 1),
                )
              }
              sx={{
                position: 'absolute',
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#fff',
                zIndex: 2,
              }}
              aria-label="Next"
            >
              <ChevronRightIcon fontSize="large" />
            </IconButton>
            <Box
              component="img"
              src={lightboxPhoto.photo}
              alt={lightboxPhoto.step ?? ''}
              sx={{
                display: 'block',
                mx: 'auto',
                maxWidth: '100%',
                maxHeight: '78vh',
                objectFit: 'contain',
              }}
            />
            <Typography color="#fff" fontWeight={800} mt={1.25} textAlign="center">
              {lightboxPhoto.step ?? 'Photo'}
              {' · '}
              {lightboxPhoto.takenBy ?? '—'}
              {' · '}
              {lightboxPhoto.createdAt
                ? formatWinnipegDateTime(lightboxPhoto.createdAt)
                : '—'}
            </Typography>
          </Box>
        ) : null}
      </Dialog>
    </Stack>
  );
}

function agreementLine(
  side?: { signerName?: string | null; signedAt?: string | null; termsVersion?: string | null } | null,
): string {
  if (!side?.signedAt && !side?.signerName) return '—';
  const parts = [
    side.signerName || 'Signed',
    side.signedAt ? formatWinnipegDateTime(side.signedAt) : null,
    side.termsVersion ? `terms ${side.termsVersion}` : null,
  ].filter(Boolean);
  return parts.join(' · ');
}

function readingKm(row: Record<string, unknown> | null | undefined): string {
  if (!row) return '—';
  return String(row.odometerLabel ?? '—');
}

function sideBySideReading(guest: unknown, host: unknown): string {
  const g = guest == null || guest === '' || guest === '—' ? null : String(guest);
  const h = host == null || host === '' || host === '—' ? null : String(host);
  if (g && h) {
    if (g === h) return g;
    return `Guest ${g} · Host ${h}`;
  }
  if (g) return `Guest ${g}`;
  if (h) return `Host ${h}`;
  return '—';
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper sx={{ p: 2.5, overflow: 'hidden' }}>
      <Typography fontWeight={800} mb={1.5}>
        {title}
      </Typography>
      {children}
    </Paper>
  );
}

type GuestPaidLine = {
  label: string;
  pricePerDay?: number;
  days?: number;
  rateTimesDays?: number;
  discount?: number;
  tripFee?: number;
  lateFee?: number;
  other?: number;
  credits?: number;
  total?: number;
  summary?: string;
};

function GuestPaidLineBlock({ line }: { line: GuestPaidLine }) {
  const rate =
    line.pricePerDay != null && line.days != null
      ? `${formatMoneyDollars(Number(line.pricePerDay))} × ${line.days} = ${formatMoneyDollars(Number(line.rateTimesDays ?? 0))}`
      : formatMoneyDollars(Number(line.rateTimesDays ?? 0));
  return (
    <Stack spacing={0} sx={{ py: 0.5 }}>
      <Typography fontWeight={800} sx={{ mb: 0.25 }}>
        {line.label}
      </Typography>
      <Line label="Rate × days" value={rate} />
      {Number(line.discount) ? (
        <Line label="Discount" value={`−${formatMoneyDollars(Number(line.discount))}`} />
      ) : null}
      {Number(line.tripFee) ? (
        <Line label="Trip fee" value={formatMoneyDollars(Number(line.tripFee))} />
      ) : null}
      {Number(line.lateFee) ? (
        <Line label="Late extension fee" value={formatMoneyDollars(Number(line.lateFee))} />
      ) : null}
      {Number(line.other) ? (
        <Line
          label="Extras and delivery"
          value={`${Number(line.other) < 0 ? '−' : ''}${formatMoneyDollars(Math.abs(Number(line.other)))}`}
        />
      ) : null}
      {Number(line.credits) ? (
        <Line
          label="Credits"
          value={`−${formatMoneyDollars(Number(line.credits))}`}
        />
      ) : null}
      <Line
        label="Subtotal"
        value={formatMoneyDollars(Number(line.total ?? 0))}
        bold
      />
    </Stack>
  );
}

function Line({
  label,
  value,
  bold,
  mono,
}: {
  label: string;
  value: string;
  bold?: boolean;
  mono?: boolean;
}) {
  return (
    <Stack direction="row" justifyContent="space-between" gap={2} py={0.5}>
      <Typography color="text.secondary" fontWeight={600} sx={{ flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography
        fontWeight={bold ? 800 : 600}
        textAlign="right"
        sx={{
          ...(mono ? { fontFamily: 'monospace', fontSize: '0.8rem' } : null),
          wordBreak: 'break-word',
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}

function ChipLink({ to, label }: { to: string; label: string }) {
  return (
    <Typography
      component={Link}
      to={to}
      sx={{
        display: 'inline-block',
        px: 1.5,
        py: 0.5,
        borderRadius: 999,
        bgcolor: colors.page,
        fontWeight: 700,
        textDecoration: 'none',
        color: colors.teal,
      }}
    >
      {label}
    </Typography>
  );
}

function PhotoGrid({
  photos,
  onOpen,
}: {
  photos: PhotoRow[];
  onOpen: (index: number) => void;
}) {
  return (
    <Box
      display="grid"
      gridTemplateColumns="repeat(auto-fill, minmax(110px, 1fr))"
      gap={1.25}
    >
      {photos.map((p, i) => (
        <Box key={i} onClick={() => onOpen(i)} sx={{ cursor: 'pointer', minWidth: 0 }}>
          <Box
            sx={{
              aspectRatio: '4/3',
              borderRadius: 1.5,
              overflow: 'hidden',
              bgcolor: colors.page,
            }}
          >
            <Box
              component="img"
              src={p.photo}
              alt={p.step ?? ''}
              sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </Box>
          <Typography
            variant="caption"
            fontWeight={800}
            display="block"
            lineHeight={1.2}
            sx={{ mt: 0.5 }}
          >
            {p.step ?? 'Photo'}
          </Typography>
          <Typography
            variant="caption"
            fontWeight={700}
            color="text.secondary"
            display="block"
            lineHeight={1.2}
          >
            {p.takenBy ?? '—'}
            {' · '}
            {p.createdAt ? formatWinnipegDateTime(p.createdAt) : '—'}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
