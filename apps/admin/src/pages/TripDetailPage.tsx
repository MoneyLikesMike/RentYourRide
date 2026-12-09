import { useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  Paper,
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
import {
  declineBreakdown,
  fetchBookingFull,
  refundAfterTripCharge,
  refundBreakdown,
} from '../api/bookings';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusPill from '../components/StatusPill';
import { colors } from '../constants/brand';
import {
  formatMoney,
  formatMoneyDollars,
  formatWinnipegDateTime,
} from '../utils/format';

type PhotoRow = { photo: string; createdAt: string | null; takenBy?: string };

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [photoTab, setPhotoTab] = useState(0);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    action: () => void;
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

  const photoTabs = useMemo(() => {
    if (!data) return [];
    return [
      { key: 'hostCheckIn', label: 'Host check-in', reg: data.checkInAndReturn.hostCheckIn },
      { key: 'guestCheckIn', label: 'Guest check-in', reg: data.checkInAndReturn.guestCheckIn },
      { key: 'hostReturn', label: 'Host return', reg: data.checkInAndReturn.hostReturn },
      { key: 'guestReturn', label: 'Guest return', reg: data.checkInAndReturn.guestReturn },
    ];
  }, [data]);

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
  const guestPaid = (pricing.guestPaid ?? null) as Record<string, number> | null;
  const pi = summary.stripePaymentIntentId;
  const stripePiUrl = pi ? `https://dashboard.stripe.com/payments/${pi}` : null;
  const holdOpen = !!data.breakdown.holdOpen;
  const readings = data.checkInAndReturn.readings as {
    checkIn?: Record<string, unknown> | null;
    return?: Record<string, unknown> | null;
    difference?: {
      fuel?: { checkIn?: unknown; return?: unknown };
      km?: { checkIn?: number | null; return?: number | null; delta?: number | null };
    } | null;
  };

  const activePhotos = photoTabs[photoTab]?.reg?.conditionPhotos ?? [];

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
            <Stack direction="row" gap={1} flexWrap="wrap">
              <ChipLink to={`/members/${summary.host.id}`} label={`Host · ${summary.host.fullName}`} />
              <ChipLink to={`/members/${summary.guest.id}`} label={`Guest · ${summary.guest.fullName}`} />
            </Stack>
          </Box>
          {stripePiUrl ? (
            <Button href={stripePiUrl} target="_blank" rel="noopener noreferrer" variant="outlined">
              Open in Stripe
            </Button>
          ) : null}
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
              <PhotoGrid photos={activePhotos as PhotoRow[]} onOpen={setLightbox} />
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
                  <TableCell>{String(readings.difference?.fuel?.checkIn ?? readings.checkIn?.fuel ?? '—')}</TableCell>
                  <TableCell>{String(readings.difference?.fuel?.return ?? readings.return?.fuel ?? '—')}</TableCell>
                  <TableCell>—</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Odometer (km)</TableCell>
                  <TableCell>
                    {String(
                      readings.difference?.km?.checkIn ??
                        readings.checkIn?.odometer ??
                        readings.checkIn?.km ??
                        '—',
                    )}
                  </TableCell>
                  <TableCell>
                    {String(
                      readings.difference?.km?.return ??
                        readings.return?.odometer ??
                        readings.return?.km ??
                        '—',
                    )}
                  </TableCell>
                  <TableCell>
                    {readings.difference?.km?.delta != null
                      ? `${readings.difference.km.delta > 0 ? '+' : ''}${readings.difference.km.delta}`
                      : '—'}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Section>

          <Section title="Reports">
            {data.reports.length === 0 ? (
              <Typography color="text.secondary" fontWeight={600}>
                No reports.
              </Typography>
            ) : (
              data.reports.map((r, i) => (
                <Box key={i} mb={2}>
                  <Typography fontWeight={800}>
                    {String(r.issue ?? r.topic ?? 'Report')}
                    {r.reportedBy ? ` · ${String(r.reportedBy)}` : ''}
                  </Typography>
                  <Typography fontWeight={600}>{String(r.note ?? '')}</Typography>
                  {r.reportedAt ? (
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>
                      {formatWinnipegDateTime(r.reportedAt as string)}
                    </Typography>
                  ) : null}
                </Box>
              ))
            )}
          </Section>

          <Section title="Agreement">
            <Line
              label="Host signed"
              value={formatWinnipegDateTime(
                (data.agreement as { hostAgreementSignedAt?: string }).hostAgreementSignedAt ??
                  null,
              )}
            />
            <Line
              label="Guest signed"
              value={formatWinnipegDateTime(
                (data.agreement as { guestAgreementSignedAt?: string }).guestAgreementSignedAt ??
                  null,
              )}
            />
            {summary.conversationId ? (
              <Typography mt={1} fontWeight={700} color="text.secondary">
                Conversation {summary.conversationId}
              </Typography>
            ) : null}
          </Section>

          <Section title="Notifications sent">
            {Array.isArray(data.notifyAttempts) && data.notifyAttempts.length > 0 ? (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>When</TableCell>
                    <TableCell>Channel</TableCell>
                    <TableCell>Template</TableCell>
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
                        <TableCell>{String(row.channel ?? row.kind ?? '—')}</TableCell>
                        <TableCell>{String(row.template ?? row.key ?? row.type ?? '—')}</TableCell>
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
                <Line
                  label="Rate × days"
                  value={`${formatMoneyDollars(guestPaid.pricePerDay)} × ${guestPaid.tripDays} = ${formatMoneyDollars(guestPaid.rateTimesDays)}`}
                />
                {guestPaid.weeklyDiscount ? (
                  <Line label="Weekly discount" value={`-${formatMoneyDollars(guestPaid.weeklyDiscount)}`} />
                ) : null}
                {guestPaid.monthlyDiscount ? (
                  <Line label="Monthly discount" value={`-${formatMoneyDollars(guestPaid.monthlyDiscount)}`} />
                ) : null}
                {guestPaid.delivery ? (
                  <Line label="Delivery" value={formatMoneyDollars(guestPaid.delivery)} />
                ) : null}
                {guestPaid.extras ? (
                  <Line label="Extras" value={formatMoneyDollars(guestPaid.extras)} />
                ) : null}
                <Line label="Trip fee" value={formatMoneyDollars(guestPaid.tripFee)} />
                {guestPaid.credits ? (
                  <Line label="Credits" value={`-${formatMoneyDollars(guestPaid.credits)}`} />
                ) : null}
                <Line label="Total" value={formatMoneyDollars(guestPaid.total)} bold />
              </>
            ) : (
              <Line label="Guest total" value={formatMoney(pricing.guestTotalCents)} bold />
            )}
            <Line
              label="Payment method"
              value={
                paymentMethod?.last4
                  ? `${paymentMethod.brand ?? 'Card'} ·••• ${paymentMethod.last4}`
                  : paymentMethod?.brand
                    ? `${paymentMethod.brand} (saved)`
                    : '—'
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
                    <TableCell>Key</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.chargeAttempts.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>{c.chargeKey}</TableCell>
                      <TableCell align="right">{formatMoney(c.amountCents)}</TableCell>
                      <TableCell>{c.status}</TableCell>
                      <TableCell align="right">
                        {c.canRefund !== false && c.status !== 'refunded' && c.chargeKey ? (
                          <Button
                            size="small"
                            onClick={() =>
                              setConfirm({
                                title: 'Refund charge?',
                                description: `Refund ${c.chargeKey} (${formatMoney(c.amountCents)}) for this trip?`,
                                action: () => refundCharge.mutate(c.chargeKey),
                              })
                            }
                          >
                            Refund
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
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
                      previousEndMs?: number;
                      newEndMs?: number;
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
              value={String((data.hostPayout as { status?: string }).status ?? '—')}
            />
            <Line
              label="Host earnings"
              value={formatMoneyDollars(pricing.hostEarningsDollars)}
            />
            <Line
              label="Transfer"
              value={String((data.hostPayout as { transferId?: string }).transferId ?? '—')}
              mono
            />
            <Line
              label="Next retry"
              value={formatWinnipegDateTime(
                (data.hostPayout as { nextRetryAt?: string | number }).nextRetryAt,
              )}
            />
          </Section>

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
        </Stack>
      </Box>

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

      <Dialog open={!!lightbox} onClose={() => setLightbox(null)} maxWidth="lg">
        {lightbox ? (
          <Box
            component="img"
            src={lightbox}
            alt=""
            sx={{ maxWidth: '100%', maxHeight: '90vh' }}
          />
        ) : null}
      </Dialog>
    </Stack>
  );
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
  onOpen: (url: string) => void;
}) {
  return (
    <Box
      display="grid"
      gridTemplateColumns="repeat(auto-fill, minmax(110px, 1fr))"
      gap={1}
    >
      {photos.map((p, i) => (
        <Box
          key={i}
          onClick={() => onOpen(p.photo)}
          sx={{
            aspectRatio: '4/3',
            borderRadius: 1.5,
            overflow: 'hidden',
            cursor: 'pointer',
            position: 'relative',
            bgcolor: colors.page,
          }}
        >
          <Box
            component="img"
            src={p.photo}
            alt=""
            sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <Box
            sx={{
              position: 'absolute',
              left: 4,
              right: 4,
              bottom: 4,
              bgcolor: 'rgba(254,255,255,0.9)',
              borderRadius: 1,
              px: 0.75,
              py: 0.25,
            }}
          >
            <Typography variant="caption" fontWeight={800} display="block" lineHeight={1.2}>
              {p.takenBy ?? '—'}
            </Typography>
            <Typography variant="caption" fontWeight={700} color="text.secondary" lineHeight={1.2}>
              {p.createdAt ? formatWinnipegDateTime(p.createdAt) : '—'}
            </Typography>
          </Box>
        </Box>
      ))}
    </Box>
  );
}
