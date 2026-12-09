import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  InputAdornment,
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
  useMediaQuery,
  useTheme,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { fetchListings } from '../api/listings';
import type { ListingAdminStatus, ListingListQuery } from '../api/types';
import StatusPill from '../components/StatusPill';
import { colors } from '../constants/brand';
import { formatWinnipegDate } from '../utils/format';

const STATUSES: { key: ListingAdminStatus | ''; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'listed', label: 'Listed' },
  { key: 'draft', label: 'Draft' },
  { key: 'snoozed', label: 'Snoozed' },
  { key: 'unpublished', label: 'Unpublished' },
];

function chipSx(on: boolean) {
  return {
    fontWeight: 700,
    bgcolor: on ? colors.nightRoad : colors.white,
    color: on ? '#fff' : colors.nightRoad,
  };
}

export default function ListingsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const [query, setQuery] = useState(params.get('query') ?? '');
  const [city, setCity] = useState(params.get('city') ?? '');
  const [type, setType] = useState(params.get('type') ?? '');
  const [page, setPage] = useState(1);
  const [take, setTake] = useState(25);

  useEffect(() => {
    setQuery(params.get('query') ?? '');
    setCity(params.get('city') ?? '');
    setType(params.get('type') ?? '');
  }, [params]);

  const rawStatus = params.get('status') ?? '';
  const status: ListingAdminStatus | '' = STATUSES.some((item) => item.key === rawStatus)
    ? (rawStatus as ListingAdminStatus | '')
    : '';
  const instantBook = params.get('instantBook') === 'true';
  const smartPricing = params.get('smartPricing') === 'true';
  const hostId = params.get('hostId') ?? '';

  const listQuery: ListingListQuery = useMemo(
    () => ({
      page,
      take,
      order: 'DESC',
      query: params.get('query')?.trim() || undefined,
      status: status || undefined,
      city: params.get('city')?.trim() || undefined,
      type: params.get('type')?.trim() || undefined,
      instantBook: instantBook || undefined,
      smartPricing: smartPricing || undefined,
      hostId: hostId || undefined,
    }),
    [page, take, params, status, instantBook, smartPricing, hostId],
  );

  const { data, isPending, error, isFetching } = useQuery({
    queryKey: ['admin-listings', listQuery],
    queryFn: () => fetchListings(listQuery),
  });

  const patchParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
    setPage(1);
  };

  const applyTextFilters = () => {
    patchParams({
      query: query.trim() || null,
      city: city.trim() || null,
      type: type.trim() || null,
    });
  };

  return (
    <Stack spacing={2}>
      <Typography variant="h1">Listings</Typography>
      <Stack direction="row" flexWrap="wrap" gap={0.75}>
        {STATUSES.map((item) => (
          <Chip
            key={item.key || 'all'}
            label={item.label}
            onClick={() => patchParams({ status: item.key || null })}
            variant={status === item.key ? 'filled' : 'outlined'}
            sx={chipSx(status === item.key)}
          />
        ))}
        <Chip
          label="Instant book"
          onClick={() => patchParams({ instantBook: instantBook ? null : 'true' })}
          variant={instantBook ? 'filled' : 'outlined'}
          sx={chipSx(instantBook)}
        />
        <Chip
          label="Smart pricing"
          onClick={() => patchParams({ smartPricing: smartPricing ? null : 'true' })}
          variant={smartPricing ? 'filled' : 'outlined'}
          sx={chipSx(smartPricing)}
        />
        {hostId ? (
          <Chip
            label="This host"
            onDelete={() => patchParams({ hostId: null })}
            sx={chipSx(true)}
          />
        ) : null}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} flexWrap="wrap">
        <TextField
          size="small"
          placeholder="Name or host"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyTextFilters();
          }}
          sx={{ minWidth: 220 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" color="action" />
              </InputAdornment>
            ),
          }}
        />
        <TextField
          size="small"
          placeholder="City"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyTextFilters();
          }}
          sx={{ minWidth: 140 }}
        />
        <TextField
          size="small"
          placeholder="Type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyTextFilters();
          }}
          sx={{ minWidth: 140 }}
        />
        <Chip
          label="Search"
          clickable
          onClick={applyTextFilters}
          sx={{ alignSelf: 'flex-start', fontWeight: 800, bgcolor: colors.teal, color: '#fff' }}
        />
      </Stack>
      {error ? <Alert severity="error">{(error as Error).message}</Alert> : null}
      <Paper>
        {phone ? (
          <Stack spacing={1.25} p={1.5}>
            {isPending ? (
              <Box display="flex" justifyContent="center" py={4}>
                <CircularProgress size={32} />
              </Box>
            ) : data?.data.length === 0 ? (
              <Typography color="text.secondary" py={2} fontWeight={600}>
                No listings found.
              </Typography>
            ) : (
              data?.data.map((row) => (
                <Paper
                  key={row.id}
                  variant="outlined"
                  sx={{ p: 1.5, borderRadius: '16px', cursor: 'pointer' }}
                  onClick={() => navigate(`/listings/${row.id}`)}
                >
                  <Stack direction="row" spacing={1.25}>
                    <Cover url={row.coverUrl} />
                    <Box flex={1} minWidth={0}>
                      <Typography fontWeight={800} noWrap>
                        {row.name || row.vehicleInfo}
                      </Typography>
                      <Typography variant="body2" noWrap>
                        {row.hostName} · {row.city || '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" fontWeight={700}>
                        {row.trips} trips · {row.viewsThisWeek} views this week
                      </Typography>
                      <Stack direction="row" spacing={1} alignItems="center" mt={0.75}>
                        <StatusPill status={row.status || row.statusLabel} />
                        <Typography fontWeight={800}>{row.priceLabel}</Typography>
                      </Stack>
                    </Box>
                  </Stack>
                </Paper>
              ))
            )}
          </Stack>
        ) : (
          <TableContainer sx={{ maxHeight: 'calc(100vh - 340px)' }}>
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Ride</TableCell>
                  <TableCell>Host</TableCell>
                  <TableCell>City</TableCell>
                  <TableCell>Price</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Trips</TableCell>
                  <TableCell align="right">Rating</TableCell>
                  <TableCell align="right">Views (7 days)</TableCell>
                  <TableCell>Created</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {isPending ? (
                  <TableRow>
                    <TableCell colSpan={9}>
                      <Box display="flex" justifyContent="center" py={4}>
                        <CircularProgress size={32} />
                      </Box>
                    </TableCell>
                  </TableRow>
                ) : data?.data.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9}>
                      <Typography py={3} color="text.secondary" fontWeight={600}>
                        No listings found.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  data?.data.map((row) => (
                    <TableRow
                      key={row.id}
                      hover
                      sx={{ cursor: 'pointer', height: 52 }}
                      onClick={() => navigate(`/listings/${row.id}`)}
                    >
                      <TableCell>
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Cover url={row.coverUrl} compact />
                          <Typography fontWeight={700}>{row.name || row.vehicleInfo}</Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <RouterLink
                          to={`/members/${row.hostId}`}
                          onClick={(e) => e.stopPropagation()}
                          style={{ color: colors.teal, fontWeight: 700 }}
                        >
                          {row.hostName}
                        </RouterLink>
                      </TableCell>
                      <TableCell>{row.city || '—'}</TableCell>
                      <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                        {row.priceLabel}
                      </TableCell>
                      <TableCell>
                        <StatusPill status={row.status || row.statusLabel} />
                      </TableCell>
                      <TableCell align="right">{row.trips}</TableCell>
                      <TableCell align="right">
                        {row.rating != null ? row.rating.toFixed(1) : '—'}
                      </TableCell>
                      <TableCell align="right">{row.viewsThisWeek}</TableCell>
                      <TableCell>{formatWinnipegDate(row.createdAt)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {data?.meta ? (
          <TablePagination
            component="div"
            count={data.meta.itemCount}
            page={Math.max(0, data.meta.page - 1)}
            onPageChange={(_, next) => setPage(next + 1)}
            rowsPerPage={data.meta.take}
            onRowsPerPageChange={(e) => {
              setTake(Number.parseInt(e.target.value, 10));
              setPage(1);
            }}
            rowsPerPageOptions={[10, 25, 50]}
            labelDisplayedRows={({ from, to, count }) =>
              `${from}–${to} of ${count.toLocaleString()}`
            }
          />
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

function Cover({ url, compact }: { url?: string; compact?: boolean }) {
  const width = compact ? 56 : 72;
  const height = compact ? 40 : 52;
  if (!url) {
    return (
      <Box
        sx={{
          width,
          height,
          borderRadius: 1.5,
          bgcolor: colors.page,
          flexShrink: 0,
        }}
      />
    );
  }
  return (
    <Box
      component="img"
      src={url}
      alt=""
      sx={{ width, height, borderRadius: 1.5, objectFit: 'cover', flexShrink: 0 }}
    />
  );
}
