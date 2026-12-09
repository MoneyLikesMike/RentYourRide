import { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  Link,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import { sendCrispMessage } from '../api/crisp';
import { ApiError } from '../api/http';
import type { CrispTemplateId } from '../utils/crispTemplates';
import {
  CRISP_TEMPLATE_OPTIONS,
  crispMessageForTemplate,
  crispTextHasPlaceholders,
} from '../utils/crispTemplates';

export type CrispRecipient = { userId: string; label: string };

export interface CrispMessageDialogProps {
  open: boolean;
  onClose: () => void;
  /** Single recipient (member / licence / payouts pages). */
  userId?: string;
  /** Trip page: Guest or Host. When set, overrides userId. */
  recipients?: CrispRecipient[];
  /** Where the dialog was opened from — picks the default template. */
  defaultTemplate?: CrispTemplateId;
  /** Extra data used when switching templates. */
  templateData?: {
    tripStart?: string | number | Date | null;
    amountCents?: number | null;
    linkUrl?: string | null;
    tripNumber?: string | null;
  };
  memberName?: string;
  /** When true (bedev), Send is disabled for non-test members. */
  bedevSafety?: boolean;
  isTestAccount?: boolean;
  onSent?: (result: { inboxUrl: string; sessionId: string }) => void;
  onError?: (message: string) => void;
}

export default function CrispMessageDialog({
  open,
  onClose,
  userId,
  recipients,
  defaultTemplate = 'blank',
  templateData,
  memberName,
  bedevSafety,
  isTestAccount,
  onSent,
  onError,
}: CrispMessageDialogProps) {
  const multi = (recipients?.length ?? 0) > 1;
  const initialRecipient =
    recipients?.[0]?.userId || userId || '';
  const [recipientId, setRecipientId] = useState(initialRecipient);
  const [template, setTemplate] = useState<CrispTemplateId>(defaultTemplate);
  const [text, setText] = useState('');
  const [sentLink, setSentLink] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTemplate(defaultTemplate);
    setText(crispMessageForTemplate(defaultTemplate, templateData));
    setSentLink(null);
    setRecipientId(recipients?.[0]?.userId || userId || '');
    // Reset only when the dialog opens or the starting template changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- templateData is snapshotted at open
  }, [open, defaultTemplate]);

  const activeUserId = multi ? recipientId : userId || recipientId;
  const activeLabel =
    recipients?.find((r) => r.userId === activeUserId)?.label || memberName;

  const blockedNonTest = !!bedevSafety && isTestAccount === false;
  const hasPlaceholders = crispTextHasPlaceholders(text);
  const canSend =
    !!activeUserId &&
    text.trim().length > 0 &&
    !hasPlaceholders &&
    !blockedNonTest &&
    !sentLink;

  const helper = useMemo(() => {
    if (blockedNonTest) return 'Crisp messages from admindev only go to test accounts';
    if (hasPlaceholders) return 'Fill every [placeholder] before sending';
    return null;
  }, [blockedNonTest, hasPlaceholders]);

  const send = useMutation({
    mutationFn: () =>
      sendCrispMessage(activeUserId!, {
        text: text.trim(),
        template: template === 'blank' ? 'blank' : template,
      }),
    onSuccess: (result) => {
      setSentLink(result.inboxUrl);
      onSent?.(result);
    },
    onError: (err: Error) => {
      const msg =
        err instanceof ApiError && err.message
          ? err.message
          : err.message || 'Could not send Crisp message';
      onError?.(msg);
    },
  });

  return (
    <Dialog open={open} onClose={send.isPending ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 800 }}>
        Message in Crisp{activeLabel ? ` · ${activeLabel}` : ''}
      </DialogTitle>
      <DialogContent>
        {sentLink ? (
          <Alert severity="success" sx={{ mb: 2 }}>
            Sent in Crisp.{' '}
            <Link href={sentLink} target="_blank" rel="noopener noreferrer" fontWeight={800}>
              Open conversation
            </Link>
          </Alert>
        ) : null}
        {multi ? (
          <FormControl fullWidth size="small" sx={{ mb: 2 }} disabled={!!sentLink || send.isPending}>
            <InputLabel id="crisp-recipient-label">Send to</InputLabel>
            <Select
              labelId="crisp-recipient-label"
              label="Send to"
              value={recipientId}
              onChange={(e) => setRecipientId(e.target.value)}
            >
              {(recipients || []).map((r) => (
                <MenuItem key={r.userId} value={r.userId}>
                  {r.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        ) : null}
        <FormControl fullWidth size="small" sx={{ mb: 2 }} disabled={!!sentLink || send.isPending}>
          <InputLabel id="crisp-template-label">Template</InputLabel>
          <Select
            labelId="crisp-template-label"
            label="Template"
            value={template}
            onChange={(e) => {
              const next = e.target.value as CrispTemplateId;
              setTemplate(next);
              setText(crispMessageForTemplate(next, templateData));
            }}
          >
            {CRISP_TEMPLATE_OPTIONS.map((opt) => (
              <MenuItem key={opt.id} value={opt.id}>
                {opt.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField
          label="Message"
          fullWidth
          multiline
          minRows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={send.isPending || !!sentLink}
        />
        {helper ? (
          <Alert severity="warning" sx={{ mt: 2 }}>
            {helper}
          </Alert>
        ) : (
          <Typography variant="body2" color="text.secondary" fontWeight={600} mt={2}>
            Sends as an operator message in Crisp and is audited.
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={send.isPending} variant="outlined" color="inherit">
          {sentLink ? 'Close' : 'Cancel'}
        </Button>
        {!sentLink ? (
          <Button
            onClick={() => send.mutate()}
            disabled={!canSend || send.isPending}
            variant="contained"
          >
            Send message
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}
