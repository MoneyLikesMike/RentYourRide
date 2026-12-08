import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createSavedReply,
  deleteSavedReply,
  getHostMessagingSettings,
  putHostMessagingSettings,
  updateSavedReply,
  type SavedReply,
} from '../../api/messaging';
import HostingShell from '../../components/hosting/HostingShell';
import {
  Button,
  Dialog,
  Note,
  Skeleton,
  TextField,
  Toggle,
} from '../../components/ui';
import {
  AUTO_MESSAGE_TOKENS,
  AUTO_MESSAGE_TRIGGERS,
  changedAutoMessages,
  normalizeAutoMessages,
  type AutoMessageKind,
  type AutoMessageRow,
} from '../../utils/autoMessages';

function insertToken(text: string, token: string, caret = text.length): string {
  return `${text.slice(0, caret)}${token}${text.slice(caret)}`;
}

function Body() {
  const [baseline, setBaseline] = useState<Record<AutoMessageKind, AutoMessageRow> | null>(null);
  const [auto, setAuto] = useState<Record<AutoMessageKind, AutoMessageRow> | null>(null);
  const [replies, setReplies] = useState<SavedReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftText, setDraftText] = useState('');
  const [edit, setEdit] = useState<SavedReply | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editText, setEditText] = useState('');
  const [busyReply, setBusyReply] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getHostMessagingSettings();
      const normalized = normalizeAutoMessages(data?.autoMessages);
      setBaseline(normalized);
      setAuto(normalized);
      setReplies(Array.isArray(data?.savedReplies) ? data.savedReplies : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load automatic messages');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirtyPatch = useMemo(() => {
    if (!baseline || !auto) return null;
    return changedAutoMessages(baseline, auto);
  }, [baseline, auto]);

  const updateKind = (kind: AutoMessageKind, patch: Partial<AutoMessageRow>) => {
    setAuto((prev) => {
      if (!prev) return prev;
      return { ...prev, [kind]: { ...prev[kind], ...patch } };
    });
    setNotice(null);
  };

  const save = async () => {
    if (!baseline || !auto) return;
    const patch = changedAutoMessages(baseline, auto);
    if (!patch) {
      setNotice('Nothing to save.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const data = await putHostMessagingSettings(patch);
      const normalized = normalizeAutoMessages(data?.autoMessages);
      setBaseline(normalized);
      setAuto(normalized);
      if (Array.isArray(data?.savedReplies)) setReplies(data.savedReplies);
      setNotice('Saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const addReply = async () => {
    if (!draftTitle.trim() || !draftText.trim()) return;
    setBusyReply('new');
    setError(null);
    try {
      const data = await createSavedReply({
        title: draftTitle.trim(),
        text: draftText.trim(),
      });
      setReplies(Array.isArray(data?.savedReplies) ? data.savedReplies : []);
      setDraftTitle('');
      setDraftText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add reply');
    } finally {
      setBusyReply('');
    }
  };

  const saveEdit = async () => {
    if (!edit) return;
    setBusyReply(edit.id);
    setError(null);
    try {
      const data = await updateSavedReply(edit.id, {
        title: editTitle.trim(),
        text: editText.trim(),
      });
      setReplies(Array.isArray(data?.savedReplies) ? data.savedReplies : []);
      setEdit(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update reply');
    } finally {
      setBusyReply('');
    }
  };

  const removeReply = async (id: string) => {
    setBusyReply(id);
    setError(null);
    try {
      const data = await deleteSavedReply(id);
      setReplies(Array.isArray(data?.savedReplies) ? data.savedReplies : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete reply');
    } finally {
      setBusyReply('');
    }
  };

  if (loading || !auto) {
    return (
      <div className="acct-page" aria-busy="true">
        <Skeleton height={36} width="45%" />
        <Skeleton height={220} />
      </div>
    );
  }

  return (
    <div className="acct-page host-auto">
      <h1 className="acct-title">Automatic messages</h1>
      <p className="acct-muted">
        Sent from you, in each guest’s conversation, for every ride. The highlighted parts fill in for
        each trip.
      </p>

      <div className="host-auto__tokens" aria-label="Fill-in tokens">
        {AUTO_MESSAGE_TOKENS.map((token) => (
          <span key={token} className="host-auto__token">
            {token.replace(/[{}]/g, '')}
          </span>
        ))}
      </div>

      {error ? (
        <Note tone="error" title="Couldn’t save">
          <p>{error}</p>
        </Note>
      ) : null}
      {notice ? (
        <Note title={notice === 'Saved.' ? 'Saved' : 'No changes'}>
          <p>{notice}</p>
        </Note>
      ) : null}

      <div className="host-auto__list">
        {AUTO_MESSAGE_TRIGGERS.map((trigger) => {
          const row = auto[trigger.kind];
          return (
            <section key={trigger.kind} className="host-auto__card">
              <div className="host-auto__card-head">
                <div>
                  <b className="host-auto__card-title">{trigger.title}</b>
                  <div className="acct-muted">{trigger.timing}</div>
                </div>
                <Toggle
                  checked={!!row.enabled}
                  label={trigger.title}
                  onChange={(checked) => updateKind(trigger.kind, { enabled: checked })}
                />
              </div>
              <label className="host-auto__label">
                Message
                <textarea
                  className="host-auto__textarea"
                  rows={3}
                  value={row.text}
                  onChange={(e) => updateKind(trigger.kind, { text: e.target.value })}
                />
              </label>
              <div className="host-auto__chips">
                {AUTO_MESSAGE_TOKENS.map((token) => (
                  <button
                    key={token}
                    type="button"
                    className="host-auto__chip"
                    onClick={() =>
                      updateKind(trigger.kind, {
                        text: insertToken(row.text, token),
                      })
                    }
                  >
                    {token.replace(/[{}]/g, '')}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <div className="acct-actions host-auto__save">
        <Button loading={saving} disabled={!dirtyPatch} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>

      <h2 className="host-payouts__section-title" style={{ marginTop: 28 }}>
        Saved replies
      </h2>
      <p className="acct-muted">Shortcuts you can send from a trip chat.</p>

      <div className="host-auto__list">
        {replies.map((reply) => (
          <section key={reply.id} className="host-auto__card">
            <div className="host-auto__card-head">
              <b className="host-auto__card-title">{reply.title}</b>
              <div className="host-auto__reply-actions">
                <Button
                  variant="link"
                  onClick={() => {
                    setEdit(reply);
                    setEditTitle(reply.title);
                    setEditText(reply.text);
                  }}
                >
                  Edit
                </Button>
                <Button
                  variant="link"
                  loading={busyReply === reply.id}
                  onClick={() => void removeReply(reply.id)}
                >
                  Delete
                </Button>
              </div>
            </div>
            <p className="acct-muted">{reply.text}</p>
          </section>
        ))}
      </div>

      <div className="host-auto__new">
        <TextField label="Title" value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} />
        <label className="host-auto__label">
          Reply
          <textarea
            className="host-auto__textarea"
            rows={3}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
          />
        </label>
        <Button loading={busyReply === 'new'} onClick={() => void addReply()}>
          Add saved reply
        </Button>
      </div>

      <Dialog
        open={!!edit}
        onClose={() => setEdit(null)}
        title="Edit saved reply"
      >
        <div className="host-auto__new">
          <TextField label="Title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          <label className="host-auto__label">
            Reply
            <textarea
              className="host-auto__textarea"
              rows={4}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
            />
          </label>
          <Button loading={!!edit && busyReply === edit.id} onClick={() => void saveEdit()}>
            Save reply
          </Button>
          <Button variant="secondary" onClick={() => setEdit(null)}>
            Cancel
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function HostingMessagesPage() {
  return (
    <HostingShell title="Automatic messages">
      <Body />
    </HostingShell>
  );
}
