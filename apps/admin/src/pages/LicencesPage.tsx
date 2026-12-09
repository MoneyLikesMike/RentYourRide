import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  InputAdornment,
  Paper,
  Snackbar,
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
import { fetchLicenceCount, fetchLicences, recheckLicence } from '../api/licences';
import type { AdminLicenceRow, LicenceGroup } from '../api/types';
import CrispMessageDialog from '../components/CrispMessageDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusPill from '../components/StatusPill';
import { colors } from '../constants/brand';
import { formatCalendarDate, formatWinnipegDate, formatWinnipegDateTime } from '../utils/format';
import { licenceCrispText } from '../utils/crispTemplates';

const GROUPS: { key: LicenceGroup; label: string }[] = [
  { key: 'needs_action', label: 'Needs action' },
  { key: 'in_review', label: 'In review' },
  { key: 'not_finished', label: 'Not finished' },
  { key: 'declined', label: 'Declined' },
  { key: 'expiring', label: 'Expiring' },
  { key: 'stuck', label: 'Stuck' },
];

const GROUP_KEYS = new Set(GROUPS.map((group) => group.key));

function chipSx(on: boolean) {
  return {
    fontWeight: 700,
    bgcolor: on ? colors.nightRoad : colors.white,
    color: on ? '#fff' : colors.nightRoad,
  };
}

export default function LicencesPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const qc = useQueryClient();
  const rawGroup = params.get('group') ?? 'needs_action';
  const group: LicenceGroup = GROUP_KEYS.has(rawGroup as LicenceGroup)
    ? (rawGroup as LicenceGroup)
    : 'needs_action';
  const [query, setQuery] = useState(params.get('query') ?? '');
  const [page, setPage] = useState(1);
  const [take, setTake] = useState(25);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [crispFor, setCrispFor] = useState<AdminLicenceRow | null>(null);
  const [toast, setToast] = useState<{ message: string; severity: 'success' | 'error' } | null>(
    null,
  );

  useEffect(() => {
    setQuery(params.get('query') ?? '');
  }, [params]);

  const listQuery = useMemo(
    () => ({
      page,
      take,
      group,
      query: params.get('query')?.trim() || undefined,
    }),
    [page, take, group, params],
  );

  const { data, isPending, error, isFetching } = useQuery({
    queryKey: ['admin-licences', listQuery],
    queryFn: () => fetchLicences(listQuery),
  });

  const counts = useQueries({
    queries: GROUPS.map((item) => ({
      queryKey: ['admin-licences-count', item.key],
      queryFn: () => fetchLicenceCount(item.key),
      staleTime: 60_000,
    })),
  });

  const recheck = useMutation({
    mutationFn: (userId: string) => recheckLicence(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-licences'] });
      qc.invalidateQueries({ queryKey: ['admin-licences-count'] });
      setToast({ message: 'Licence re-checked with Didit', severity: 'success' });
    },
    onError: (err: Error) =>
      setToast({ message: err.message || 'Re-check failed', severity: 'error' }),
  });

  const setGroup = (next: LicenceGroup) => {
    const p = new URLSearchParams(params);
    p.set('group', next);
    setParams(p);
    setPage(1);
  };

  const onSearch = () => {
    const p = new URLSearchParams(params);
    if (query.trim()) p.set('query', query.trim());
    else p.delete('query');
    if (!p.get('group')) p.set('group', group);
    setParams(p);
    setPage(1);
  };

  const target = data?.data.find((row) => row.id === pendingId) ?? null;

  return (
    <Stack spacing={2}>
      <Typography variant="h1">Licences</Typography>
      <Stack direction="row" flexWrap="wrap" gap={0.75}>
        {GROUPS.map((item, index) => {
          const count = counts[index]?.data;
          const on = group === item.key;
          return (
            <Chip
              key={item.key}
              label={count != null ? `${item.label} ${count}` : item.label}
              onClick={() => setGroup(item.key)}
              variant={on ? 'filled' : 'outlined'}
              sx={chipSx(on)}
            />
          );
        })}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <TextField
          size="small"
          placeholder="Name or email"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSearch();
          }}
          sx={{ minWidth: 260 }}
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
                No members in this group.
              </Typography>
            ) : (
              data?.data.map((row) => (
                <Paper
                  key={row.id}
                  variant="outlined"
                  sx={{ p: 1.5, borderRadius: '16px', cursor: 'pointer' }}
                  onClick={() => navigate(`/members/${row.id}`)}
                >
                  <Typography fontWeight={800}>{row.name}</Typography>
                  <Stack direction="row" spacing={1} alignItems="center" mt={0.75} mb={0.75}>
                    <StatusPill status={row.status} />
                    <Typography fontWeight={800}>{row.ageInStatus}</Typography>
                  </Stack>
                  <Typography variant="body2" fontWeight={600}>
                    {whyItMatters(row)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>
                    {lastUpdateLabel(row)}
                  </Typography>
                  <Stack direction="row" spacing={1} mt={1} onClick={(e) => e.stopPropagation()}>
                    {hasDiditSession(row) ? (
                      <RecheckButton onClick={() => setPendingId(row.id)} />
                    ) : null}
                    <DiditLink url={row.diditUrl} hasSession={hasDiditSession(row)} />
                    <Button size="small" variant="outlined" onClick={() => setCrispFor(row)}>
                      Message in Crisp
                    </Button>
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
                  <TableCell>Member</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Age</TableCell>
                  <TableCell>Why it matters</TableCell>
                  <TableCell>Last update</TableCell>
                  <TableCell>Session</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {isPending ? (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <Box display="flex" justifyContent="center" py={4}>
                        <CircularProgress size={32} />
                      </Box>
                    </TableCell>
                  </TableRow>
                ) : data?.data.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <Typography py={3} color="text.secondary" fontWeight={600}>
                        No members in this group.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  data?.data.map((row) => (
                    <TableRow
                      key={row.id}
                      hover
                      sx={{ cursor: 'pointer', height: 52 }}
                      onClick={() => navigate(`/members/${row.id}`)}
                    >
                      <TableCell>
                        <RouterLink
                          to={`/members/${row.id}`}
                          onClick={(e) => e.stopPropagation()}
                          style={{ color: colors.nightRoad, fontWeight: 800 }}
                        >
                          {row.name}
                        </RouterLink>
                      </TableCell>
                      <TableCell>
                        <StatusPill status={row.status} />
                      </TableCell>
                      <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                        {row.ageInStatus}
                      </TableCell>
                      <TableCell>{whyItMatters(row)}</TableCell>
                      <TableCell>{lastUpdateLabel(row)}</TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <DiditLink url={row.diditUrl} hasSession={hasDiditSession(row)} />
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Stack direction="row" spacing={0.5} flexWrap="wrap">
                          {hasDiditSession(row) ? (
                            <RecheckButton onClick={() => setPendingId(row.id)} />
                          ) : (
                            <Typography color="text.secondary">—</Typography>
                          )}
                          <Button size="small" variant="outlined" onClick={() => setCrispFor(row)}>
                            Message in Crisp
                          </Button>
                        </Stack>
                      </TableCell>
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
      <Typography variant="caption" color="text.secondary" fontWeight={600}>
        Re-check pulls the latest decision from Didit. Licence images and numbers stay in Didit.
      </Typography>
      {isFetching && !isPending ? (
        <Typography variant="caption" color="text.secondary">
          Updating…
        </Typography>
      ) : null}
      <CrispMessageDialog
        open={!!crispFor}
        onClose={() => setCrispFor(null)}
        userId={crispFor?.id ?? ''}
        memberName={crispFor?.name}
        defaultTemplate="licence"
        defaultText={licenceCrispText({
          tripStart: crispFor?.nextBookedTrip?.start ?? null,
        })}
        onSent={() => setToast({ message: 'Crisp message sent', severity: 'success' })}
        onError={(message) => setToast({ message, severity: 'error' })}
      />
      <ConfirmDialog
        open={!!target}
        title="Re-check with Didit?"
        description={
          target
            ? `Pull the latest licence decision for ${target.name} and update their status.`
            : ''
        }
        confirmLabel="Re-check"
        busy={recheck.isPending}
        onClose={() => setPendingId(null)}
        onConfirm={() => {
          if (target) recheck.mutate(target.id);
          setPendingId(null);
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

function whyItMatters(row: AdminLicenceRow): string {
  const parts: string[] = [];
  if (row.nextBookedTrip) {
    const when = row.nextBookedTrip.start ? formatWinnipegDate(row.nextBookedTrip.start) : '';
    parts.push(
      when
        ? `Booked ${row.nextBookedTrip.tripNumber} for ${when}`
        : `Booked ${row.nextBookedTrip.tripNumber}`,
    );
  }
  if (row.licenceExpiresAt) {
    parts.push(`Licence expires ${formatCalendarDate(row.licenceExpiresAt)}`);
  }
  if (row.licenceDeclineReason) parts.push(row.licenceDeclineReason);
  return parts.length ? parts.join(' · ') : '—';
}

function hasDiditSession(row: AdminLicenceRow): boolean {
  if (typeof row.hasDiditSession === 'boolean') return row.hasDiditSession;
  return !!row.diditUrl;
}

function lastUpdateLabel(row: AdminLicenceRow): string {
  if (!hasDiditSession(row)) return 'No Didit session';
  if (!row.lastDiditUpdate) return '—';
  return formatWinnipegDateTime(row.lastDiditUpdate);
}

function DiditLink({
  url,
  hasSession,
}: {
  url: string | null;
  hasSession: boolean;
}) {
  if (!hasSession || !url) {
    return (
      <Typography color="text.secondary">
        {hasSession ? '—' : 'No Didit session'}
      </Typography>
    );
  }
  return (
    <Button href={url} target="_blank" rel="noopener noreferrer" size="small">
      Open in Didit
    </Button>
  );
}

function RecheckButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="small" variant="outlined" onClick={onClick}>
      Re-check
    </Button>
  );
}
