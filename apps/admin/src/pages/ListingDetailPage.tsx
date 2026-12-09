import { useState, type ReactNode } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { fetchListing, hideListingFromSearch, showListingInSearch } from '../api/listings';
import type { AdminRideDetail, AdminRideSettings } from '../api/types';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusPill from '../components/StatusPill';
import { colors } from '../constants/brand';
import {
  formatCalendarDate,
  formatMoney,
  formatMoneyDollars,
  formatWinnipegDate,
} from '../utils/format';

const EXTRA_NAMES: Record<string, string> = {
  PrePaidFuel: 'Prepaid fuel',
  PrePaidCleaning: 'Prepaid cleaning',
  UnlimitedKilometers: 'Unlimited kilometres',
};

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<'show' | 'hide' | null>(null);
  const [toast, setToast] = useState<{ message: string; severity: 'success' | 'error' } | null>(
    null,
  );

  const { data, isPending, error } = useQuery({
    queryKey: ['admin-listing', id],
    queryFn: () => fetchListing(id!),
    enabled: !!id,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-listing', id] });
    qc.invalidateQueries({ queryKey: ['admin-listings'] });
  };

  const showMut = useMutation({
    mutationFn: () => showListingInSearch(id!),
    onSuccess: () => {
      invalidate();
      setToast({ message: 'Shown in search', severity: 'success' });
    },
    onError: (err: Error) => setToast({ message: err.message || 'Could not show this ride', severity: 'error' }),
  });
  const hideMut = useMutation({
    mutationFn: () => hideListingFromSearch(id!),
    onSuccess: () => {
      invalidate();
      setToast({ message: 'Hidden from search', severity: 'success' });
    },
    onError: (err: Error) => setToast({ message: err.message || 'Could not hide this ride', severity: 'error' }),
  });

  if (isPending) {
    return (
      <Box display="flex" justifyContent="center" py={10}>
        <CircularProgress />
      </Box>
    );
  }
  if (error || !data) {
    return <Alert severity="error">{(error as Error)?.message ?? 'Listing not found'}</Alert>;
  }

  const name =
    data.name ||
    data.title ||
    [data.year, data.make, data.model].filter(Boolean).join(' ') ||
    'Ride';
  const city = data.address?.city || '—';
  const busy = showMut.isPending || hideMut.isPending;
  const photos = data.images ?? [];
  const calendarRows = calendarEntries(data);
  const trips = data.recentTrips ?? [];

  return (
    <Stack spacing={2.5}>
      <Button component={RouterLink} to="/listings" sx={{ alignSelf: 'flex-start', fontWeight: 800 }}>
        Listings
      </Button>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'flex-start' }}>
        <Box flex={1}>
          <Typography variant="h1">{name}</Typography>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" mt={1}>
            <StatusPill status={data.adminStatus?.status || 'unpublished'} />
            <Typography fontWeight={700} color="text.secondary">
              {city}
            </Typography>
            {data.host ? (
              <RouterLink to={`/members/${data.host.id}`} style={{ color: colors.teal, fontWeight: 800 }}>
                {data.host.fullName}
              </RouterLink>
            ) : null}
          </Stack>
        </Box>
        <Stack direction="row" flexWrap="wrap" gap={1}>
          {data.listingUrl ? (
            <Button href={data.listingUrl} target="_blank" rel="noopener noreferrer" variant="outlined">
              Guest preview
            </Button>
          ) : null}
          {data.isActivated ? (
            <Button variant="outlined" color="error" onClick={() => setConfirm('hide')}>
              Hide from search
            </Button>
          ) : (
            <Button variant="contained" onClick={() => setConfirm('show')}>
              Show in search
            </Button>
          )}
        </Stack>
      </Stack>

      <Box display="grid" gridTemplateColumns={{ xs: '1fr', md: '1.1fr 1fr' }} gap={2}>
        <Card title="Photos">
          {photos.length === 0 ? (
            <Typography color="text.secondary" fontWeight={600}>
              No photos.
            </Typography>
          ) : (
            <Box display="grid" gridTemplateColumns="repeat(auto-fill, minmax(120px, 1fr))" gap={1}>
              {photos.map((photo) => (
                <Box
                  key={photo.id}
                  component="img"
                  src={photo.imageUrl}
                  alt=""
                  sx={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: '12px' }}
                />
              ))}
            </Box>
          )}
        </Card>
        <Card title="Settings">
          <SettingRows ride={data} />
        </Card>
      </Box>

      <Box display="grid" gridTemplateColumns={{ xs: '1fr', md: '1fr 1fr' }} gap={2}>
        <Card title="Calendar">
          {calendarRows.length === 0 ? (
            <Typography color="text.secondary" fontWeight={600}>
              No booked trips or blocked days.
            </Typography>
          ) : (
            <Stack spacing={0.75}>
              {calendarRows.slice(0, 16).map((range) => (
                <Typography
                  key={`${range.kind}-${range.start}-${range.end}-${range.tripNumber || ''}`}
                  fontWeight={700}
                >
                  {range.kind === 'booked'
                    ? `Booked${range.tripNumber ? ` ${range.tripNumber}` : ''} · ${formatCalendarDate(range.start)} – ${formatCalendarDate(range.end)}`
                    : `Blocked · ${formatCalendarDate(range.start)} – ${formatCalendarDate(range.end)}`}
                </Typography>
              ))}
              {calendarRows.length > 16 ? (
                <Typography variant="caption" color="text.secondary">
                  {calendarRows.length - 16} more calendar ranges
                </Typography>
              ) : null}
            </Stack>
          )}
        </Card>
        <Card title="Trips">
          {trips.length === 0 ? (
            <Typography color="text.secondary" fontWeight={600}>
              No trips yet.
            </Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Trip</TableCell>
                  <TableCell>Guest</TableCell>
                  <TableCell>Dates</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {trips.map((trip) => (
                  <TableRow key={trip.id} hover>
                    <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                      <RouterLink to={`/trips/${trip.id}`} style={{ color: colors.teal, fontWeight: 800 }}>
                        {trip.tripNumber}
                      </RouterLink>
                    </TableCell>
                    <TableCell>
                      <RouterLink
                        to={`/members/${trip.guestId}`}
                        style={{ color: colors.teal, fontWeight: 700 }}
                      >
                        {trip.guest || 'Guest'}
                      </RouterLink>
                    </TableCell>
                    <TableCell>
                      {formatWinnipegDate(trip.start)} – {formatWinnipegDate(trip.end)}
                    </TableCell>
                    <TableCell>
                      <StatusPill status={trip.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </Box>

      <ConfirmDialog
        open={confirm != null}
        title={confirm === 'hide' ? 'Hide from search?' : 'Show in search?'}
        description={
          confirm === 'hide'
            ? `Guests will not find ${name} in search.`
            : `Show ${name} in search again?`
        }
        confirmLabel={confirm === 'hide' ? 'Hide from search' : 'Show in search'}
        confirmColor={confirm === 'hide' ? 'error' : 'primary'}
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm === 'hide') hideMut.mutate();
          else showMut.mutate();
          setConfirm(null);
        }}
      />
      <Snackbar
        open={!!toast}
        autoHideDuration={4000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Stack>
  );
}

function SettingRows({ ride }: { ride: AdminRideDetail }) {
  const settings = ride.settings;
  const features = ride.carFeatures ?? [];
  return (
    <Stack spacing={0.25}>
      <Kv k="Price" v={priceLabel(ride)} />
      <Kv k="Smart pricing" v={smartLabel(settings)} />
      <Kv k="Weekly discount" v={discountLabel(settings.weeklyDiscount || ride.weeklyDiscount)} />
      <Kv k="Monthly discount" v={discountLabel(settings.monthlyDiscount || ride.monthlyDiscount)} />
      <Kv k="Kilometres" v={settings.dailyKm || (ride.kilometersLimit != null ? `${ride.kilometersLimit} km / day` : '—')} />
      <Kv k="Trip length" v={tripLength(ride)} />
      <Kv k="How guests book" v={settings.instantBooking ? 'Instant book' : 'Host approves each request'} />
      <Kv k="Notice" v={formatDuration(settings.noticeMinutes ?? hoursToMinutes(ride.notionPeriodHours))} />
      <Kv k="Time between trips" v={formatDuration(settings.turnoverMinutes)} />
      <Kv k="Hours" v={formatHours(settings.hours)} />
      <Kv k="Delivery" v={deliveryLabel(settings)} />
      <Kv k="Extras" v={extrasLabel(ride)} />
      <Kv k="Colour" v={ride.color || '—'} />
      <Kv k="Transmission" v={ride.transmissionType || '—'} />
      <Kv k="Fuel" v={ride.fuelType || '—'} />
      <Kv k="Odometer" v={ride.odometer || '—'} />
      {ride.address?.address ? <Kv k="Pickup" v={ride.address.address} /> : null}
      {features.length ? (
        <Box pt={1}>
          <Typography color="text.secondary" fontWeight={600} mb={0.75}>
            Car features
          </Typography>
          <Stack direction="row" flexWrap="wrap" gap={0.5}>
            {features.map((feature) => (
              <Box
                key={feature.name}
                sx={{
                  px: 1.25,
                  py: 0.4,
                  borderRadius: 999,
                  bgcolor: colors.mint,
                  color: colors.deepTeal,
                  fontWeight: 800,
                  fontSize: '0.8rem',
                }}
              >
                {feature.name}
              </Box>
            ))}
          </Stack>
        </Box>
      ) : null}
      {ride.description ? (
        <Typography fontWeight={600} pt={1} sx={{ whiteSpace: 'pre-wrap' }}>
          {ride.description}
        </Typography>
      ) : null}
    </Stack>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper sx={{ p: 2.5 }}>
      <Typography fontWeight={800} mb={1.5}>
        {title}
      </Typography>
      {children}
    </Paper>
  );
}

function Kv({ k, v }: { k: string; v: string }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0, sm: 2 }} py={0.4}>
      <Typography sx={{ width: { sm: 160 }, color: 'text.secondary', fontWeight: 600 }}>{k}</Typography>
      <Typography fontWeight={700}>{v}</Typography>
    </Stack>
  );
}

function priceLabel(ride: AdminRideDetail): string {
  if (ride.dailyPrice) return `${formatMoney(ride.dailyPrice)} / day`;
  if (ride.settings.pricePerDay) return `${formatMoneyDollars(ride.settings.pricePerDay)} / day`;
  return '—';
}

function smartLabel(settings: AdminRideSettings): string {
  const smart = settings.smartPricing;
  if (!smart?.enabled) return 'Off';
  const min = smart.minDaily != null ? `$${Math.round(smart.minDaily)}` : '';
  const max = smart.maxDaily != null ? `$${Math.round(smart.maxDaily)}` : '';
  const range = min && max ? `${min}–${max}` : min || max;
  const below = smart.belowPct != null ? ` · ${smart.belowPct}% below` : '';
  return `On${range ? ` · ${range}` : ''}${below}`;
}

function discountLabel(value: string | number | null | undefined): string {
  if (value == null) return 'None';
  const text = String(value).trim();
  if (!text || text === '0') return 'None';
  return text.includes('%') ? text : `${text}%`;
}

function tripLength(ride: AdminRideDetail): string {
  const min = ride.settings.minTripDays ?? ride.shortestPossibleTrip;
  const max = ride.settings.maxTripDays ?? ride.longestPossibleTrip;
  if (min == null && max == null) return '—';
  if (min != null && max != null) return `${min}–${max} days`;
  if (min != null) return `At least ${min} days`;
  return `Up to ${max} days`;
}

function deliveryLabel(settings: AdminRideSettings): string {
  const on = settings.deliveryEnabled ?? Number(settings.deliveryPrice) > 0;
  if (!on) return 'Off';
  const price =
    settings.deliveryPrice > 0 ? formatMoneyDollars(settings.deliveryPrice) : 'Included';
  const radius = settings.deliveryRadiusKm != null ? ` · ${settings.deliveryRadiusKm} km` : '';
  return `${price}${radius}`;
}

function extrasLabel(ride: AdminRideDetail): string {
  const rows = ride.extras ?? [];
  if (!rows.length) return 'None';
  return rows
    .map((extra) => {
      const name = EXTRA_NAMES[extra.name] ?? extra.name;
      return extra.price ? `${name} ${formatMoney(extra.price)}` : name;
    })
    .join(' · ');
}

function hoursToMinutes(hours: number | undefined): number | null {
  if (hours == null || !Number.isFinite(hours)) return null;
  return Math.round(hours * 60);
}

function formatDuration(mins: number | null | undefined): string {
  if (mins == null) return '—';
  if (mins <= 0) return 'None';
  if (mins % 1440 === 0) {
    const days = mins / 1440;
    return days === 1 ? '1 day' : `${days} days`;
  }
  if (mins % 60 === 0) {
    const hours = mins / 60;
    return hours === 1 ? '1 hour' : `${hours} hours`;
  }
  return mins === 1 ? '1 minute' : `${mins} minutes`;
}

function formatHours(hours: AdminRideSettings['hours']): string {
  if (!hours) return '—';
  const span = (window?: { from: string; until: string } | null) =>
    window ? `${window.from}–${window.until}` : '—';
  if (hours.mode === '24h') return 'Open 24 hours';
  if (hours.mode === 'same' || hours.pickup || hours.return) {
    return `Pickup ${span(hours.pickup)} · Return ${span(hours.return)}`;
  }
  const days = Object.entries(hours.byDay ?? {});
  if (!days.length) return '—';
  return days.map(([day, window]) => `${day}: ${window ? span(window) : 'Closed'}`).join(' · ');
}

function calendarEntries(ride: AdminRideDetail): Array<{
  start: string | number;
  end: string | number;
  kind: 'booked' | 'blocked';
  tripNumber?: string;
}> {
  if (Array.isArray(ride.calendar) && ride.calendar.length) {
    return ride.calendar.flatMap((row) => {
      if (row?.start == null || row?.end == null) return [];
      const kind = row.kind === 'booked' ? 'booked' : 'blocked';
      return [
        {
          start: row.start,
          end: row.end,
          kind,
          tripNumber: row.tripNumber,
        },
      ];
    });
  }
  if (!Array.isArray(ride.availability)) return [];
  return ride.availability.flatMap((row) => {
    if (row?.start == null || row?.end == null) return [];
    return [{ start: row.start, end: row.end, kind: 'blocked' as const }];
  });
}
