import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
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
import {
  createPayoutLink,
  fetchPayoutAccounts,
  fetchPayouts,
  fetchStripeEvents,
  stripeConnectAccountUrl,
} from '../api/payouts';
import type {
  AdminPayoutAccount,
  AdminPayoutRow,
  AdminPayoutStatus,
  AdminStripeEvent,
  PayoutAccountFilter,
} from '../api/types';
import CrispMessageDialog from '../components/CrispMessageDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusPill from '../components/StatusPill';
import { colors } from '../constants/brand';
import { formatActivityWhen, formatMoney, formatWinnipegDate, formatWinnipegDateTime } from '../utils/format';
const ACCOUNT_FILTERS: { key: PayoutAccountFilter | ''; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'needs_info', label: 'Needs info' },
  { key: 'past_due', label: 'Past due' },
  { key: 'disabled', label: 'Disabled' },
  { key: 'not_custom', label: 'Not custom' },
];

const PAYOUT_STATUSES: { key: AdminPayoutStatus | ''; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'failed_or_flagged', label: 'Failed + Flagged' },
  { key: 'failed', label: 'Failed' },
  { key: 'flagged', label: 'Flagged' },
  { key: 'amount_mismatch', label: 'Amount mismatch' },
  { key: 'overdue_or_held', label: 'Overdue + Held' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'held', label: 'Held' },
  { key: 'no_account', label: 'No payout account' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'sent', label: 'Sent' },
  { key: 'in_bank', label: 'In bank' },
];

const ACCOUNT_FILTER_KEYS = new Set(ACCOUNT_FILTERS.map((item) => item.key));
const PAYOUT_STATUS_KEYS = new Set(PAYOUT_STATUSES.map((item) => item.key));

function chipSx(on: boolean) {
  return {
    fontWeight: 700,
    bgcolor: on ? colors.nightRoad : colors.white,
    color: on ? '#fff' : colors.nightRoad,
  };
}

export default function PayoutsPage() {
  const [params, setParams] = useSearchParams();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const tab = params.get('tab') === 'payouts' ? 'payouts' : 'accounts';
  const rawFilter = params.get('filter') ?? '';
  const filter: PayoutAccountFilter | '' = ACCOUNT_FILTER_KEYS.has(rawFilter as PayoutAccountFilter | '')
    ? (rawFilter as PayoutAccountFilter | '')
    : '';
  const rawStatus = params.get('status') ?? '';
  const status: AdminPayoutStatus | '' = PAYOUT_STATUS_KEYS.has(rawStatus as AdminPayoutStatus | '')
    ? (rawStatus as AdminPayoutStatus | '')
    : '';

  const [page, setPage] = useState(1);
  const [take, setTake] = useState(25);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [selectedPayoutKey, setSelectedPayoutKey] = useState<string | null>(null);
  const [linkFor, setLinkFor] = useState<string | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ message: string; severity: 'success' | 'error' } | null>(
    null,
  );

  const accountsQuery = useQuery({
    queryKey: ['admin-payout-accounts', filter],
    queryFn: () => fetchPayoutAccounts(filter),
    staleTime: 60_000,
    enabled: tab === 'accounts',
  });

  const payoutQueryParams = useMemo(
    () => ({ page, take, status: status || undefined }),
    [page, take, status],
  );
  const payoutsQuery = useQuery({
    queryKey: ['admin-payouts', payoutQueryParams],
    queryFn: () => fetchPayouts(payoutQueryParams),
    enabled: tab === 'payouts',
  });

  const eventsQuery = useQuery({
    queryKey: ['admin-stripe-events'],
    queryFn: () => fetchStripeEvents(20),
    staleTime: 30_000,
  });

  const linkMut = useMutation({
    mutationFn: (userId: string) => createPayoutLink(userId),
    onSuccess: (result, userId) => {
      setLinks((current) => ({ ...current, [userId]: result.url }));
      setToast({ message: 'Setup link ready to copy', severity: 'success' });
    },
    onError: (err: Error) =>
      setToast({ message: err.message || 'Could not create the link', severity: 'error' }),
  });

  const accounts = accountsQuery.data?.data ?? [];
  const payouts = payoutsQuery.data?.data ?? [];
  const unmatchedTransfers = payoutsQuery.data?.unmatchedTransfers ?? [];
  const events = eventsQuery.data?.data ?? [];

  useEffect(() => {
    if (tab !== 'accounts' || accounts.length === 0) return;
    if (selectedAccountId && accounts.some((row) => row.userId === selectedAccountId)) return;
    const hot =
      accounts.find((row) => row.pastDue.length > 0 || row.disabledReason || row.isCustom === false) ??
      accounts[0];
    setSelectedAccountId(hot?.userId ?? null);
  }, [accounts, selectedAccountId, tab]);

  useEffect(() => {
    if (tab !== 'payouts' || payouts.length === 0) return;
    if (selectedPayoutKey && payouts.some((row) => payoutKey(row) === selectedPayoutKey)) return;
    const hot = payouts.find(
      (row) =>
        row.status === 'failed' ||
        row.status === 'flagged' ||
        row.status === 'amount_mismatch',
    );
    setSelectedPayoutKey(hot ? payoutKey(hot) : null);
  }, [payouts, selectedPayoutKey, tab]);

  const selectedAccount = accounts.find((row) => row.userId === selectedAccountId) ?? null;
  const selectedPayout = payouts.find((row) => payoutKey(row) === selectedPayoutKey) ?? null;
  const accountPage = accounts.slice((page - 1) * take, page * take);
  const linkTarget =
    accounts.find((row) => row.userId === linkFor) ??
    (selectedPayout && selectedPayout.hostId === linkFor
      ? {
          userId: selectedPayout.hostId,
          hostName: selectedPayout.hostName,
          isCustom: true as boolean | null,
          stripeUnavailable: false,
        }
      : null);

  const setTab = (next: 'accounts' | 'payouts') => {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    setParams(p);
    setPage(1);
  };

  const setFilter = (next: PayoutAccountFilter | '') => {
    const p = new URLSearchParams(params);
    p.set('tab', 'accounts');
    if (next) p.set('filter', next);
    else p.delete('filter');
    setParams(p);
    setPage(1);
  };

  const setStatus = (next: AdminPayoutStatus | '') => {
    const p = new URLSearchParams(params);
    p.set('tab', 'payouts');
    if (next) p.set('status', next);
    else p.delete('status');
    setParams(p);
    setPage(1);
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setToast({ message: 'Link copied', severity: 'success' });
    } catch {
      setToast({ message: 'Select the link and copy it', severity: 'error' });
    }
  };

  const accountIdFromEvents = (userId: string) =>
    events.find((event) => event.userId === userId && event.accountId)?.accountId ?? null;

  return (
    <Stack spacing={2}>
      <Typography variant="h1">Payouts</Typography>
      <Tabs
        value={tab}
        onChange={(_, value: 'accounts' | 'payouts') => setTab(value)}
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab value="accounts" label="Accounts" sx={{ fontWeight: 800 }} />
        <Tab value="payouts" label="Payouts" sx={{ fontWeight: 800 }} />
      </Tabs>

      {tab === 'accounts' ? (
        <Stack direction="row" flexWrap="wrap" gap={0.75}>
          {ACCOUNT_FILTERS.map((item) => (
            <Chip
              key={item.key || 'all'}
              label={item.label}
              onClick={() => setFilter(item.key)}
              variant={filter === item.key ? 'filled' : 'outlined'}
              sx={chipSx(filter === item.key)}
            />
          ))}
        </Stack>
      ) : (
        <Stack direction="row" flexWrap="wrap" gap={0.75}>
          {PAYOUT_STATUSES.map((item) => (
            <Chip
              key={item.key || 'all'}
              label={item.label}
              onClick={() => setStatus(item.key)}
              variant={status === item.key ? 'filled' : 'outlined'}
              sx={chipSx(status === item.key)}
            />
          ))}
        </Stack>
      )}

      {tab === 'accounts' && accountsQuery.error ? (
        <Alert severity="error">{(accountsQuery.error as Error).message}</Alert>
      ) : null}
      {tab === 'payouts' && payoutsQuery.error ? (
        <Alert severity="error">{(payoutsQuery.error as Error).message}</Alert>
      ) : null}

      <Paper>
        {tab === 'accounts' ? (
          phone ? (
            <Stack spacing={1.25} p={1.5}>
              {accountsQuery.isPending ? (
                <CenteredSpinner />
              ) : accountPage.length === 0 ? (
                <EmptyText>No payout accounts in this filter.</EmptyText>
              ) : (
                accountPage.map((row) => (
                  <Paper
                    key={row.userId}
                    variant="outlined"
                    sx={{
                      p: 1.5,
                      borderRadius: '16px',
                      cursor: 'pointer',
                      outline: row.userId === selectedAccountId ? `2px solid ${colors.teal}` : 'none',
                    }}
                    onClick={() => setSelectedAccountId(row.userId)}
                  >
                    <AccountSummary row={row} />
                  </Paper>
                ))
              )}
            </Stack>
          ) : (
            <TableContainer sx={{ maxHeight: 'calc(100vh - 460px)' }}>
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Host</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Payouts</TableCell>
                    <TableCell>What Stripe needs</TableCell>
                    <TableCell>Bank</TableCell>
                    <TableCell align="right">Not sent yet</TableCell>
                    <TableCell align="right">Stripe balance</TableCell>
                    <TableCell>Last payout</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {accountsQuery.isPending ? (
                    <TableRow>
                      <TableCell colSpan={8}>
                        <CenteredSpinner />
                      </TableCell>
                    </TableRow>
                  ) : accountPage.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8}>
                        <EmptyText>No payout accounts in this filter.</EmptyText>
                      </TableCell>
                    </TableRow>
                  ) : (
                    accountPage.map((row) => (
                      <TableRow
                        key={row.userId}
                        hover
                        selected={row.userId === selectedAccountId}
                        sx={{ cursor: 'pointer' }}
                        onClick={() => setSelectedAccountId(row.userId)}
                      >
                        <TableCell>
                          <RouterLink
                            to={`/members/${row.userId}`}
                            onClick={(e) => e.stopPropagation()}
                            style={{ color: colors.teal, fontWeight: 800 }}
                          >
                            {row.hostName}
                          </RouterLink>
                        </TableCell>
                        <TableCell>
                          <TypePill row={row} />
                        </TableCell>
                        <TableCell>
                          <PayoutsPill row={row} />
                        </TableCell>
                        <TableCell>{requirementSummary(row)}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{bankLabel(row)}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 800 }}>
                          {formatMoney(row.notSentYetCents ?? 0)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 800 }}>
                          {formatMoney(row.stripeBalanceCents ?? row.balanceWaitingCents)}
                        </TableCell>
                        <TableCell>{lastPayoutLabel(row)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )
        ) : phone ? (
          <Stack spacing={1.25} p={1.5}>
            {payoutsQuery.isPending ? (
              <CenteredSpinner />
            ) : payouts.length === 0 ? (
              <EmptyText>No payouts in this status.</EmptyText>
            ) : (
              payouts.map((row) => (
                <Paper
                  key={payoutKey(row)}
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    borderRadius: '16px',
                    cursor: 'pointer',
                    outline:
                      payoutKey(row) === selectedPayoutKey ? `2px solid ${colors.teal}` : 'none',
                  }}
                  onClick={() => setSelectedPayoutKey(payoutKey(row))}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography fontWeight={800}>{row.tripNumber}</Typography>
                    <Typography fontWeight={800} textAlign="right">
                      {formatMoney(row.amountCents)}
                      {row.status === 'amount_mismatch' && row.transferAmountCents != null ? (
                        <Typography
                          component="span"
                          display="block"
                          variant="caption"
                          fontWeight={800}
                          color={colors.error}
                        >
                          vs {formatMoney(row.transferAmountCents)}
                        </Typography>
                      ) : null}
                    </Typography>
                  </Stack>
                  <Typography fontWeight={700}>{row.hostName}</Typography>
                  <Stack direction="row" spacing={1} alignItems="center" mt={0.75}>
                    <StatusPill status={row.status} label={row.statusLabel} />
                    {row.partLabel && row.partLabel !== 'Trip' ? (
                      <Typography variant="caption" fontWeight={800}>
                        {row.partLabel}
                      </Typography>
                    ) : null}
                  </Stack>
                </Paper>
              ))
            )}
          </Stack>
        ) : (
          <TableContainer sx={{ maxHeight: 'calc(100vh - 460px)' }}>
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell>Host</TableCell>
                  <TableCell>Trip</TableCell>
                  <TableCell>Times</TableCell>
                  <TableCell>Transfer</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {payoutsQuery.isPending ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <CenteredSpinner />
                    </TableCell>
                  </TableRow>
                ) : payouts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <EmptyText>No payouts in this status.</EmptyText>
                    </TableCell>
                  </TableRow>
                ) : (
                  payouts.map((row) => (
                    <TableRow
                      key={payoutKey(row)}
                      hover
                      selected={payoutKey(row) === selectedPayoutKey}
                      sx={{ cursor: 'pointer' }}
                      onClick={() => setSelectedPayoutKey(payoutKey(row))}
                    >
                      <TableCell>
                        <StatusPill status={row.status} label={row.statusLabel} />
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 800 }}>
                        {formatMoney(row.amountCents)}
                        {row.status === 'amount_mismatch' && row.transferAmountCents != null ? (
                          <Typography
                            component="span"
                            display="block"
                            variant="caption"
                            fontWeight={800}
                            color={colors.error}
                          >
                            vs transfer {formatMoney(row.transferAmountCents)}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <RouterLink
                          to={`/members/${row.hostId}`}
                          onClick={(e) => e.stopPropagation()}
                          style={{ color: colors.teal, fontWeight: 800 }}
                        >
                          {row.hostName}
                        </RouterLink>
                      </TableCell>
                      <TableCell>
                        <RouterLink
                          to={`/trips/${row.tripId || row.bookingId}`}
                          onClick={(e) => e.stopPropagation()}
                          style={{ color: colors.teal, fontWeight: 800 }}
                        >
                          {row.tripNumber}
                        </RouterLink>
                        {row.partLabel && row.partLabel !== 'Trip' ? (
                          <Typography variant="caption" display="block" color="text.secondary">
                            {row.partLabel}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Times row={row} />
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.75rem' }}>
                        {row.transferId || '—'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {tab === 'accounts' && !accountsQuery.isPending ? (
          <TablePagination
            component="div"
            count={accounts.length}
            page={page - 1}
            onPageChange={(_, next) => setPage(next + 1)}
            rowsPerPage={take}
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
        {tab === 'payouts' && payoutsQuery.data?.meta ? (
          <TablePagination
            component="div"
            count={payoutsQuery.data.meta.itemCount}
            page={Math.max(0, payoutsQuery.data.meta.page - 1)}
            onPageChange={(_, next) => setPage(next + 1)}
            rowsPerPage={payoutsQuery.data.meta.take}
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

      {tab === 'payouts' && unmatchedTransfers.length > 0 ? (
        <Paper sx={{ p: 2.5 }}>
          <Typography fontWeight={800} mb={1}>
            Unmatched transfers
          </Typography>
          <Typography variant="body2" color="text.secondary" fontWeight={600} mb={1.5}>
            Every Stripe transfer that is not on a payout row — including ones with no booking id.
          </Typography>
          <Stack spacing={1.25}>
            {unmatchedTransfers.map((transfer) => (
              <Box
                key={transfer.id}
                sx={{
                  borderBottom: `1px solid ${colors.separator}`,
                  pb: 1,
                }}
              >
                <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap">
                  <Typography fontWeight={800}>{formatMoney(transfer.amountCents)}</Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {formatWinnipegDateTime(transfer.createdAt)}
                  </Typography>
                </Stack>
                <Typography
                  sx={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.75rem' }}
                >
                  {transfer.id}
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {[
                    transfer.bookingId
                      ? transfer.bookingFound && transfer.tripNumber
                        ? transfer.tripNumber
                        : 'Booking not found'
                      : 'No booking id',
                    transfer.partKind && transfer.partKind !== 'unknown'
                      ? `part: ${transfer.partKind}`
                      : null,
                    transfer.kind ? `kind: ${transfer.kind}` : null,
                    transfer.part ? `meta.part: ${transfer.part}` : null,
                    transfer.extensionId ? `extension: ${transfer.extensionId}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Typography>
                {transfer.bookingFound && transfer.bookingId ? (
                  <Typography variant="body2" fontWeight={700}>
                    <RouterLink
                      to={`/trips/${transfer.bookingId}`}
                      style={{ color: colors.teal }}
                    >
                      {transfer.tripNumber || 'Open trip'}
                    </RouterLink>
                  </Typography>
                ) : null}
                {transfer.description ? (
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    {transfer.description}
                  </Typography>
                ) : null}
              </Box>
            ))}
          </Stack>
        </Paper>
      ) : null}

      <Box display="grid" gridTemplateColumns={{ xs: '1fr', md: '1.4fr 1fr' }} gap={2}>
        {tab === 'accounts' ? (
          <AccountPanel
            account={selectedAccount}
            linkUrl={selectedAccount ? links[selectedAccount.userId] : undefined}
            onCreateLink={() => selectedAccount && setLinkFor(selectedAccount.userId)}
            onCopy={(url) => copyLink(url)}
            onNotify={(message, severity) => setToast({ message, severity })}
          />
        ) : (
          <PayoutPanel
            payout={selectedPayout}
            stripeAccountId={
              selectedPayout ? accountIdFromEvents(selectedPayout.hostId) : null
            }
            linkUrl={selectedPayout ? links[selectedPayout.hostId] : undefined}
            onCreateLink={() => selectedPayout && setLinkFor(selectedPayout.hostId)}
            onCopy={(url) => copyLink(url)}
            onNotify={(message, severity) => setToast({ message, severity })}
          />
        )}
        <EventsFeed events={events} pending={eventsQuery.isPending} error={eventsQuery.error} />
      </Box>

      <Typography variant="caption" color="text.secondary" fontWeight={600}>
        Bank and ID numbers are never shown here. Open the account in Stripe for anything deeper.
      </Typography>

      <ConfirmDialog
        open={!!linkTarget}
        title="Create a payout setup link?"
        description={
          linkTarget
            ? `Create a Stripe link for ${linkTarget.hostName}. You can copy it and send it to the host. This does not open a new account.`
            : ''
        }
        confirmLabel="Create link"
        busy={linkMut.isPending}
        onClose={() => setLinkFor(null)}
        onConfirm={() => {
          if (linkFor) linkMut.mutate(linkFor);
          setLinkFor(null);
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

function AccountSummary({ row }: { row: AdminPayoutAccount }) {
  return (
    <Stack spacing={0.5}>
      <Typography fontWeight={800}>{row.hostName}</Typography>
      <Stack direction="row" spacing={0.75} flexWrap="wrap">
        <TypePill row={row} />
        <PayoutsPill row={row} />
      </Stack>
      <Typography variant="body2" fontWeight={600}>
        {requirementSummary(row)}
      </Typography>
      <Typography variant="body2">
        {bankLabel(row)} · Not sent {formatMoney(row.notSentYetCents ?? 0)} · Stripe{' '}
        {formatMoney(row.stripeBalanceCents ?? row.balanceWaitingCents)}
      </Typography>
      <Typography variant="caption" color="text.secondary" fontWeight={700}>
        Last payout {lastPayoutLabel(row)}
      </Typography>
    </Stack>
  );
}

function AccountPanel({
  account,
  linkUrl,
  onCreateLink,
  onCopy,
  onNotify,
}: {
  account: AdminPayoutAccount | null;
  linkUrl?: string;
  onCreateLink: () => void;
  onCopy: (url: string) => void;
  onNotify: (message: string, severity: 'success' | 'error') => void;
}) {
  if (!account) {
    return (
      <Paper sx={{ p: 2.5 }}>
        <Typography fontWeight={800} mb={1}>
          Account
        </Typography>
        <Typography color="text.secondary" fontWeight={600}>
          Select a host to see what Stripe needs.
        </Typography>
      </Paper>
    );
  }
  const canLink = account.isCustom !== false && !account.stripeUnavailable;
  return (
    <Paper sx={{ p: 2.5 }}>
      <Typography fontWeight={800} mb={1.5}>
        {account.hostName}
        {account.disabledReason ? ' · payouts paused' : ''}
      </Typography>
      <DetailRow k="Type" v={account.accountType ? titleCase(account.accountType) : 'Unknown'} />
      <DetailRow k="Payouts" v={payoutsWord(account)} />
      <DetailRow k="Stripe says" v={account.disabledReason || requirementSummary(account)} />
      <DetailRow k="Currently due" v={listOrNone(account.currentlyDue)} />
      <DetailRow k="Past due" v={listOrNone(account.pastDue)} />
      <DetailRow k="Bank" v={bankLabel(account)} />
      <DetailRow k="Not sent yet" v={formatMoney(account.notSentYetCents ?? 0)} />
      <DetailRow
        k="Stripe balance"
        v={formatMoney(account.stripeBalanceCents ?? account.balanceWaitingCents)}
      />
      <DetailRow k="Last payout" v={lastPayoutLabel(account)} />
      {account.lastPayout?.failureMessage ? (
        <DetailRow k="Returned" v={account.lastPayout.failureMessage} />
      ) : null}
      {account.stripeUnavailable ? (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          Stripe details are unavailable right now.
        </Alert>
      ) : null}
      <Stack direction="row" flexWrap="wrap" gap={1} mt={2}>
        <Button variant="outlined" disabled={!canLink} onClick={onCreateLink}>
          Finish setup link
        </Button>
        <Button component={RouterLink} to={`/members/${account.userId}`} variant="outlined">
          Open host
        </Button>
        <Button
          variant="outlined"
          href={stripeConnectAccountUrl(account.accountId)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open in Stripe
        </Button>
      </Stack>
      {!canLink ? (
        <Typography variant="caption" color="text.secondary" display="block" mt={1} fontWeight={700}>
          {account.isCustom === false
            ? 'Payout links are only for Custom accounts.'
            : 'Stripe is not available for this account.'}
        </Typography>
      ) : null}
      <LinkCopy
        userId={account.userId}
        hostName={account.hostName}
        url={linkUrl}
        onCopy={onCopy}
        amountCents={account.notSentYetCents ?? account.lastPayout?.amountCents}
        preferBankTemplate={!!account.lastPayout?.failureMessage}
        onNotify={onNotify}
      />
    </Paper>
  );
}

function PayoutPanel({
  payout,
  stripeAccountId,
  linkUrl,
  onCreateLink,
  onCopy,
  onNotify,
}: {
  payout: AdminPayoutRow | null;
  stripeAccountId: string | null;
  linkUrl?: string;
  onCreateLink: () => void;
  onCopy: (url: string) => void;
  onNotify: (message: string, severity: 'success' | 'error') => void;
}) {
  if (!payout) {
    return (
      <Paper sx={{ p: 2.5 }}>
        <Typography fontWeight={800} mb={1}>
          Payout
        </Typography>
        <Typography color="text.secondary" fontWeight={600}>
          Failed, flagged, and amount-mismatch payouts open here.
        </Typography>
      </Paper>
    );
  }
  const hot =
    payout.status === 'failed' ||
    payout.status === 'flagged' ||
    payout.status === 'amount_mismatch';
  const returned = payout.amountReturnedCents ?? payout.amountReturned;
  const ourStatus =
    payout.statusLabel ||
    titleCase(String(payout.status).replace(/_/g, ' '));
  const stripeSays = stripeSaysLabel(payout);
  const transferAmt =
    payout.transferAmountCents != null && Number.isFinite(payout.transferAmountCents)
      ? Number(payout.transferAmountCents)
      : null;
  return (
    <Paper sx={{ p: 2.5 }}>
      <Typography fontWeight={800} mb={1.5}>
        {payout.hostName} · {payout.tripNumber}
      </Typography>
      <DetailRow k="Status" v={ourStatus} />
      <DetailRow k="Part" v={payout.partLabel || titleCase(String(payout.kind || 'trip'))} />
      <DetailRow k="Amount" v={formatMoney(payout.amountCents)} />
      {payout.status === 'amount_mismatch' && transferAmt != null ? (
        <DetailRow k="Transfer amount" v={formatMoney(transferAmt)} />
      ) : null}
      {stripeSays ? <DetailRow k="Stripe says" v={stripeSays} /> : null}
      <DetailRow k="Since" v={sinceLabel(payout)} />
      {hot && (payout.nextRetry || payout.nextRetryAt) ? (
        <DetailRow k="Next retry" v={nextRetryLabel(payout)} />
      ) : null}
      {returned != null ? <DetailRow k="Amount returned" v={formatMoney(returned)} /> : null}
      <DetailRow k="Transfer" v={payout.transferId || '—'} />
      <Stack direction="row" flexWrap="wrap" gap={1} mt={2}>
        <Button variant="outlined" onClick={onCreateLink}>
          Finish setup link
        </Button>
        <Button component={RouterLink} to={`/members/${payout.hostId}`} variant="outlined">
          Open host
        </Button>
        <Button component={RouterLink} to={`/trips/${payout.tripId || payout.bookingId}`} variant="outlined">
          Open trip
        </Button>
        {stripeAccountId ? (
          <Button
            variant="outlined"
            href={stripeConnectAccountUrl(stripeAccountId)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open in Stripe
          </Button>
        ) : null}
      </Stack>
      <LinkCopy
        userId={payout.hostId}
        hostName={payout.hostName}
        url={linkUrl}
        onCopy={onCopy}
        amountCents={payout.amountCents}
        preferBankTemplate={returned != null || !!payout.failureReason}
        onNotify={onNotify}
      />
    </Paper>
  );
}

function LinkCopy({
  userId,
  hostName,
  url,
  onCopy,
  amountCents,
  preferBankTemplate,
  onNotify,
}: {
  userId: string;
  hostName: string;
  url?: string;
  onCopy: (url: string) => void;
  amountCents?: number | null;
  preferBankTemplate?: boolean;
  onNotify: (message: string, severity: 'success' | 'error') => void;
}) {
  const [crispOpen, setCrispOpen] = useState(false);
  const template = preferBankTemplate ? 'bank' : 'stripe';
  return (
    <>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} mt={1.5} alignItems={{ sm: 'center' }}>
        <Button variant="contained" onClick={() => setCrispOpen(true)} sx={{ flexShrink: 0 }}>
          Send in Crisp
        </Button>
        {url ? (
          <>
            <TextField size="small" fullWidth value={url} InputProps={{ readOnly: true }} />
            <Button variant="outlined" onClick={() => onCopy(url)} sx={{ flexShrink: 0 }}>
              Copy
            </Button>
          </>
        ) : (
          <Typography variant="body2" color="text.secondary" fontWeight={600}>
            Create a setup link to include in the message.
          </Typography>
        )}
      </Stack>
      <CrispMessageDialog
        open={crispOpen}
        onClose={() => setCrispOpen(false)}
        userId={userId}
        memberName={hostName}
        defaultTemplate={template}
        templateData={{ amountCents, linkUrl: url }}
        onSent={() => onNotify('Sent in Crisp', 'success')}
        onError={(message) => onNotify(message, 'error')}
      />
    </>
  );
}

function EventsFeed({
  events,
  pending,
  error,
}: {
  events: AdminStripeEvent[];
  pending: boolean;
  error: unknown;
}) {
  return (
    <Paper sx={{ p: 2.5 }}>
      <Typography fontWeight={800} mb={1.5}>
        Recent Stripe events
      </Typography>
      {error ? <Alert severity="error">{(error as Error).message}</Alert> : null}
      {pending ? (
        <CenteredSpinner />
      ) : events.length === 0 ? (
        <Typography color="text.secondary" fontWeight={600}>
          No Stripe events yet.
        </Typography>
      ) : (
        <Stack divider={<Box sx={{ borderBottom: `1px solid ${colors.separator}` }} />}>
          {events.map((event) => (
            <Stack key={event.id} direction="row" spacing={1.5} py={1} alignItems="flex-start">
              <Typography
                variant="caption"
                color="text.secondary"
                fontWeight={700}
                sx={{ width: 108, flexShrink: 0 }}
              >
                {formatActivityWhen(event.createdAt)}
              </Typography>
              <Box>
                <Typography fontWeight={700}>
                  {event.label || eventLabel(event.type)}
                  {event.hostName ? ` · ${event.hostName}` : ''}
                  {event.amountCents != null ? ` · ${formatMoney(event.amountCents)}` : ''}
                </Typography>
              </Box>
            </Stack>
          ))}
        </Stack>
      )}
    </Paper>
  );
}

function TypePill({ row }: { row: AdminPayoutAccount }) {
  const custom = row.isCustom === true;
  const unknown = row.isCustom == null;
  const label = row.accountType ? titleCase(row.accountType) : 'Unknown';
  return (
    <Chip
      size="small"
      label={label}
      sx={{
        fontWeight: 800,
        bgcolor: unknown ? '#EEF0F0' : custom ? colors.mint : colors.errorTint,
        color: unknown ? colors.textSecondary : custom ? colors.deepTeal : colors.error,
      }}
    />
  );
}

function PayoutsPill({ row }: { row: AdminPayoutAccount }) {
  const label = payoutsWord(row);
  const bad = label === 'Paused' || label === 'Unavailable';
  const warn = label === 'Info due';
  return (
    <Chip
      size="small"
      label={label}
      sx={{
        fontWeight: 800,
        bgcolor: bad ? colors.errorTint : warn ? colors.warningTint : colors.mint,
        color: bad ? colors.error : warn ? '#9A5B12' : colors.deepTeal,
      }}
    />
  );
}

function Times({ row }: { row: AdminPayoutRow }) {
  return (
    <Box>
      <Typography variant="body2" fontWeight={700}>
        {row.scheduledAt ? `Scheduled ${formatWinnipegDateTime(row.scheduledAt)}` : '—'}
      </Typography>
      {row.sentAt ? (
        <Typography variant="caption" color="text.secondary">
          Sent {formatWinnipegDateTime(row.sentAt)}
        </Typography>
      ) : null}
    </Box>
  );
}

function DetailRow({ k, v }: { k: string; v: string }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0, sm: 2 }} py={0.45}>
      <Typography sx={{ width: { sm: 130 }, color: 'text.secondary', fontWeight: 600 }}>{k}</Typography>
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

function payoutKey(row: AdminPayoutRow): string {
  return `${row.kind ?? 'trip'}:${row.id}`;
}

function titleCase(value: string): string {
  return value.replace(/\b\w/g, (char) => char.toUpperCase());
}

function plainText(value: string): string {
  return /\d{4,}/.test(value) ? 'Stripe needs more information' : value;
}

function listOrNone(rows: string[]): string {
  const labels = rows.map(plainText).filter(Boolean);
  return labels.length ? labels.join(' · ') : 'None';
}

function requirementSummary(row: AdminPayoutAccount): string {
  const past = row.pastDue.map(plainText);
  const due = row.currentlyDue.map(plainText).filter((label) => !past.includes(label));
  const parts = [...past.map((label) => `Past due: ${label}`), ...due];
  if (!parts.length && row.disabledReason) return row.disabledReason;
  return parts.length ? parts.join(' · ') : 'None';
}

function payoutsWord(row: AdminPayoutAccount): string {
  if (row.stripeUnavailable) return 'Unavailable';
  if (row.disabledReason) return 'Paused';
  if (row.pastDue.length || row.currentlyDue.length) return 'Info due';
  return row.payoutsEnabled ? 'Enabled' : 'Paused';
}

function bankLabel(row: AdminPayoutAccount): string {
  const digits = (row.bankLast4 ?? '').replace(/\D/g, '').slice(-4);
  const tail = digits ? `····${digits}` : '';
  if (row.bankName && tail) return `${row.bankName} ${tail}`;
  if (tail) return tail;
  return row.bankName || '—';
}

function lastPayoutLabel(row: AdminPayoutAccount): string {
  const last = row.lastPayout;
  if (!last) return '—';
  return `${formatWinnipegDate(last.createdAt)} · ${formatMoney(last.amountCents)}`;
}

function sinceLabel(row: AdminPayoutRow): string {
  const when = row.sentAt || row.scheduledAt;
  return when ? formatWinnipegDateTime(when) : '—';
}

/** Stripe's own failure words (+ when). Our status line stays under Status. */
function stripeSaysLabel(row: AdminPayoutRow): string | null {
  const reason = (row.failureReason || '').trim();
  if (!reason) return null;
  const when = row.failureAt ? formatWinnipegDateTime(row.failureAt) : null;
  if (when && when !== '—') return `${reason} · ${when}`;
  return reason;
}

function nextRetryLabel(row: AdminPayoutRow): string {
  const value = row.nextRetry || row.nextRetryAt;
  if (!value) return '—';
  const formatted = formatWinnipegDateTime(value);
  return formatted === '—' ? value : formatted;
}

function eventLabel(type: string): string {
  const known: Record<string, string> = {
    'payout.created': 'Bank payout created',
    'payout.paid': 'Bank payout paid',
    'payout.failed': 'Bank payout failed',
    'payout.canceled': 'Bank payout canceled',
    'payout.updated': 'Bank payout updated',
    'transfer.created': 'Transfer sent',
    'transfer.updated': 'Transfer sent',
    'transfer.reversed': 'Transfer reversed',
    'account.updated': 'Account updated',
  };
  return known[type] ?? titleCase(type.replace(/[._]/g, ' '));
}
