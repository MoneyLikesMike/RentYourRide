import { useState, type ReactNode } from 'react';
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

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [lightbox, setLightbox] = useState<string | null>(null);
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
    mutationFn: (chargeKey: string) =>
      refundAfterTripCharge(id!, chargeKey),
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

  if (isPending) {
    return (
      <Box display="flex" justifyContent="center" py={10}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !data) {
    return <Alert severity="error">{(error as Error)?.message ?? 'Trip not found'}</Alert>;
  }

  const { summary, pricing, paymentMethod } = data;
  const pi = summary.stripePaymentIntentId;
  const stripePiUrl = pi
    ? `https://dashboard.stripe.com/payments/${pi}`
    : null;

  const photoSections = [
    { title: 'Host check-in', reg: data.checkInAndReturn.hostCheckIn },
    { title: 'Guest check-in', reg: data.checkInAndReturn.guestCheckIn },
    { title: 'Host return', reg: data.checkInAndReturn.hostReturn },
    { title: 'Guest return', reg: data.checkInAndReturn.guestReturn },
  ].filter((s) => s.reg?.conditionPhotos?.length);

  return (
    <Stack spacing={2.5}>
      <Paper sx={{ p: 2.5 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start">
          {summary.listingCoverUrl ? (
            <Box
              component="img"
              src={summary.listingCoverUrl}
              alt=""
              sx={{ width: 120, height: 80, borderRadius: 2, objectFit: 'cover' }}
            />
          ) : null}
          <Box flex={1}>
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" mb={1}>
              <Typography variant="h1" sx={{ fontSize: '1.5rem' }}>
                {summary.listingTitle}
              </Typography>
              <StatusPill status={summary.status} />
            </Stack>
            <Typography fontWeight={800} mb={1}>
              {summary.tripNumber}
            </Typography>
            <Stack direction="row" gap={1} flexWrap="wrap">
              <ChipLink to={`/members/${summary.host.id}`} label={`Host · ${summary.host.fullName}`} />
              <ChipLink to={`/members/${summary.guest.id}`} label={`Guest · ${summary.guest.fullName}`} />
            </Stack>
          </Box>
          {stripePiUrl ? (
            <Button
              href={stripePiUrl}
              target="_blank"
              rel="noopener noreferrer"
              variant="outlined"
            >
              Open in Stripe
            </Button>
          ) : null}
        </Stack>
      </Paper>

      <Box
        display="grid"
        gridTemplateColumns={{ xs: '1fr', lg: '1.2fr 1fr' }}
        gap={2.5}
        alignItems="start"
      >
        <Stack spacing={2}>
          <Section title="Timeline">
            <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {data.timeline.map((ev) => (
                <Box
                  component="li"
                  key={ev.key}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: '12px 1fr auto',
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
                    }}
                  />
                  <Typography fontWeight={700}>{ev.label}</Typography>
                  <Typography variant="body2" color="text.secondary" fontWeight={600}>
                    {formatWinnipegDateTime(ev.at)}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </Section>

          {photoSections.map((section) => (
            <Section key={section.title} title={section.title}>
              <PhotoGrid
                photos={section.reg!.conditionPhotos}
                onOpen={setLightbox}
              />
              {section.reg!.damageNotes ? (
                <Typography mt={1} fontWeight={600} color="text.secondary">
                  Notes: {section.reg!.damageNotes}
                </Typography>
              ) : null}
            </Section>
          ))}

          {data.reports.length > 0 ? (
            <Section title="Reports">
              {data.reports.map((r, i) => (
                <Box key={i} mb={2}>
                  <Typography fontWeight={800}>
                    {String(r.issue ?? r.topic ?? 'Report')}
                  </Typography>
                  <Typography fontWeight={600}>{String(r.note ?? '')}</Typography>
                </Box>
              ))}
            </Section>
          ) : null}
        </Stack>

        <Stack spacing={2}>
          <Section title="Guest paid">
            <Line label="Trip days" value={String(pricing.tripDays)} />
            <Line
              label="Guest total"
              value={formatMoney(pricing.guestTotalCents)}
              bold
            />
            {paymentMethod ? (
              <Line
                label="Payment method"
                value={`${paymentMethod.brand ?? 'Card'} ·••• ${paymentMethod.last4 ?? '????'}`}
              />
            ) : null}
            {pi ? <Line label="PaymentIntent" value={pi} mono /> : null}
          </Section>

          <Section title="Charges">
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
                      {c.status !== 'refunded' && c.chargeKey ? (
                        <Button
                          size="small"
                          onClick={() =>
                            setConfirm({
                              title: 'Refund charge?',
                              description: `Refund ${c.chargeKey} (${formatMoney(c.amountCents)}) for this trip?`,
                              action: () =>
                                refundCharge.mutate(c.chargeKey),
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
          </Section>

          {data.extensions.length > 0 ? (
            <Section title="Extensions">
              {data.extensions.map((ext, i) => (
                <Typography key={i} fontWeight={600} mb={1}>
                  {JSON.stringify(ext)}
                </Typography>
              ))}
            </Section>
          ) : null}

          <Section title="Breakdown">
            <Typography fontWeight={600} mb={1}>
              Hold open: {data.breakdown.holdOpen ? 'Yes' : 'No'}
            </Typography>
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
            <Line
              label="By"
              value={String(data.cancellation.cancelledBy ?? '—')}
            />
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
    <Paper sx={{ p: 2.5 }}>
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
    <Stack direction="row" justifyContent="space-between" py={0.5}>
      <Typography color="text.secondary" fontWeight={600}>
        {label}
      </Typography>
      <Typography
        fontWeight={bold ? 800 : 600}
        sx={mono ? { fontFamily: 'monospace', fontSize: '0.8rem' } : undefined}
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
  photos: Array<{ photo: string; createdAt: string | null }>;
  onOpen: (url: string) => void;
}) {
  return (
    <Box
      display="grid"
      gridTemplateColumns="repeat(auto-fill, minmax(100px, 1fr))"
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
          }}
        >
          <Box
            component="img"
            src={p.photo}
            alt=""
            sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <Typography
            variant="caption"
            sx={{
              position: 'absolute',
              left: 6,
              bottom: 4,
              bgcolor: 'rgba(254,255,255,0.85)',
              borderRadius: 999,
              px: 1,
              fontWeight: 800,
            }}
          >
            {formatWinnipegDateTime(p.createdAt)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}