import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  fetchMergeCandidates,
  fetchMergePreview,
  mergeIntoExtension,
  type MergeTripRow,
} from '../api/bookings';
import { formatMoney, formatWinnipegDateTime } from '../utils/format';

function Line({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" justifyContent="space-between" gap={2}>
      <Typography color="text.secondary" fontWeight={600}>
        {label}
      </Typography>
      <Typography fontWeight={800} textAlign="right">
        {value}
      </Typography>
    </Stack>
  );
}

function range(t: MergeTripRow): string {
  return `${formatWinnipegDateTime(t.startMs)} – ${formatWinnipegDateTime(t.endMs)}`;
}

export default function MergeIntoExtensionDialog({
  bookingId,
  tripNumber,
  open,
  onClose,
  onDone,
}: {
  bookingId: string;
  tripNumber: string;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [parentId, setParentId] = useState('');

  const candidates = useQuery({
    queryKey: ['admin-merge-candidates', bookingId],
    queryFn: () => fetchMergeCandidates(bookingId),
    enabled: open,
  });
  const preview = useQuery({
    queryKey: ['admin-merge-preview', bookingId, parentId],
    queryFn: () => fetchMergePreview(bookingId, parentId),
    enabled: open && !!parentId,
    retry: false,
  });
  const run = useMutation({
    mutationFn: () => mergeIntoExtension(bookingId, parentId),
    onSuccess: () => {
      onDone();
      onClose();
    },
  });

  const p = preview.data;
  const plan = p?.plan;
  const parents = candidates.data?.parents ?? [];

  return (
    <Dialog open={open} onClose={run.isPending ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Merge {tripNumber} into an extension</DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={1}>
          <Typography color="text.secondary" fontWeight={600}>
            The guest&apos;s payment for this trip is moved onto an extension of their earlier trip. The extension
            runs from the earlier trip&apos;s end to this trip&apos;s end, and days are rounded up. Hours between the
            two trips are paid: if that adds days, the guest&apos;s saved card is charged for them. This trip is then
            cancelled and shows where it went.
          </Typography>

          {candidates.isPending ? <CircularProgress size={22} /> : null}
          {candidates.error ? <Alert severity="error">{(candidates.error as Error).message}</Alert> : null}
          {candidates.data && !candidates.data.eligibleDaily ? (
            <Alert severity="warning">
              Only a confirmed trip that has not started can be merged.
            </Alert>
          ) : null}
          {candidates.data && parents.length === 0 ? (
            <Alert severity="info">
              This guest has no other upcoming or current trip on the same ride to merge into.
            </Alert>
          ) : null}

          {parents.length > 0 ? (
            <TextField
              select
              size="small"
              label="Merge into trip"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
            >
              {parents.map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.tripNumber} · {t.status.replace(/_/g, ' ')} · {range(t)}
                </MenuItem>
              ))}
            </TextField>
          ) : null}

          {parentId && preview.isFetching ? <CircularProgress size={22} /> : null}
          {preview.error ? <Alert severity="error">{(preview.error as Error).message}</Alert> : null}

          {p && !preview.isFetching ? (
            <Stack spacing={1}>
              {p.problems.map((msg) => (
                <Alert key={msg} severity="error">
                  {msg}
                </Alert>
              ))}
              {p.warnings.map((msg) => (
                <Alert key={msg} severity="warning">
                  {msg}
                </Alert>
              ))}
              {plan ? (
                <Stack spacing={0.75}>
                  <Line label="Days added to the parent" value={`${plan.daysAdded} (→ ${plan.parentDaysAfter} total)`} />
                  <Line label="Parent now ends" value={formatWinnipegDateTime(plan.newEndMs)} />
                  <Line label="Price of the extension" value={formatMoney(plan.totalCents)} />
                  <Line label="Covered by this trip's payment" value={`${formatMoney(plan.amountCents)} (${plan.paymentIntentId})`} />
                  <Line
                    label="Extra charge to the guest"
                    value={
                      plan.extra
                        ? `${formatMoney(plan.extra.cents)} (${plan.extra.days} extra day${plan.extra.days === 1 ? '' : 's'}, ${plan.extra.gapHours} h gap)`
                        : 'None'
                    }
                  />
                  <Line label="Host earns on the whole extension" value={formatMoney(plan.hostShareCents)} />
                  {plan.extra ? (
                    <Line
                      label="Host's extra earnings (service fee applied)"
                      value={`${formatMoney(plan.extra.hostShareCents)} after ${formatMoney(plan.extra.serviceFeeCents)} fee`}
                    />
                  ) : null}
                  <Line
                    label="Host payout"
                    value={
                      plan.payout.mode === 'attach'
                        ? `Already paid (${plan.payout.transferId}), attached`
                        : plan.payout.mode === 'schedule'
                          ? 'Scheduled once, on the parent'
                          : 'None'
                    }
                  />
                </Stack>
              ) : null}
            </Stack>
          ) : null}

          {run.error ? <Alert severity="error">{(run.error as Error).message}</Alert> : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={run.isPending}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={!p?.ok || !plan || preview.isFetching || run.isPending}
          onClick={() => run.mutate()}
        >
          {run.isPending
            ? 'Merging…'
            : plan?.extra
              ? `Charge ${formatMoney(plan.extra.cents)} and merge`
              : 'Merge'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
