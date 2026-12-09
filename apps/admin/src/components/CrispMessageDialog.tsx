import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import { sendCrispMessage } from '../api/crisp';
import { ApiError } from '../api/http';
import type { CrispTemplateId } from '../utils/crispTemplates';
import { crispTemplateLabel } from '../utils/crispTemplates';

export interface CrispMessageDialogProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  defaultTemplate?: CrispTemplateId;
  defaultText: string;
  memberName?: string;
  onSent?: (result: { inboxUrl: string }) => void;
  onError?: (message: string) => void;
}

export default function CrispMessageDialog({
  open,
  onClose,
  userId,
  defaultTemplate,
  defaultText,
  memberName,
  onSent,
  onError,
}: CrispMessageDialogProps) {
  const [text, setText] = useState(defaultText);

  useEffect(() => {
    if (open) setText(defaultText);
  }, [open, defaultText]);

  const send = useMutation({
    mutationFn: () =>
      sendCrispMessage(userId, {
        text: text.trim(),
        template: defaultTemplate,
      }),
    onSuccess: (result) => {
      onSent?.(result);
      onClose();
    },
    onError: (err: Error) => {
      const msg =
        err instanceof ApiError && err.message
          ? err.message
          : err.message || 'Could not send Crisp message';
      onError?.(msg);
    },
  });

  const canSend = text.trim().length > 0;

  return (
    <Dialog open={open} onClose={send.isPending ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 800 }}>
        Message in Crisp{memberName ? ` · ${memberName}` : ''}
      </DialogTitle>
      <DialogContent>
        {defaultTemplate ? (
          <Typography variant="body2" color="text.secondary" fontWeight={600} mb={1.5}>
            Template: {crispTemplateLabel(defaultTemplate)}
          </Typography>
        ) : null}
        <TextField
          label="Message"
          fullWidth
          multiline
          minRows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={send.isPending}
        />
        <Alert severity="info" sx={{ mt: 2 }}>
          This sends as an operator message in Crisp and is audited on the server.
        </Alert>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={send.isPending} variant="outlined" color="inherit">
          Cancel
        </Button>
        <Button
          onClick={() => send.mutate()}
          disabled={!canSend || send.isPending}
          variant="contained"
        >
          Send message
        </Button>
      </DialogActions>
    </Dialog>
  );
}