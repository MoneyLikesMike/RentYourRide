import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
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
import { fetchMembers } from '../api/members';
import type { MemberListQuery } from '../api/types';
import { colors } from '../constants/brand';
import { formatWinnipegDate } from '../utils/format';

type FilterKey =
  | 'host'
  | 'guest'
  | 'verified'
  | 'blocked'
  | 'deletion'
  | 'test'
  | 'emailTypo';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'host', label: 'Hosts' },
  { key: 'guest', label: 'Guests' },
  { key: 'verified', label: 'Verified licence' },
  { key: 'blocked', label: 'Blocked' },
  { key: 'deletion', label: 'Deletion requested' },
  { key: 'test', label: 'Test accounts' },
  { key: 'emailTypo', label: 'Email typos' },
];

export default function MembersPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const [query, setQuery] = useState(params.get('query') ?? '');
  const [pageOpts, setPageOpts] = useState<
    Pick<MemberListQuery, 'order' | 'page' | 'take' | 'field'>
  >({
    order: 'DESC',
    page: 1,
    take: 25,
    field: 'createdAt',
  });

  const activeFilters = useMemo(() => {
    const set = new Set<FilterKey>();
    for (const f of FILTERS) {
      if (params.get(f.key) === 'true' || params.get(f.key) === '1') {
        set.add(f.key);
      }
    }
    return set;
  }, [params]);

  useEffect(() => {
    setQuery(params.get('query') ?? '');
  }, [params]);

  const listQuery: MemberListQuery = useMemo(
    () => ({
      ...pageOpts,
      query: params.get('query')?.trim() || undefined,
      host: activeFilters.has('host') || undefined,
      guest: activeFilters.has('guest') || undefined,
      verified: activeFilters.has('verified') || undefined,
      blocked: activeFilters.has('blocked') || undefined,
      deletion: activeFilters.has('deletion') || undefined,
      test: activeFilters.has('test') || undefined,
      emailTypo: activeFilters.has('emailTypo') || undefined,
    }),
    [pageOpts, params, activeFilters],
  );

  const { data, isPending, error, isFetching } = useQuery({
    queryKey: ['admin-members', listQuery],
    queryFn: () => fetchMembers(listQuery),
  });

  const toggleFilter = (key: FilterKey) => {
    const p = new URLSearchParams(params);
    if (p.get(key) === 'true') p.delete(key);
    else p.set(key, 'true');
    setParams(p);
    setPageOpts((o) => ({ ...o, page: 1 }));
  };

  const onSearch = () => {
    const p = new URLSearchParams(params);
    if (query.trim()) p.set('query', query.trim());
    else p.delete('query');
    setParams(p);
    setPageOpts((o) => ({ ...o, page: 1 }));
  };

  return (
    <Stack spacing={2}>
      <Typography variant="h1">Members</Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} flexWrap="wrap">
        <TextField
          size="small"
          placeholder="Name, email or phone"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSearch();
          }}
          sx={{ minWidth: 280 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" color="action" />
              </InputAdornment>
            ),
          }}
        />
        <Chip
          label="Search"
          clickable
          onClick={onSearch}
          sx={{ fontWeight: 800, bgcolor: colors.teal, color: '#fff' }}
        />
      </Stack>
      <Stack direction="row" flexWrap="wrap" gap={0.75}>
        {FILTERS.map((f) => (
          <Chip
            key={f.key}
            label={f.label}
            onClick={() => toggleFilter(f.key)}
            variant={activeFilters.has(f.key) ? 'filled' : 'outlined'}
            sx={{
              fontWeight: 700,
              bgcolor: activeFilters.has(f.key) ? colors.nightRoad : colors.white,
              color: activeFilters.has(f.key) ? '#fff' : colors.nightRoad,
            }}
          />
        ))}
      </Stack>
      {error ? (
        <Alert severity="error">
          {(error as Error).message || 'Could not load members'}
        </Alert>
      ) : null}
      <Paper>
        {phone ? (
          <Stack spacing={1.25} p={1.5}>
            {isPending ? (
              <Box display="flex" justifyContent="center" py={4}>
                <CircularProgress size={32} />
              </Box>
            ) : data?.data.length === 0 ? (
              <Typography color="text.secondary" py={2} fontWeight={600}>
                No members found.
              </Typography>
            ) : (
              data?.data.map((row) => {
                const status = row.deletionRequested
                  ? 'Deletion requested'
                  : row.isBlocked || !row.isActive
                    ? 'Blocked'
                    : 'Active';
                return (
                  <Paper
                    key={row.id}
                    variant="outlined"
                    sx={{ p: 1.5, borderRadius: '16px', cursor: 'pointer' }}
                    onClick={() => navigate(`/members/${row.id}`)}
                  >
                    <Stack direction="row" spacing={1.25} alignItems="center">
                      <Avatar
                        sx={{
                          width: 36,
                          height: 36,
                          bgcolor: colors.mint,
                          color: colors.deepTeal,
                          fontWeight: 800,
                        }}
                      >
                        {row.fullName?.[0] ?? '?'}
                      </Avatar>
                      <Box flex={1} minWidth={0}>
                        <Typography fontWeight={800} noWrap>
                          {row.fullName}
                        </Typography>
                        <Typography variant="body2" noWrap>
                          {row.email}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>
                          {row.phoneNumber || row.phone || '—'} · {status}
                        </Typography>
                      </Box>
                    </Stack>
                  </Paper>
                );
              })
            )}
          </Stack>
        ) : (
          <TableContainer sx={{ maxHeight: 'calc(100vh - 300px)' }}>
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Phone</TableCell>
                  <TableCell>Signed up</TableCell>
                  <TableCell align="right">Trips</TableCell>
                  <TableCell align="right">Rides</TableCell>
                  <TableCell>Licence</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {isPending ? (
                  <TableRow>
                    <TableCell colSpan={8}>
                      <Box display="flex" justifyContent="center" py={4}>
                        <CircularProgress size={32} />
                      </Box>
                    </TableCell>
                  </TableRow>
                ) : data?.data.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8}>
                      <Typography variant="body2" color="text.secondary" py={3}>
                        No members found.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  data?.data.map((row) => {
                    const status = row.deletionRequested
                      ? 'Deletion requested'
                      : row.isBlocked || !row.isActive
                        ? 'Blocked'
                        : 'Active';
                    return (
                      <TableRow
                        key={row.id}
                        hover
                        sx={{ cursor: 'pointer', height: 52 }}
                        onClick={() => navigate(`/members/${row.id}`)}
                      >
                        <TableCell>
                          <Stack direction="row" alignItems="center" gap={1}>
                            <Avatar
                              sx={{
                                width: 30,
                                height: 30,
                                bgcolor: colors.mint,
                                color: colors.deepTeal,
                                fontWeight: 800,
                                fontSize: '0.75rem',
                              }}
                            >
                              {row.fullName?.[0] ?? '?'}
                            </Avatar>
                            <Typography fontWeight={700}>{row.fullName}</Typography>
                          </Stack>
                        </TableCell>
                        <TableCell>{row.email}</TableCell>
                        <TableCell>{row.phoneNumber || row.phone || '—'}</TableCell>
                        <TableCell>{formatWinnipegDate(row.signUpDate)}</TableCell>
                        <TableCell align="right">{row.tripsCount ?? 0}</TableCell>
                        <TableCell align="right">{row.ridesCount ?? 0}</TableCell>
                        <TableCell>{row.licenceStatus ?? '—'}</TableCell>
                        <TableCell>{status}</TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {data?.meta ? (
          <TablePagination
            component="div"
            count={data.meta.itemCount}
            page={data.meta.page - 1}
            onPageChange={(_, p) =>
              setPageOpts((o) => ({ ...o, page: p + 1 }))
            }
            rowsPerPage={data.meta.take}
            onRowsPerPageChange={(e) =>
              setPageOpts((o) => ({
                ...o,
                take: Number.parseInt(e.target.value, 10),
                page: 1,
              }))
            }
            rowsPerPageOptions={[10, 25, 50]}
            labelDisplayedRows={({ from: f, to: t, count }) =>
              `${f}–${t} of ${count.toLocaleString()}`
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