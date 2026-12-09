import { useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueries } from '@tanstack/react-query';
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
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { fetchBookings, fetchBookingTabCount } from '../api/bookings';
import type { AdminBookingStatusTab } from '../api/types';
import StatusPill from '../components/StatusPill';
import { colors } from '../constants/brand';
import { formatMoney, formatWinnipegDateTime } from '../utils/format';

const TABS: { key: AdminBookingStatusTab; label: string }[] = [
  { key: 'requests', label: 'Requests' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'on_road', label: 'On the road' },
  { key: 'returning', label: 'Returning' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'declined', label: 'Declined' },
  { key: 'no_show', label: 'No-show' },
  { key: 'all', label: 'All' },
];

export default function TripsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const status = (params.get('status') as AdminBookingStatusTab) || 'requests';
  const q = params.get('q') ?? '';
  const [query, setQuery] = useState(q);
  const [page, setPage] = useState(1);
  const take = 25;

  const listQuery = useMemo(
    () => ({
      page,
      take,
      status,
      q: q || undefined,
      payout: params.get('payout') ?? undefined,
    }),
    [page, take, status, q, params],
  );

  const { data, isPending, error, isFetching } = useQuery({
    queryKey: ['admin-trips', listQuery],
    queryFn: () => fetchBookings(listQuery),
  });

  const tabCounts = useQueries({
    queries: TABS.map((tab) => ({
      queryKey: ['admin-trips-count', tab.key],
      queryFn: () => fetchBookingTabCount(tab.key),
      staleTime: 60_000,
    })),
  });

  const setStatus = (next: AdminBookingStatusTab) => {
    const p = new URLSearchParams(params);
    p.set('status', next);
    setParams(p);
    setPage(1);
  };

  const runSearch = () => {
    const p = new URLSearchParams(params);
    if (query.trim()) p.set('q', query.trim());
    else p.delete('q');
    setParams(p);
    setPage(1);
  };

  const from = data?.meta ? (data.meta.page - 1) * data.meta.take + 1 : 0;
  const to = data?.meta
    ? Math.min(data.meta.page * data.meta.take, data.meta.itemCount)
    : 0;

  return (
    <Stack spacing={2}>
      <Typography variant="h1">Trips</Typography>

      <Stack direction="row" flexWrap="wrap" gap={0.75}>
        {TABS.map((tab, i) => {
          const count = tabCounts[i]?.data;
          return (
            <Chip
              key={tab.key}
              label={
                count != null ? `${tab.label} (${count})` : tab.label
              }
              onClick={() => setStatus(tab.key)}
              variant={status === tab.key ? 'filled' : 'outlined'}
              sx={{
                fontWeight: 700,
                bgcolor: status === tab.key ? colors.nightRoad : colors.white,
                color: status === tab.key ? '#fff' : colors.nightRoad,
              }}
            />
          );
        })}
      </Stack>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <TextField
          size="small"
          placeholder="Trip #, guest or host"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') runSearch();
          }}
          sx={{ minWidth: 280 }}
        />
        <Chip
          label="Search"
          clickable
          onClick={runSearch}
          sx={{ alignSelf: 'flex-start', fontWeight: 800, bgcolor: colors.teal, color: '#fff' }}
        />
      </Stack>

      {error ? (
        <Alert severity="error">{(error as Error).message}</Alert>
      ) : null}

      <Paper>
        <TableContainer sx={{ maxHeight: 'calc(100vh - 280px)' }}>
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow>
                <TableCell>Trip #</TableCell>
                <TableCell>Car</TableCell>
                <TableCell>Host</TableCell>
                <TableCell>Guest</TableCell>
                <TableCell>Pickup → Return</TableCell>
                <TableCell align="right">Days</TableCell>
                <TableCell align="right">Guest total</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Payout</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {isPending ? (
                <TableRow>
                  <TableCell colSpan={9}>
                    <Box display="flex" justifyContent="center" py={5}>
                      <CircularProgress size={32} />
                    </Box>
                  </TableCell>
                </TableRow>
              ) : data?.data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9}>
                    <Typography py={3} color="text.secondary" fontWeight={600}>
                      No trips in this tab.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                data?.data.map((row) => (
                  <TableRow
                    key={row.id}
                    hover
                    sx={{ cursor: 'pointer', height: 52 }}
                    onClick={() => navigate(`/trips/${row.id}`)}
                  >
                    <TableCell sx={{ fontWeight: 800 }}>{row.tripNumber}</TableCell>
                    <TableCell>{row.listingTitle}</TableCell>
                    <TableCell>
                      <RouterLink
                        to={`/members/${row.hostId}`}
                        onClick={(e) => e.stopPropagation()}
                        style={{ color: colors.teal, fontWeight: 700 }}
                      >
                        {row.hostFullName}
                      </RouterLink>
                    </TableCell>
                    <TableCell>
                      <RouterLink
                        to={`/members/${row.guestId}`}
                        onClick={(e) => e.stopPropagation()}
                        style={{ color: colors.teal, fontWeight: 700 }}
                      >
                        {row.guestFullName}
                      </RouterLink>
                    </TableCell>
                    <TableCell>
                      {formatWinnipegDateTime(row.start)}
                      <br />
                      <Typography variant="caption" color="text.secondary">
                        → {formatWinnipegDateTime(row.end)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{row.tripDays}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 800 }}>
                      {formatMoney(row.guestTotalCents)}
                    </TableCell>
                    <TableCell>
                      <StatusPill status={row.status} />
                    </TableCell>
                    <TableCell>{row.payoutStatus}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        {data?.meta ? (
          <>
            <Typography variant="caption" sx={{ px: 2, py: 1, display: 'block' }}>
              {from}–{to} of {data.meta.itemCount.toLocaleString()}
            </Typography>
            <TablePagination
              component="div"
              count={data.meta.itemCount}
              page={data.meta.page - 1}
              onPageChange={(_, p) => setPage(p + 1)}
              rowsPerPage={data.meta.take}
              rowsPerPageOptions={[25]}
            />
          </>
        ) : null}
      </Paper>
      {isFetching && !isPending ? (
        <Typography variant="caption" color="text.secondary">
          Updating…
        </Typography>
      ) : null}
    </Stack>
  );
}