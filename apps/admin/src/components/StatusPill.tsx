import { Chip } from '@mui/material';
import { colors } from '../constants/brand';

const STATUS_STYLES: Record<string, { bg: string; color: string }> = {
  completed: { bg: colors.mint, color: colors.deepTeal },
  confirmed: { bg: colors.mint, color: colors.deepTeal },
  active: { bg: colors.mint, color: colors.deepTeal },
  extended: { bg: colors.mint, color: colors.deepTeal },
  pending_host: { bg: colors.warningTint, color: '#9A5B12' },
  awaiting_verification: { bg: colors.warningTint, color: '#9A5B12' },
  checkout_pending: { bg: colors.warningTint, color: '#9A5B12' },
  cancelled: { bg: '#EEF0F0', color: colors.textSecondary },
  canceled: { bg: '#EEF0F0', color: colors.textSecondary },
  declined: { bg: colors.errorTint, color: colors.error },
  no_show: { bg: colors.errorTint, color: colors.error },
};

function humanize(status: string): string {
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function StatusPill({ status }: { status: string }) {
  const key = status.toLowerCase();
  const style = STATUS_STYLES[key] ?? {
    bg: colors.mint,
    color: colors.nightRoad,
  };
  return (
    <Chip
      label={humanize(status)}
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