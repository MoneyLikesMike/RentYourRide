import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { replacePayoutBank } from '../../api/payouts';
import HostingShell from '../../components/hosting/HostingShell';
import { Button, Note, TextField } from '../../components/ui';

function Body() {
  const navigate = useNavigate();
  const [transitNumber, setTransit] = useState('');
  const [institutionNumber, setInstitution] = useState('');
  const [accountNumber, setAccount] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (accountNumber !== confirm) {
      setError('Account numbers don’t match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await replacePayoutBank({
        bankCountry: 'CA',
        currency: 'CAD',
        transitNumber,
        institutionNumber,
        accountNumber,
      });
      navigate('/hosting/payouts', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update bank');
      setBusy(false);
    }
  };

  return (
    <div className="acct-page">
      <h1 className="acct-title">Change bank account</h1>
      <p className="acct-muted">
        We’ll send waiting payouts again after your bank is updated.
      </p>

      {error ? (
        <Note tone="error" title="Couldn’t save">
          <p>{error}</p>
        </Note>
      ) : null}

      <form className="host-bank-form" onSubmit={(e) => void onSubmit(e)}>
        <TextField
          label="Transit number"
          value={transitNumber}
          onChange={(e) => setTransit(e.target.value)}
          inputMode="numeric"
          required
        />
        <TextField
          label="Institution number"
          value={institutionNumber}
          onChange={(e) => setInstitution(e.target.value)}
          inputMode="numeric"
          required
        />
        <TextField
          label="Account number"
          value={accountNumber}
          onChange={(e) => setAccount(e.target.value)}
          inputMode="numeric"
          required
        />
        <TextField
          label="Confirm account number"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          inputMode="numeric"
          required
        />
        <div className="acct-actions">
          <Button type="submit" loading={busy}>
            Save bank account
          </Button>
          <Button variant="secondary" href="/hosting/payouts/settings">
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function HostingPayoutBankPage() {
  return (
    <HostingShell title="Change bank">
      <Body />
    </HostingShell>
  );
}
