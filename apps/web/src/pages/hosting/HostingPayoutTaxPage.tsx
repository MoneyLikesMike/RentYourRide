import { useState } from 'react';
import { savePayoutGst, submitPayoutSin } from '../../api/payouts';
import HostingShell from '../../components/hosting/HostingShell';
import { Button, Note, TextField } from '../../components/ui';

function Body() {
  const [sin, setSin] = useState('');
  const [gst, setGst] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const saveSin = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await submitPayoutSin(sin.replace(/\D/g, ''));
      setSin('');
      setDone('Tax number sent to Stripe.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save tax number');
    } finally {
      setBusy(false);
    }
  };

  const saveGst = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await savePayoutGst(gst.trim());
      setDone('GST/HST number saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save GST/HST');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="acct-page">
      <h1 className="acct-title">Tax number</h1>
      <p className="acct-muted">
        SIN or business number — sent to Stripe for CRA reporting. We never keep it in the browser.
      </p>

      {error ? (
        <Note tone="error" title="Couldn’t save">
          <p>{error}</p>
        </Note>
      ) : null}
      {done ? (
        <Note title="Saved">
          <p>{done}</p>
        </Note>
      ) : null}

      <TextField
        label="SIN or business number"
        value={sin}
        onChange={(e) => setSin(e.target.value)}
        autoComplete="off"
      />
      <div className="acct-actions">
        <Button loading={busy} onClick={() => void saveSin()}>
          Save tax number
        </Button>
      </div>

      <h2 className="host-payouts__section-title" style={{ marginTop: 28 }}>
        GST/HST (optional)
      </h2>
      <TextField
        label="GST/HST number"
        value={gst}
        onChange={(e) => setGst(e.target.value)}
        autoComplete="off"
      />
      <div className="acct-actions">
        <Button variant="secondary" loading={busy} onClick={() => void saveGst()}>
          Save GST/HST
        </Button>
        <Button variant="link" href="/hosting/payouts/settings">
          Back to settings
        </Button>
      </div>
    </div>
  );
}

export default function HostingPayoutTaxPage() {
  return (
    <HostingShell title="Tax number">
      <Body />
    </HostingShell>
  );
}
