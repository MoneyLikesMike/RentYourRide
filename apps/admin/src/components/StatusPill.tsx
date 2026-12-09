import { Chip } from '@mui/material';
import { colors } from '../constants/brand';

const STATUS_STYLES: Record<string, { bg: string; color: string }> = {
  completed: { bg: colors.mint, color: colors.deepTeal },
  confirmed: { bg: colors.mint, color: colors.deepTeal },
  active: { bg: colors.mint, color: colors.deepTeal },
  extended: { bg: colors.mint, color: colors.deepTeal },
  listed: { bg: colors.mint, color: colors.deepTeal },
  verified: { bg: colors.mint, color: colors.deepTeal },
  sent: { bg: colors.mint, color: colors.deepTeal },
  in_bank: { bg: colors.mint, color: colors.deepTeal },
  pending_host: { bg: colors.warningTint, color: '#9A5B12' },
  awaiting_verification: { bg: colors.warningTint, color: '#9A5B12' },
  checkout_pending: { bg: colors.warningTint, color: '#9A5B12' },
  draft: { bg: colors.warningTint, color: '#9A5B12' },
  snoozed: { bg: colors.warningTint, color: '#9A5B12' },
  scheduled: { bg: colors.warningTint, color: '#9A5B12' },
  overdue: { bg: colors.warningTint, color: '#9A5B12' },
  held: { bg: colors.warningTint, color: '#9A5B12' },
  no_account: { bg: '#EEF0F0', color: colors.textSecondary },
  in_review: { bg: colors.warningTint, color: '#9A5B12' },
  new: { bg: colors.errorTint, color: colors.error },
  handled: { bg: colors.mint, color: colors.deepTeal },
  in_progress: { bg: colors.warningTint, color: '#9A5B12' },
  awaiting_user: { bg: colors.warningTint, color: '#9A5B12' },
  resubmitted: { bg: colors.warningTint, color: '#9A5B12' },
  resubmit_required: { bg: colors.warningTint, color: '#9A5B12' },
  flagged: { bg: colors.yellow, color: colors.nightRoad },
  cancelled: { bg: '#EEF0F0', color: colors.textSecondary },
  canceled: { bg: '#EEF0F0', color: colors.textSecondary },
  unpublished: { bg: '#EEF0F0', color: colors.textSecondary },
  not_verified: { bg: '#EEF0F0', color: colors.textSecondary },
  declined: { bg: colors.errorTint, color: colors.error },
  no_show: { bg: colors.errorTint, color: colors.error },
  failed: { bg: colors.errorTint, color: colors.error },
  amount_mismatch: { bg: colors.errorTint, color: colors.error },
  expired: { bg: colors.errorTint, color: colors.error },
};

const STATUS_LABELS: Record<string, string> = {
  overdue: 'Overdue — not sent',
  held: 'Held — payouts paused',
  no_account: 'No payout account',
  in_bank: 'In bank',
  amount_mismatch: 'Amount mismatch',
};

function humanize(status: string): string {
  const key = status.toLowerCase().replace(/[\s-]+/g, '_');
  if (STATUS_LABELS[key]) return STATUS_LABELS[key];
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function StatusPill({
  status,
  label,
}: {
  status: string;
  label?: string | null;
}) {
  const key = status.toLowerCase().replace(/[\s-]+/g, '_');
  const style = STATUS_STYLES[key] ?? {
    bg: colors.mint,
    color: colors.nightRoad,
  };
  return (
    <Chip
      label={label?.trim() || humanize(status)}
      size="small"
      sx={{
        bgcolor: style.bg,
        color: style.color,
        fontWeight: 800,
        fontSize: '0.72rem',
      }}
    />
  );
}