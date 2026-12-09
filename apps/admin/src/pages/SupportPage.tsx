import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { fetchConversations, type CrispConversationState } from '../api/crisp';
import {
  fetchSupportCase,
  fetchSupportCases,
  fetchTripReports,
  markTripReportHandled,
  patchSupportCase,
} from '../api/support';
import type {
  AdminCrispConversation,
  AdminSupportCaseDetail,
  AdminSupportCaseRow,
  AdminSupportCaseStatus,
  AdminTripReportRow,
} from '../api/types';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusPill from '../components/StatusPill';
import { colors } from '../constants/brand';
import { formatActivityWhen, formatWinnipegDateTime } from '../utils/format';

const CASE_STATUSES: { key: AdminSupportCaseStatus | ''; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'new', label: 'New' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'handled', label: 'Handled' },
];
const CASE_STATUS_KEYS = new Set(CASE_STATUSES.map((item) => item.key));

const REPORT_HANDLED: { key: 'open' | 'handled' | ''; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'handled', label: 'Handled' },
];
const REPORT_HANDLED_KEYS = new Set(REPORT_HANDLED.map((item) => item.key));

const LIVE_STATES: { key: CrispConversationState; label: string }[] = [
  { key: 'waiting', label: 'Waiting' },
  { key: 'unresolved', label: 'Unresolved' },
];

const CASE_STATUS_OPTIONS: { value: AdminSupportCaseStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'handled', label: 'Handled' },
];

function chipSx(on: boolean) {
  return {
    fontWeight: 700,
    bgcolor: on ? colors.nightRoad : colors.white,
    color: on ? '#fff' : colors.nightRoad,
  };
}

function noteSnippet(note: string, max = 72): string {
  const t = note.trim();
  if (!t) return '—';
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

function reporterLabel(row: AdminTripReportRow): string {
  const role =
    row.reporterRole === 'host'
      ? 'Host'
      : row.reporterRole === 'guest'
        ? 'Guest'
        : row.reporterRole
          ? String(row.reporterRole)
          : 'Member';
  return row.reporterName ? `${role} · ${row.reporterName}` : role;
}

function caseLabel(row: { caseLabel?: string; caseNumber: string }): string {
  if (row.caseLabel) return row.caseLabel;
  const digits = String(row.caseNumber || '')
    .replace(/^RYR-/i, '')
    .trim();
  return digits ? `Case #${digits}` : 'Case';
}

export default function SupportPage() {
  const [params, setParams] = useSearchParams();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const qc = useQueryClient();

  const rawTab = params.get('tab');
  const tab: 'cases' | 'reports' | 'live' =
    rawTab === 'reports' ? 'reports' : rawTab === 'live' ? 'live' : 'cases';
  const crispState: CrispConversationState =
    params.get('state') === 'unresolved' ? 'unresolved' : 'waiting';
  const rawStatus = params.get('status') ?? '';
  const caseStatus: AdminSupportCaseStatus | '' = CASE_STATUS_KEYS.has(
    rawStatus as AdminSupportCaseStatus | '',
  )
    ? (rawStatus as AdminSupportCaseStatus | '')
    : '';
  const topic = params.get('topic') ?? '';
  const rawHandled = params.get('handled') ?? '';
  const reportHandled: 'open' | 'handled' | '' = REPORT_HANDLED_KEYS.has(
    rawHandled as 'open' | 'handled' | '',
  )
    ? (rawHandled as 'open' | 'handled' | '')
    : '';

  const [page, setPage] = useState(1);
  const [take, setTake] = useState(25);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [selectedReportKey, setSelectedReportKey] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<AdminSupportCaseStatus>('new');
  const [draftNote, setDraftNote] = useState('');
  const [saveConfirm, setSaveConfirm] = useState(false);
  const [markReportConfirm, setMarkReportConfirm] = useState<AdminTripReportRow | null>(null);
  const [toast, setToast] = useState<{ message: string; severity: 'success' | 'error' } | null>(
    null,
  );

  const casesQueryParams = useMemo(
    () => ({
      page,
      take,
      status: caseStatus || undefined,
      topic: topic || undefined,
    }),
    [page, take, caseStatus, topic],
  );

  const reportsQueryParams = useMemo(
    () => ({
      page,
      take,
      handled: reportHandled || undefined,
    }),
    [page, take, reportHandled],
  );

  const casesQuery = useQuery({
    queryKey: ['admin-support-cases', casesQueryParams],
    queryFn: () => fetchSupportCases(casesQueryParams),
    enabled: tab === 'cases',
  });

  const reportsQuery = useQuery({
    queryKey: ['admin-trip-reports', reportsQueryParams],
    queryFn: () => fetchTripReports(reportsQueryParams),
    enabled: tab === 'reports',
  });

  const liveQuery = useQuery({
    queryKey: ['admin-crisp-conversations', crispState],
    queryFn: () => fetchConversations(crispState),
    enabled: tab === 'live',
    refetchInterval: tab === 'live' ? 60_000 : false,
  });

  const caseDetailQuery = useQuery({
    queryKey: ['admin-support-case', selectedCaseId],
    queryFn: () => fetchSupportCase(selectedCaseId!),
    enabled: tab === 'cases' && !!selectedCaseId,
  });

  const cases = casesQuery.data?.data ?? [];
  const topics = casesQuery.data?.topics ?? [];
  const reports = reportsQuery.data?.data ?? [];

  useEffect(() => {
    if (tab !== 'cases' || cases.length === 0) return;
    if (selectedCaseId && cases.some((row) => row.id === selectedCaseId)) return;
    const hot = cases.find((row) => row.status === 'new') ?? cases[0];
    setSelectedCaseId(hot?.id ?? null);
  }, [cases, selectedCaseId, tab]);

  useEffect(() => {
    if (tab !== 'reports' || reports.length === 0) return;
    const key = (row: AdminTripReportRow) => reportKey(row);
    if (selectedReportKey && reports.some((row) => key(row) === selectedReportKey)) return;
    const hot = reports.find((row) => !row.handledAt) ?? reports[0];
    setSelectedReportKey(hot ? key(hot) : null);
  }, [reports, selectedReportKey, tab]);

  useEffect(() => {
    const detail = caseDetailQuery.data;
    if (!detail) return;
    setDraftStatus(detail.status);
    setDraftNote(detail.adminNote ?? '');
  }, [caseDetailQuery.data]);

  const saveCase = useMutation({
    mutationFn: () => {
      if (!selectedCaseId) throw new Error('No case selected');
      const detail = caseDetailQuery.data;
      const body: { status?: AdminSupportCaseStatus; adminNote?: string | null } = {};
      if (draftStatus !== detail?.status) body.status = draftStatus;
      const noteTrim = draftNote.trim();
      const prev = (detail?.adminNote ?? '').trim();
      if (noteTrim !== prev) body.adminNote = noteTrim || null;
      return patchSupportCase(selectedCaseId, body);
    },
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['admin-support-cases'] });
      qc.setQueryData(['admin-support-case', updated.id], updated);
      setToast({ message: 'Support case saved', severity: 'success' });
    },
    onError: (err: Error) =>
      setToast({ message: err.message || 'Could not save', severity: 'error' }),
  });

  const markHandled = useMutation({
    mutationFn: (row: AdminTripReportRow) => markTripReportHandled(row.bookingId, row.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-trip-reports'] });
      setToast({ message: 'Report marked handled', severity: 'success' });
    },
    onError: (err: Error) =>
      setToast({ message: err.message || 'Could not update report', severity: 'error' }),
  });

  const selectedReport =
    reports.find((row) => reportKey(row) === selectedReportKey) ?? null;

  const liveItems = useMemo(() => {
    const items = [...(liveQuery.data?.items ?? [])];
    items.sort((a, b) => {
      const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      return tb - ta;
    });
    return items;
  }, [liveQuery.data?.items]);

  const setTab = (next: 'cases' | 'reports' | 'live') => {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    if (next === 'live' && !p.get('state')) p.set('state', 'waiting');
    setParams(p);
    setPage(1);
  };

  const setCrispState = (next: CrispConversationState) => {
    const p = new URLSearchParams(params);
    p.set('tab', 'live');
    p.set('state', next);
    setParams(p);
  };

  const setCaseStatus = (next: AdminSupportCaseStatus | '') => {
    const p = new URLSearchParams(params);
    p.set('tab', 'cases');
    if (next) p.set('status', next);
    else p.delete('status');
    setParams(p);
    setPage(1);
  };

  const setTopic = (next: string) => {
    const p = new URLSearchParams(params);
    p.set('tab', 'cases');
    if (next) p.set('topic', next);
    else p.delete('topic');
    setParams(p);
    setPage(1);
  };

  const setReportHandledFilter = (next: 'open' | 'handled' | '') => {
    const p = new URLSearchParams(params);
    p.set('tab', 'reports');
    if (next) p.set('handled', next);
    else p.delete('handled');
    setParams(p);
    setPage(1);
  };

  const caseDirty = useMemo(() => {
    const detail = caseDetailQuery.data;
    if (!detail) return false;
    const noteTrim = draftNote.trim();
    const prev = (detail.adminNote ?? '').trim();
    return draftStatus !== detail.status || noteTrim !== prev;
  }, [caseDetailQuery.data, draftNote, draftStatus]);

  return (
    <Stack spacing={2}>
      <Typography variant="h1">Support</Typography>
      <Tabs
        value={tab}
        onChange={(_, value: 'cases' | 'reports' | 'live') => setTab(value)}
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab value="cases" label="Cases" sx={{ fontWeight: 800 }} />
        <Tab value="reports" label="Trip reports" sx={{ fontWeight: 800 }} />
        <Tab value="live" label="Live chat" sx={{ fontWeight: 800 }} />
      </Tabs>

      {tab === 'cases' ? (
        <Stack spacing={1}>
          <Stack direction="row" flexWrap="wrap" gap={0.75}>
            {CASE_STATUSES.map((item) => (
              <Chip
                key={item.key || 'all'}
                label={item.label}
                onClick={() => setCaseStatus(item.key)}
                variant={caseStatus === item.key ? 'filled' : 'outlined'}
                sx={chipSx(caseStatus === item.key)}
              />
            ))}
          </Stack>
          {topics.length > 0 ? (
            <Stack direction="row" flexWrap="wrap" gap={0.75} alignItems="center">
              <Chip
                label="All topics"
                onClick={() => setTopic('')}
                variant={!topic ? 'filled' : 'outlined'}
                sx={chipSx(!topic)}
              />
              {topics.map((t) => (
                <Chip
                  key={t}
                  label={t}
                  onClick={() => setTopic(t)}
                  variant={topic === t ? 'filled' : 'outlined'}
                  sx={chipSx(topic === t)}
                />
              ))}
            </Stack>
          ) : null}
        </Stack>
      ) : tab === 'reports' ? (
        <Stack direction="row" flexWrap="wrap" gap={0.75}>
          {REPORT_HANDLED.map((item) => (
            <Chip
              key={item.key || 'all'}
              label={item.label}
              onClick={() => setReportHandledFilter(item.key)}
              variant={reportHandled === item.key ? 'filled' : 'outlined'}
              sx={chipSx(reportHandled === item.key)}
            />
          ))}
        </Stack>
      ) : (
        <Stack direction="row" flexWrap="wrap" gap={0.75} alignItems="center">
          {LIVE_STATES.map((item) => (
            <Chip
              key={item.key}
              label={item.label}
              onClick={() => setCrispState(item.key)}
              variant={crispState === item.key ? 'filled' : 'outlined'}
              sx={chipSx(crispState === item.key)}
            />
          ))}
          {liveQuery.data?.inboxUrl ? (
            <Button
              variant="outlined"
              href={liveQuery.data.inboxUrl}
              target="_blank"
              rel="noopener noreferrer"
              sx={{ ml: { sm: 'auto' } }}
            >
              Open Crisp inbox
            </Button>
          ) : null}
        </Stack>
      )}

      {tab === 'cases' && casesQuery.error ? (
        <Alert severity="error">{(casesQuery.error as Error).message}</Alert>
      ) : null}
      {tab === 'reports' && reportsQuery.error ? (
        <Alert severity="error">{(reportsQuery.error as Error).message}</Alert>
      ) : null}
      {tab === 'live' && liveQuery.error ? (
        <Alert severity="error">{(liveQuery.error as Error).message}</Alert>
      ) : null}
      {tab === 'live' && liveQuery.data && !liveQuery.data.configured ? (
        <Alert severity="warning">Crisp is not configured for this environment.</Alert>
      ) : null}

      <Paper>
        {tab === 'cases' ? (
          phone ? (
            <CaseCards
              pending={casesQuery.isPending}
              rows={cases}
              selectedId={selectedCaseId}
              onSelect={setSelectedCaseId}
            />
          ) : (
            <CaseTable
              pending={casesQuery.isPending}
              rows={cases}
              selectedId={selectedCaseId}
              onSelect={setSelectedCaseId}
            />
          )
        ) : tab === 'live' ? (
          <LiveChatList pending={liveQuery.isPending} rows={liveItems} phone={phone} />
        ) : phone ? (
          <ReportCards
            pending={reportsQuery.isPending}
            rows={reports}
            selectedKey={selectedReportKey}
            onSelect={setSelectedReportKey}
          />
        ) : (
          <ReportTable
            pending={reportsQuery.isPending}
            rows={reports}
            selectedKey={selectedReportKey}
            onSelect={setSelectedReportKey}
          />
        )}
        {tab === 'cases' && casesQuery.data?.meta ? (
          <TablePagination
            component="div"
            count={casesQuery.data.meta.itemCount}
            page={Math.max(0, casesQuery.data.meta.page - 1)}
            onPageChange={(_, next) => setPage(next + 1)}
            rowsPerPage={casesQuery.data.meta.take}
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
        {tab === 'reports' && reportsQuery.data?.meta ? (
          <TablePagination
            component="div"
            count={reportsQuery.data.meta.itemCount}
            page={Math.max(0, reportsQuery.data.meta.page - 1)}
            onPageChange={(_, next) => setPage(next + 1)}
            rowsPerPage={reportsQuery.data.meta.take}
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

      {tab === 'cases' ? (
        <CaseDetailPanel
          detail={caseDetailQuery.data ?? null}
          pending={caseDetailQuery.isPending && !!selectedCaseId}
          draftStatus={draftStatus}
          draftNote={draftNote}
          dirty={caseDirty}
          onStatusChange={setDraftStatus}
          onNoteChange={setDraftNote}
          onSave={() => setSaveConfirm(true)}
          saving={saveCase.isPending}
        />
      ) : null}
      {tab === 'reports' ? (
        <ReportDetailPanel
          report={selectedReport}
          onMarkHandled={() => selectedReport && setMarkReportConfirm(selectedReport)}
        />
      ) : null}

      <ConfirmDialog
        open={saveConfirm}
        title="Save support case?"
        description="This updates the case status and admin note. The change is audited."
        confirmLabel="Save"
        busy={saveCase.isPending}
        onClose={() => setSaveConfirm(false)}
        onConfirm={() => {
          saveCase.mutate(undefined, { onSettled: () => setSaveConfirm(false) });
        }}
      />
      <ConfirmDialog
        open={!!markReportConfirm}
        title="Mark report handled?"
        description={
          markReportConfirm
            ? `Mark the trip report on ${markReportConfirm.tripNumber} as handled. This is audited on the server.`
            : ''
        }
        confirmLabel="Mark handled"
        busy={markHandled.isPending}
        onClose={() => setMarkReportConfirm(null)}
        onConfirm={() => {
          if (markReportConfirm) {
            markHandled.mutate(markReportConfirm, {
              onSettled: () => setMarkReportConfirm(null),
            });
          }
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

function reportKey(row: AdminTripReportRow): string {
  return `${row.bookingId}:${row.id}`;
}

function liveMemberLabel(row: AdminCrispConversation): string {
  if (row.nickname && row.email) return `${row.nickname} · ${row.email}`;
  return row.nickname || row.email || 'Visitor';
}

function LiveChatList({
  pending,
  rows,
  phone,
}: {
  pending: boolean;
  rows: AdminCrispConversation[];
  phone: boolean;
}) {
  if (pending) {
    return (
      <Box p={2}>
        <CenteredSpinner />
      </Box>
    );
  }
  if (rows.length === 0) {
    return (
      <Box p={2}>
        <EmptyText>No conversations in this queue.</EmptyText>
      </Box>
    );
  }
  if (phone) {
    return (
      <Stack spacing={1.25} p={1.5}>
        {rows.map((row) => (
          <Paper
            key={row.sessionId}
            component="a"
            href={row.inboxUrl}
            target="_blank"
            rel="noopener noreferrer"
            variant="outlined"
            sx={{
              p: 1.5,
              borderRadius: '16px',
              textDecoration: 'none',
              color: 'inherit',
            }}
          >
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.5}>
              <Typography fontWeight={800}>{liveMemberLabel(row)}</Typography>
              {row.waitingLabel ? (
                <Chip size="small" label={row.waitingLabel} sx={{ fontWeight: 800 }} />
              ) : null}
            </Stack>
            <Typography fontWeight={600} color="text.secondary">
              {row.subject?.trim() || 'No subject'}
            </Typography>
          </Paper>
        ))}
      </Stack>
    );
  }
  return (
    <TableContainer sx={{ maxHeight: 'calc(100vh - 420px)' }}>
      <Table stickyHeader size="small">
        <TableHead>
          <TableRow>
            <TableCell>Waiting</TableCell>
            <TableCell>Member</TableCell>
            <TableCell>Subject</TableCell>
            <TableCell>Updated</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.sessionId}
              hover
              sx={{ cursor: 'pointer' }}
              onClick={() => window.open(row.inboxUrl, '_blank', 'noopener,noreferrer')}
            >
              <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                {row.waitingLabel || '—'}
              </TableCell>
              <TableCell>{liveMemberLabel(row)}</TableCell>
              <TableCell>{row.subject?.trim() || '—'}</TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {row.updatedAt ? formatWinnipegDateTime(row.updatedAt) : '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function CaseTable({
  pending,
  rows,
  selectedId,
  onSelect,
}: {
  pending: boolean;
  rows: AdminSupportCaseRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <TableContainer sx={{ maxHeight: 'calc(100vh - 460px)' }}>
      <Table stickyHeader size="small">
        <TableHead>
          <TableRow>
            <TableCell>Case #</TableCell>
            <TableCell>Topic</TableCell>
            <TableCell>Member</TableCell>
            <TableCell>Trip</TableCell>
            <TableCell>Created</TableCell>
            <TableCell>Status</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {pending ? (
            <TableRow>
              <TableCell colSpan={6}>
                <CenteredSpinner />
              </TableCell>
            </TableRow>
          ) : rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6}>
                <EmptyText>No support cases in this filter.</EmptyText>
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow
                key={row.id}
                hover
                selected={row.id === selectedId}
                sx={{ cursor: 'pointer' }}
                onClick={() => onSelect(row.id)}
              >
                <TableCell sx={{ fontWeight: 800 }}>{caseLabel(row)}</TableCell>
                <TableCell>{row.topic}</TableCell>
                <TableCell>
                  <RouterLink
                    to={`/members/${row.memberId}`}
                    onClick={(e) => e.stopPropagation()}
                    style={{ color: colors.teal, fontWeight: 800 }}
                  >
                    {row.memberName}
                  </RouterLink>
                </TableCell>
                <TableCell>
                  {row.tripNumber && row.bookingId ? (
                    <RouterLink
                      to={`/trips/${row.bookingId}`}
                      onClick={(e) => e.stopPropagation()}
                      style={{ color: colors.teal, fontWeight: 800 }}
                    >
                      {row.tripNumber}
                    </RouterLink>
                  ) : (
                    '—'
                  )}
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {formatWinnipegDateTime(row.createdAt)}
                </TableCell>
                <TableCell>
                  <StatusPill status={row.status} label={row.statusLabel} />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function CaseCards({
  pending,
  rows,
  selectedId,
  onSelect,
}: {
  pending: boolean;
  rows: AdminSupportCaseRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <Stack spacing={1.25} p={1.5}>
      {pending ? (
        <CenteredSpinner />
      ) : rows.length === 0 ? (
        <EmptyText>No support cases in this filter.</EmptyText>
      ) : (
        rows.map((row) => (
          <Paper
            key={row.id}
            variant="outlined"
            sx={{
              p: 1.5,
              borderRadius: '16px',
              cursor: 'pointer',
              outline: row.id === selectedId ? `2px solid ${colors.teal}` : 'none',
            }}
            onClick={() => onSelect(row.id)}
          >
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography fontWeight={800}>{caseLabel(row)}</Typography>
              <StatusPill status={row.status} label={row.statusLabel} />
            </Stack>
            <Typography fontWeight={700}>{row.topic}</Typography>
            <Typography variant="body2" fontWeight={600}>
              {row.memberName}
              {row.tripNumber ? ` · ${row.tripNumber}` : ''}
            </Typography>
          </Paper>
        ))
      )}
    </Stack>
  );
}

function ReportTable({
  pending,
  rows,
  selectedKey,
  onSelect,
}: {
  pending: boolean;
  rows: AdminTripReportRow[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}) {
  return (
    <TableContainer sx={{ maxHeight: 'calc(100vh - 420px)' }}>
      <Table stickyHeader size="small">
        <TableHead>
          <TableRow>
            <TableCell>Trip</TableCell>
            <TableCell>Reporter</TableCell>
            <TableCell>Issues</TableCell>
            <TableCell>Note</TableCell>
            <TableCell>Time</TableCell>
            <TableCell>Handled</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {pending ? (
            <TableRow>
              <TableCell colSpan={6}>
                <CenteredSpinner />
              </TableCell>
            </TableRow>
          ) : rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6}>
                <EmptyText>No trip reports in this filter.</EmptyText>
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => {
              const key = reportKey(row);
              return (
                <TableRow
                  key={key}
                  hover
                  selected={key === selectedKey}
                  sx={{ cursor: 'pointer' }}
                  onClick={() => onSelect(key)}
                >
                  <TableCell>
                    <RouterLink
                      to={`/trips/${row.bookingId}`}
                      onClick={(e) => e.stopPropagation()}
                      style={{ color: colors.teal, fontWeight: 800 }}
                    >
                      {row.tripNumber}
                    </RouterLink>
                  </TableCell>
                  <TableCell>{reporterLabel(row)}</TableCell>
                  <TableCell>
                    {row.issues.length ? row.issues.join(' · ') : '—'}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 220 }}>{noteSnippet(row.note)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {row.createdAt ? formatActivityWhen(row.createdAt) : '—'}
                  </TableCell>
                  <TableCell>
                    {row.handledAt ? (
                      <StatusPill status="handled" label="Handled" />
                    ) : (
                      <StatusPill status="new" label="Open" />
                    )}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function ReportCards({
  pending,
  rows,
  selectedKey,
  onSelect,
}: {
  pending: boolean;
  rows: AdminTripReportRow[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}) {
  return (
    <Stack spacing={1.25} p={1.5}>
      {pending ? (
        <CenteredSpinner />
      ) : rows.length === 0 ? (
        <EmptyText>No trip reports in this filter.</EmptyText>
      ) : (
        rows.map((row) => {
          const key = reportKey(row);
          return (
            <Paper
              key={key}
              variant="outlined"
              sx={{
                p: 1.5,
                borderRadius: '16px',
                cursor: 'pointer',
                outline: key === selectedKey ? `2px solid ${colors.teal}` : 'none',
              }}
              onClick={() => onSelect(key)}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography fontWeight={800}>{row.tripNumber}</Typography>
                {row.handledAt ? (
                  <StatusPill status="handled" label="Handled" />
                ) : (
                  <StatusPill status="new" label="Open" />
                )}
              </Stack>
              <Typography fontWeight={700}>{reporterLabel(row)}</Typography>
              <Typography variant="body2" fontWeight={600}>
                {row.issues.length ? row.issues.join(' · ') : 'No issues listed'}
              </Typography>
            </Paper>
          );
        })
      )}
    </Stack>
  );
}

function CaseDetailPanel({
  detail,
  pending,
  draftStatus,
  draftNote,
  dirty,
  onStatusChange,
  onNoteChange,
  onSave,
  saving,
}: {
  detail: AdminSupportCaseDetail | null;
  pending: boolean;
  draftStatus: AdminSupportCaseStatus;
  draftNote: string;
  dirty: boolean;
  onStatusChange: (s: AdminSupportCaseStatus) => void;
  onNoteChange: (n: string) => void;
  onSave: () => void;
  saving: boolean;
}) {
  if (!detail && pending) {
    return (
      <Paper sx={{ p: 2.5 }}>
        <CenteredSpinner />
      </Paper>
    );
  }
  if (!detail) {
    return (
      <Paper sx={{ p: 2.5 }}>
        <Typography fontWeight={800} mb={1}>
          Case detail
        </Typography>
        <Typography color="text.secondary" fontWeight={600}>
          Select a case to read the message and add notes.
        </Typography>
      </Paper>
    );
  }
  return (
    <Paper sx={{ p: 2.5 }}>
      <Typography fontWeight={800} mb={0.5}>
        {caseLabel(detail)} · {detail.topic}
      </Typography>
      {detail.listingTitle ? (
        <Typography variant="body2" color="text.secondary" fontWeight={600} mb={1.5}>
          {detail.listingTitle}
        </Typography>
      ) : null}
      <DetailRow k="Member" v={detail.memberName} />
      <DetailRow k="Email" v={detail.userEmail} />
      <Box mt={1.5} mb={1.5}>
        <Typography color="text.secondary" fontWeight={600} mb={0.5}>
          Message
        </Typography>
        <Typography fontWeight={600} sx={{ whiteSpace: 'pre-wrap' }}>
          {detail.message || '—'}
        </Typography>
      </Box>
      {detail.photos.length > 0 ? (
        <Box mb={2}>
          <Typography color="text.secondary" fontWeight={600} mb={0.75}>
            Photos
          </Typography>
          <PhotoGrid urls={detail.photos} />
        </Box>
      ) : null}
      <FormControl size="small" fullWidth sx={{ mb: 1.5, maxWidth: 280 }}>
        <InputLabel>Status</InputLabel>
        <Select
          label="Status"
          value={draftStatus}
          onChange={(e) => onStatusChange(e.target.value as AdminSupportCaseStatus)}
        >
          {CASE_STATUS_OPTIONS.map((opt) => (
            <MenuItem key={opt.value} value={opt.value}>
              {opt.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <TextField
        label="Admin note"
        fullWidth
        multiline
        minRows={3}
        value={draftNote}
        onChange={(e) => onNoteChange(e.target.value)}
        sx={{ mb: 2 }}
      />
      <Stack direction="row" flexWrap="wrap" gap={1}>
        <Button variant="contained" disabled={!dirty || saving} onClick={onSave}>
          Save
        </Button>
        {detail.crispInboxUrl && detail.crispSessionId ? (
          <Button
            variant="outlined"
            href={detail.crispInboxUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Reply in Crisp
          </Button>
        ) : (
          <Button variant="outlined" href={detail.replyMailto}>
            Reply by email
          </Button>
        )}
        {detail.bookingId ? (
          <Button component={RouterLink} to={`/trips/${detail.bookingId}`} variant="outlined">
            Open trip
          </Button>
        ) : null}
        <Button component={RouterLink} to={`/members/${detail.memberId}`} variant="outlined">
          Open member
        </Button>
      </Stack>
      {detail.handledAt ? (
        <Typography variant="caption" color="text.secondary" display="block" mt={1.5} fontWeight={700}>
          Handled {formatWinnipegDateTime(detail.handledAt)}
        </Typography>
      ) : null}
    </Paper>
  );
}

function ReportDetailPanel({
  report,
  onMarkHandled,
}: {
  report: AdminTripReportRow | null;
  onMarkHandled: () => void;
}) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    setLightboxIndex(null);
  }, [report?.id, report?.bookingId]);

  useEffect(() => {
    if (lightboxIndex == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i == null ? i : Math.max(0, i - 1)));
      }
      if (e.key === 'ArrowRight') {
        setLightboxIndex((i) => {
          if (i == null || !report?.photos.length) return i;
          return Math.min(report.photos.length - 1, i + 1);
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, report?.photos.length]);

  if (!report) {
    return (
      <Paper sx={{ p: 2.5 }}>
        <Typography fontWeight={800} mb={1}>
          Report detail
        </Typography>
        <Typography color="text.secondary" fontWeight={600}>
          Select a trip report to see the full note and photos.
        </Typography>
      </Paper>
    );
  }

  const photos = report.photos.filter(Boolean);
  const lightboxUrl = lightboxIndex != null ? photos[lightboxIndex] ?? null : null;

  return (
    <Paper sx={{ p: 2.5 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={1}>
        <Typography fontWeight={800}>
          {report.tripNumber} · {reporterLabel(report)}
        </Typography>
        {report.handledAt ? (
          <StatusPill status="handled" label="Handled" />
        ) : (
          <StatusPill status="new" label="Open" />
        )}
      </Stack>
      <DetailRow
        k="Issues"
        v={report.issues.length ? report.issues.join(' · ') : '—'}
      />
      <DetailRow
        k="Reported"
        v={report.createdAt ? formatWinnipegDateTime(report.createdAt) : '—'}
      />
      {report.handledAt ? (
        <DetailRow k="Handled" v={formatWinnipegDateTime(report.handledAt)} />
      ) : null}
      <Box mt={1.5} mb={1.5}>
        <Typography color="text.secondary" fontWeight={600} mb={0.5}>
          Note
        </Typography>
        <Typography fontWeight={600} sx={{ whiteSpace: 'pre-wrap' }}>
          {report.note.trim() || '—'}
        </Typography>
      </Box>
      <Box mb={2}>
        <Typography color="text.secondary" fontWeight={600} mb={0.75}>
          Photos
        </Typography>
        {photos.length > 0 ? (
          <PhotoGrid urls={photos} onOpen={(i) => setLightboxIndex(i)} />
        ) : (
          <Typography fontWeight={600} color="text.secondary">
            No photos
          </Typography>
        )}
      </Box>
      <Stack direction="row" flexWrap="wrap" gap={1}>
        {!report.handledAt ? (
          <Button variant="contained" onClick={onMarkHandled}>
            Mark handled
          </Button>
        ) : null}
        <Button component={RouterLink} to={`/trips/${report.bookingId}`} variant="outlined">
          Open trip
        </Button>
      </Stack>
      {lightboxUrl ? (
        <Box
          onClick={() => setLightboxIndex(null)}
          sx={{
            position: 'fixed',
            inset: 0,
            zIndex: 1400,
            bgcolor: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            p: 2,
          }}
        >
          <Box
            onClick={(e) => e.stopPropagation()}
            sx={{ maxWidth: 'min(960px, 100%)', maxHeight: '90vh', position: 'relative' }}
          >
            <Stack direction="row" justifyContent="space-between" mb={1} gap={1}>
              <Button
                variant="outlined"
                disabled={lightboxIndex === 0}
                onClick={() => setLightboxIndex((i) => (i == null ? i : Math.max(0, i - 1)))}
                sx={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
              >
                ←
              </Button>
              <Button
                variant="outlined"
                onClick={() => setLightboxIndex(null)}
                sx={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
              >
                Close
              </Button>
              <Button
                variant="outlined"
                disabled={lightboxIndex === photos.length - 1}
                onClick={() =>
                  setLightboxIndex((i) =>
                    i == null ? i : Math.min(photos.length - 1, i + 1),
                  )
                }
                sx={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
              >
                →
              </Button>
            </Stack>
            <Box
              component="img"
              src={lightboxUrl}
              alt=""
              sx={{
                display: 'block',
                maxWidth: '100%',
                maxHeight: '80vh',
                objectFit: 'contain',
                borderRadius: '12px',
              }}
            />
          </Box>
        </Box>
      ) : null}
    </Paper>
  );
}

function PhotoGrid({
  urls,
  onOpen,
}: {
  urls: string[];
  onOpen?: (index: number) => void;
}) {
  return (
    <Box
      display="grid"
      gridTemplateColumns="repeat(auto-fill, minmax(120px, 1fr))"
      gap={1}
    >
      {urls.map((url, index) => (
        <Box
          key={`${url}-${index}`}
          component="button"
          type="button"
          onClick={() => (onOpen ? onOpen(index) : window.open(url, '_blank'))}
          sx={{
            border: 0,
            p: 0,
            cursor: 'pointer',
            borderRadius: '12px',
            overflow: 'hidden',
            bgcolor: colors.page,
          }}
        >
          <Box
            component="img"
            src={url}
            alt=""
            sx={{ width: '100%', height: 120, objectFit: 'cover', display: 'block' }}
          />
        </Box>
      ))}
    </Box>
  );
}

function DetailRow({ k, v }: { k: string; v: string }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0, sm: 2 }} py={0.45}>
      <Typography sx={{ width: { sm: 120 }, color: 'text.secondary', fontWeight: 600 }}>
        {k}
      </Typography>
      <Typography fontWeight={700} sx={{ wordBreak: 'break-word' }}>
        {v}
      </Typography>
    </Stack>
  );
}

function CenteredSpinner() {
  return (
    <Box display="flex" justifyContent="center" py={4}>
      <CircularProgress size={32} />
    </Box>
  );
}

function EmptyText({ children }: { children: string }) {
  return (
    <Typography py={2} color="text.secondary" fontWeight={600}>
      {children}
    </Typography>
  );
}