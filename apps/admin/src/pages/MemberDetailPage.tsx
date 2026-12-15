import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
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
  TextField,
  Typography,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { fetchMemberCrisp } from '../api/crisp';
import { recheckLicence } from '../api/licences';
import {
  addMemberNote,
  blockMember,
  deleteMember,
  fetchMember,
  fetchMemberAudit,
  fetchMemberBookings,
  fetchMemberListings,
  patchMember,
  resendVerifyEmail,
  unblockMember,
} from '../api/members';
import { fetchPayoutAccounts } from '../api/payouts';
import CrispMessageDialog from '../components/CrispMessageDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusPill from '../components/StatusPill';
import { colors } from '../constants/brand';
import {
  formatCalendarDate,
  formatMoney,
  formatMoneyDollars,
  formatWinnipegDate,
  formatWinnipegDateTime,
  tripNumberFromId,
} from '../utils/format';
import type { CrispTemplateId } from '../utils/crispTemplates';

export default function MemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState(0);
  const [noteText, setNoteText] = useState('');
  const [feePercentDraft, setFeePercentDraft] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    requireReason?: boolean;
    confirmColor?: 'primary' | 'error';
    confirmLabel?: string;
    onConfirm: (reason?: string) => void;
  } | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [toast, setToast] = useState<{ message: string; severity: 'success' | 'error' } | null>(
    null,
  );
  const [crispMessage, setCrispMessage] = useState<{
    template: CrispTemplateId;
  } | null>(null);
  const [sentCrispUrl, setSentCrispUrl] = useState<string | null>(null);

  const { data, isPending, error } = useQuery({
    queryKey: ['admin-member', id],
    queryFn: () => fetchMember(id!),
    enabled: !!id,
  });

  const tripsGuest = useQuery({
    queryKey: ['admin-member-trips', id],
    queryFn: async () => {
      const [requests, active, finished, history, canceled] = await Promise.all([
        fetchMemberBookings(id!, 'requests'),
        fetchMemberBookings(id!, 'active'),
        fetchMemberBookings(id!, 'successfullyFinished'),
        fetchMemberBookings(id!, 'history'),
        fetchMemberBookings(id!, 'canceled'),
      ]);
      const byId = new Map<string, (typeof active)[number]>();
      for (const row of [...requests, ...active, ...finished, ...history, ...canceled]) {
        byId.set(row.id, row);
      }
      return [...byId.values()];
    },
    enabled: !!id && tab === 1,
  });

  const listings = useQuery({
    queryKey: ['admin-member-listings', id],
    queryFn: () => fetchMemberListings(id!),
    enabled: !!id && tab === 2,
  });

  const audit = useQuery({
    queryKey: ['admin-member-audit', id],
    queryFn: () => fetchMemberAudit(id!),
    enabled: !!id && tab === 5,
  });

  const memberCrisp = useQuery({
    queryKey: ['admin-member-crisp', id],
    queryFn: () => fetchMemberCrisp(id!),
    enabled: !!id && tab === 0,
  });

  /** Host payout account — used to fill Stripe needs info $[x] with not-sent-yet. */
  const payoutAccount = useQuery({
    queryKey: ['admin-member-payout-account', id],
    queryFn: async () => {
      const { data: rows } = await fetchPayoutAccounts();
      return rows.find((row) => row.userId === id) ?? null;
    },
    enabled: !!id,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin-member', id] });

  const blockMut = useMutation({
    mutationFn: () => blockMember(id!),
    onSuccess: invalidate,
  });
  const unblockMut = useMutation({
    mutationFn: () => unblockMember(id!),
    onSuccess: invalidate,
  });
  const verifyMut = useMutation({
    mutationFn: () => resendVerifyEmail(id!),
  });
  const deleteMut = useMutation({
    mutationFn: () => deleteMember(id!),
    onSuccess: () => navigate('/members'),
  });
  const noteMut = useMutation({
    mutationFn: () => addMemberNote(id!, noteText.trim()),
    onSuccess: () => {
      setNoteText('');
      invalidate();
    },
  });
  const feeMut = useMutation({
    mutationFn: (hostServiceFeeRate: number | null) =>
      patchMember(id!, { hostServiceFeeRate }),
    onSuccess: () => {
      setFeePercentDraft(null);
      invalidate();
      setToast({ message: 'Host service fee updated', severity: 'success' });
    },
    onError: (err: Error) =>
      setToast({ message: err.message || 'Could not update service fee', severity: 'error' }),
  });
  const recheckMut = useMutation({
    mutationFn: () => recheckLicence(id!),
    onSuccess: () => {
      invalidate();
      qc.invalidateQueries({ queryKey: ['admin-licences'] });
      setToast({ message: 'Licence re-checked with Didit', severity: 'success' });
    },
    onError: (err: Error) =>
      setToast({ message: err.message || 'Re-check failed', severity: 'error' }),
  });

  if (isPending) {
    return (
      <Box display="flex" justifyContent="center" py={10}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !data) {
    return <Alert severity="error">{(error as Error)?.message ?? 'Member not found'}</Alert>;
  }

  const busy =
    blockMut.isPending ||
    unblockMut.isPending ||
    deleteMut.isPending ||
    verifyMut.isPending ||
    recheckMut.isPending;

  return (
    <Stack spacing={2.5}>
      <Paper sx={{ p: 2.5 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start">
          <Avatar
            src={data.avatar?.uri}
            sx={{ width: 64, height: 64, bgcolor: colors.teal, fontWeight: 800 }}
          >
            {data.fullName?.[0]}
          </Avatar>
          <Box flex={1}>
            <Typography variant="h1" sx={{ fontSize: '1.75rem' }}>
              {data.fullName}
            </Typography>
            <Typography fontWeight={600} color="text.secondary" mb={1}>
              Member since {formatWinnipegDate(data.createdAt)}
            </Typography>
            <Stack direction="row" gap={0.75} flexWrap="wrap" mb={1}>
              <Chip
                size="small"
                label={data.licenceVerificationStatus}
                sx={{ fontWeight: 800 }}
              />
              {data.isEmailVerified ? (
                <Chip size="small" label="Email verified" color="success" variant="outlined" />
              ) : null}
              {data.isTestAccount ? (
                <Chip size="small" label="Test account" sx={{ bgcolor: colors.yellow }} />
              ) : null}
              <Chip
                size="small"
                label={`Credits ${formatMoneyDollars(data.creditsBalance)}`}
                sx={{ fontWeight: 800 }}
              />
            </Stack>
          </Box>
          <Stack direction="row" flexWrap="wrap" gap={1}>
            {data.isBanned ? (
              <Button
                variant="contained"
                onClick={() =>
                  setConfirm({
                    title: 'Unblock member?',
                    description: `Allow ${data.fullName} to sign in again?`,
                    onConfirm: () => unblockMut.mutate(),
                  })
                }
              >
                Unblock
              </Button>
            ) : (
              <Button
                variant="outlined"
                color="error"
                onClick={() =>
                  setConfirm({
                    title: 'Block member?',
                    description: `Block ${data.fullName}? They will not be able to sign in.`,
                    confirmColor: 'error',
                    onConfirm: () => blockMut.mutate(),
                  })
                }
              >
                Block
              </Button>
            )}
            <Button
              variant="outlined"
              onClick={() =>
                setConfirm({
                  title: 'Resend verification email?',
                  description: `Send a new verification email to ${data.email}?`,
                  onConfirm: () => verifyMut.mutate(),
                })
              }
            >
              Resend verification email
            </Button>
            <Button variant="outlined" onClick={() => setCrispMessage({ template: 'blank' })}>
              Message in Crisp
            </Button>
            <Button
              variant="outlined"
              color="error"
              onClick={() =>
                setConfirm({
                  title: 'Delete member?',
                  description:
                    'Member must be blocked first. This permanently removes their account.',
                  requireReason: true,
                  confirmColor: 'error',
                  confirmLabel: 'Delete',
                  onConfirm: () => deleteMut.mutate(),
                })
              }
            >
              Delete
            </Button>
          </Stack>
        </Stack>
      </Paper>

      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        variant="scrollable"
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab label="Overview" sx={{ fontWeight: 800 }} />
        <Tab label="Trips" sx={{ fontWeight: 800 }} />
        <Tab label="Rides" sx={{ fontWeight: 800 }} />
        <Tab label="Credits" sx={{ fontWeight: 800 }} />
        <Tab label="Activity" sx={{ fontWeight: 800 }} />
        <Tab label="History" sx={{ fontWeight: 800 }} />
      </Tabs>

      {tab === 0 ? (
        <Box display="grid" gridTemplateColumns={{ xs: '1fr', md: '1fr 1fr' }} gap={2}>
          <Card title="Contact">
            <Kv k="Email" v={data.email} />
            <Kv k="Phone" v={data.phoneNumber || '—'} />
            <Kv
              k="Address"
              v={
                data.address
                  ? `${data.address.address}, ${data.address.city}, ${data.address.province}`
                  : '—'
              }
            />
            <Kv k="Date of birth" v={data.driverLicenseDateOfBirth || '—'} />
            <Kv
              k="Notifications"
              v={`Text ${data.isTextNotificationsTurnOn ? 'on' : 'off'} · Email ${data.isEmailNotificationsTurnOn ? 'on' : 'off'} · Push ${data.isPushNotificationsTurnOn ? 'on' : 'off'}`}
            />
            {data.referralLink ? <Kv k="Referral" v={data.referralLink} /> : null}
          </Card>
          <Card title="Live chat">
            {memberCrisp.isPending ? (
              <Box display="flex" justifyContent="center" py={2}>
                <CircularProgress size={28} />
              </Box>
            ) : memberCrisp.error ? (
              <Alert severity="error" sx={{ mb: 1 }}>
                {(memberCrisp.error as Error).message}
              </Alert>
            ) : (
              <>
                <Kv
                  k="Last chat"
                  v={
                    memberCrisp.data?.lastChatAt
                      ? formatWinnipegDateTime(memberCrisp.data.lastChatAt)
                      : memberCrisp.data?.lastChatLabel || '—'
                  }
                />
                <Kv
                  k="Conversations"
                  v={`${memberCrisp.data?.totalConversations ?? 0} total · ${memberCrisp.data?.waitingConversations ?? 0} waiting`}
                />
                {memberCrisp.data?.bedevSafety && !memberCrisp.data.isTestAccount ? (
                  <Alert severity="warning" sx={{ mt: 1, mb: 1 }}>
                    On bedev, admin Crisp messages only go to test accounts.
                  </Alert>
                ) : null}
                {sentCrispUrl ? (
                  <Alert severity="success" sx={{ mt: 1, mb: 1 }}>
                    Sent in Crisp.{' '}
                    <Button
                      href={sentCrispUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      size="small"
                      sx={{ textTransform: 'none', fontWeight: 800, p: 0, minWidth: 0 }}
                    >
                      Open conversation
                    </Button>
                  </Alert>
                ) : null}
                <Stack direction="row" flexWrap="wrap" gap={1} mt={1.5}>
                  {memberCrisp.data?.configured && memberCrisp.data.conversationUrl ? (
                    <Button
                      size="small"
                      variant="outlined"
                      href={memberCrisp.data.conversationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open in Crisp
                    </Button>
                  ) : (
                    <Button size="small" variant="outlined" disabled>
                      Open in Crisp
                    </Button>
                  )}
                  <Button
                    size="small"
                    variant="contained"
                    onClick={() => setCrispMessage({ template: 'blank' })}
                    disabled={!memberCrisp.data?.configured}
                  >
                    Message in Crisp
                  </Button>
                </Stack>
              </>
            )}
          </Card>
          <Card title="Licence">
            <Kv k="Status" v={data.licenceVerificationStatus} />
            <Kv k="Document" v={data.licenceDocumentType || '—'} />
            <Kv k="Expires" v={formatCalendarDate(data.licenceExpiresAt)} />
            <Kv k="Last update" v={formatWinnipegDateTime(data.licenceVerificationUpdatedAt)} />
            <Kv k="Decline reason" v={data.licenceDeclineReason || '—'} />
            <Stack direction="row" flexWrap="wrap" gap={1} mt={1.5}>
              {data.matiDashboardUrl ? (
                <Button
                  href={data.matiDashboardUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="small"
                  variant="outlined"
                >
                  Open in Didit
                </Button>
              ) : null}
              <Button
                size="small"
                variant="contained"
                onClick={() =>
                  setConfirm({
                    title: 'Re-check with Didit?',
                    description: `Pull the latest licence decision for ${data.fullName} and update their status.`,
                    confirmLabel: 'Re-check',
                    onConfirm: () => recheckMut.mutate(),
                  })
                }
              >
                Re-check with Didit
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setCrispMessage({ template: 'licence' })}
              >
                Message in Crisp
              </Button>
            </Stack>
          </Card>
          <Card title="Host service fee">
            <Typography color="text.secondary" fontWeight={600} mb={1.5}>
              Platform share of the daily-rate total. Leave blank for the default 25%. Saved onto new
              bookings (and their extensions) when created — changing it here does not alter trips
              already booked.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
              <TextField
                size="small"
                label="Service fee %"
                placeholder="25"
                value={
                  feePercentDraft ??
                  (data.hostServiceFeeRate == null
                    ? ''
                    : String(Math.round(Number(data.hostServiceFeeRate) * 10000) / 100))
                }
                onChange={(e) => setFeePercentDraft(e.target.value)}
                sx={{ width: { sm: 160 } }}
                inputProps={{ inputMode: 'decimal' }}
                helperText={
                  data.hostServiceFeeRate == null
                    ? 'Using default 25%'
                    : `Saved as ${(Number(data.hostServiceFeeRate) * 100).toFixed(2).replace(/\.00$/, '')}%`
                }
              />
              <Button
                variant="contained"
                disabled={feeMut.isPending}
                onClick={() => {
                  const raw = (feePercentDraft ?? '').trim();
                  if (!raw) {
                    setConfirm({
                      title: 'Reset to default 25%?',
                      description:
                        'Clear the custom host service fee so new bookings use the platform default (25%). Existing bookings keep their snapshotted rate.',
                      onConfirm: () => feeMut.mutate(null),
                    });
                    return;
                  }
                  const pct = Number(raw);
                  if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) {
                    setToast({
                      message: 'Enter a percent between 0 and 100, or leave blank for 25%',
                      severity: 'error',
                    });
                    return;
                  }
                  const rate = Math.round(pct * 100) / 10000;
                  setConfirm({
                    title: `Set host service fee to ${pct}%?`,
                    description: `New bookings for this host will keep ${100 - pct}% of the daily-rate total. Existing trips are unchanged.`,
                    onConfirm: () => feeMut.mutate(rate),
                  });
                }}
              >
                Save fee
              </Button>
            </Stack>
          </Card>
          <Box gridColumn={{ md: '1 / -1' }}>
            <Card title="Admin notes">
              <Stack spacing={1} mb={2}>
                {(data.receivedNotes ?? []).map((note) => (
                  <Paper key={note.id} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                    <Typography fontWeight={600}>{note.text}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {formatWinnipegDateTime(note.createdAt)}
                    </Typography>
                  </Paper>
                ))}
                {(data.receivedNotes ?? []).length === 0 ? (
                  <Typography color="text.secondary" fontWeight={600}>
                    No notes yet.
                  </Typography>
                ) : null}
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Add a note"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                />
                <Button
                  variant="contained"
                  disabled={!noteText.trim()}
                  onClick={() =>
                    setConfirm({
                      title: 'Save note?',
                      description: 'Add this admin note to the member profile?',
                      onConfirm: () => noteMut.mutate(),
                    })
                  }
                >
                  Save note
                </Button>
              </Stack>
            </Card>
          </Box>
        </Box>
      ) : null}

      {tab === 1 ? (
        <Card title="Trips">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Trip</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Vehicle</TableCell>
                <TableCell>Dates</TableCell>
                <TableCell align="right">Guest total</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(tripsGuest.data ?? []).map((t) => (
                <TableRow
                  key={t.id}
                  hover
                  component={Link}
                  to={`/trips/${t.id}`}
                  sx={{ textDecoration: 'none' }}
                >
                  <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                    {t.tripNumber ?? tripNumberFromId(t.id)}
                  </TableCell>
                  <TableCell sx={{ textTransform: 'capitalize' }}>{t.role ?? '—'}</TableCell>
                  <TableCell>{t.vehicleInfo}</TableCell>
                  <TableCell>
                    {formatWinnipegDate(t.requestStart)} – {formatWinnipegDate(t.requestEnd)}
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>
                    {t.guestTotalCents != null ? formatMoney(t.guestTotalCents) : '—'}
                  </TableCell>
                  <TableCell>
                    {t.status ? <StatusPill status={t.status} /> : '—'}
                  </TableCell>
                </TableRow>
              ))}
              {(tripsGuest.data ?? []).length === 0 && !tripsGuest.isPending ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Typography color="text.secondary" fontWeight={600}>
                      No trips.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {tab === 2 ? (
        <Card title="Rides">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Ride</TableCell>
                <TableCell>City</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(listings.data ?? []).map((l) => {
                const href =
                  (l as { listingUrl?: string }).listingUrl ||
                  `https://fedev.rentyourride.ca/find-your-car/${l.id}`;
                return (
                  <TableRow key={l.id} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1.25} alignItems="center">
                        {l.coverUrl ? (
                          <Box
                            component="img"
                            src={l.coverUrl}
                            alt=""
                            sx={{ width: 52, height: 36, borderRadius: 1, objectFit: 'cover' }}
                          />
                        ) : (
                          <Box
                            sx={{
                              width: 52,
                              height: 36,
                              borderRadius: 1,
                              bgcolor: colors.page,
                            }}
                          />
                        )}
                        <Box>
                          <Typography
                            component="a"
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            fontWeight={700}
                            sx={{ color: colors.teal, textDecoration: 'none' }}
                          >
                            {l.vehicleInfo ?? l.title}
                          </Typography>
                          <Stack direction="row" alignItems="center" spacing={0.25}>
                            <IconButton
                              size="small"
                              aria-label="Copy listing id"
                              onClick={() => navigator.clipboard?.writeText(l.id)}
                              sx={{ p: 0.25 }}
                            >
                              <ContentCopyIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                          </Stack>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>{l.city || '—'}</TableCell>
                    <TableCell>{l.statusLabel || l.status || '—'}</TableCell>
                  </TableRow>
                );
              })}
              {(listings.data ?? []).length === 0 && !listings.isPending ? (
                <TableRow>
                  <TableCell colSpan={3}>
                    <Typography color="text.secondary" fontWeight={600}>
                      No rides.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {tab === 3 ? (
        <Card title="Credits">
          <Typography fontWeight={800} mb={1}>
            Balance {formatMoneyDollars(data.credits.balance)}
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Date</TableCell>
                <TableCell align="right">Amount</TableCell>
                <TableCell>Reason</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.credits.rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{formatWinnipegDateTime(row.createdAt)}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>
                    {formatMoneyDollars(row.amount)}
                  </TableCell>
                  <TableCell>{row.reason}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      {tab === 4 ? (
        <Stack spacing={2}>
          <Card title="Activity">
            <Kv
              k="Last device seen"
              v={
                data.devices[0]?.lastSeen
                  ? formatWinnipegDateTime(data.devices[0].lastSeen)
                  : '—'
              }
            />
            <Typography fontWeight={800} mt={2} mb={1}>
              Devices
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Platform</TableCell>
                  <TableCell>App build</TableCell>
                  <TableCell>Last seen</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.devices.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell>{d.platform}</TableCell>
                    <TableCell>{d.appBuild ?? '—'}</TableCell>
                    <TableCell>{formatWinnipegDateTime(d.lastSeen)}</TableCell>
                  </TableRow>
                ))}
                {data.devices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3}>
                      <Typography color="text.secondary">No devices registered.</Typography>
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </Card>
        </Stack>
      ) : null}

      {tab === 5 ? (
        <Card title="History">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Admin</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(audit.data?.data ?? []).map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{formatWinnipegDateTime(row.createdAt)}</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>
                    {row.actionLabel || row.action}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{row.adminName || row.adminUserId}</TableCell>
                </TableRow>
              ))}
              {(audit.data?.data ?? []).length === 0 && !audit.isPending ? (
                <TableRow>
                  <TableCell colSpan={3}>
                    <Typography color="text.secondary" fontWeight={600}>
                      No audit events for this member yet.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </Card>
      ) : null}

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ''}
        description={confirm?.description ?? ''}
        confirmColor={confirm?.confirmColor}
        confirmLabel={confirm?.confirmLabel}
        requireReason={confirm?.requireReason}
        reason={deleteReason}
        onReasonChange={setDeleteReason}
        busy={busy}
        onClose={() => {
          setConfirm(null);
          setDeleteReason('');
        }}
        onConfirm={() => {
          confirm?.onConfirm(deleteReason);
          setConfirm(null);
          setDeleteReason('');
        }}
      />
      <CrispMessageDialog
        open={!!crispMessage}
        onClose={() => setCrispMessage(null)}
        userId={data.id}
        memberName={data.fullName}
        defaultTemplate={crispMessage?.template || 'blank'}
        templateData={{
          amountCents: payoutAccount.data?.notSentYetCents ?? null,
          linkUrl: undefined,
        }}
        bedevSafety={memberCrisp.data?.bedevSafety}
        isTestAccount={memberCrisp.data?.isTestAccount ?? data.isTestAccount}
        onSent={(result) => {
          setSentCrispUrl(result.inboxUrl);
          qc.invalidateQueries({ queryKey: ['admin-member-crisp', id] });
          qc.invalidateQueries({ queryKey: ['admin-member-audit', id] });
        }}
        onError={(message) => setToast({ message, severity: 'error' })}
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
    <Stack direction="row" spacing={2} py={0.5}>
      <Typography sx={{ width: 140, color: 'text.secondary', fontWeight: 600 }}>{k}</Typography>
      <Typography fontWeight={600}>{v}</Typography>
    </Stack>
  );
}