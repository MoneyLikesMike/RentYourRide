import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/http';
import type { ParsedPlace } from '../../api/maps';
import { deleteAvatar, patchMe, uploadAvatar, type MeUser } from '../../api/users';
import AccountShell, { useAccount } from '../../components/account/AccountShell';
import { formatLongDate, formatMonthYear, livesIn } from '../../components/account/format';
import PlacesAutocomplete from '../../components/PlacesAutocomplete';
import { trackEvent } from '../../utils/analytics';
import { resizePhoto } from '../../utils/photoQueue';
import {
  Avatar,
  Button,
  Card,
  Dialog,
  Note,
  Pill,
  TextField,
  useToast,
} from '../../components/ui';

const ABOUT_MAX = 500;

function addressLines(me: MeUser): { line1: string; line2: string } {
  const cityLine = [me.addressCity, [me.addressProvince, me.addressPostalCode].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');
  return {
    line1: (me.addressLine || '').trim(),
    line2: cityLine.trim(),
  };
}

function PersonalBody() {
  const { me, setMe } = useAccount();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const returnTo = params.get('return') || '';
  const fileRef = useRef<HTMLInputElement | null>(null);
  const locked = !!me.licenseVerified;
  const [firstName, setFirstName] = useState(me.firstName || '');
  const [lastName, setLastName] = useState(me.lastName || '');
  const [about, setAbout] = useState(me.aboutBio || '');
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addressOpen, setAddressOpen] = useState(false);
  const [addressQuery, setAddressQuery] = useState('');
  const [place, setPlace] = useState<ParsedPlace | null>(null);
  const [addressSaving, setAddressSaving] = useState(false);

  const addr = addressLines(me);
  const cityNote = livesIn(me.addressCity, me.addressProvince);
  const dirty =
    (!locked && (firstName.trim() !== (me.firstName || '') || lastName.trim() !== (me.lastName || ''))) ||
    about !== (me.aboutBio || '');

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.show('Choose a photo.', 'error');
      return;
    }
    setPhotoBusy(true);
    try {
      const blob = await resizePhoto(file);
      const next = await uploadAvatar(new File([blob], 'avatar.jpg', { type: 'image/jpeg' }));
      setMe(next);
      trackEvent('avatar_changed');
      toast.show('Photo updated');
      if (returnTo.startsWith('/') && !returnTo.startsWith('//')) {
        navigate(returnTo);
        return;
      }
    } catch {
      toast.show('We couldn’t update your photo. Try again.', 'error');
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const onRemovePhoto = async () => {
    setPhotoBusy(true);
    try {
      const next = await deleteAvatar();
      setMe(next);
      trackEvent('avatar_removed');
      toast.show('Photo removed');
    } catch {
      toast.show('We couldn’t remove your photo. Try again.', 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const onSave = async () => {
    if (about.length > ABOUT_MAX) {
      setError(`About you can be ${ABOUT_MAX} characters.`);
      return;
    }
    const body: Parameters<typeof patchMe>[0] = {};
    const fields: string[] = [];
    if (!locked && firstName.trim() !== (me.firstName || '')) {
      body.firstName = firstName.trim();
      fields.push('firstName');
    }
    if (!locked && lastName.trim() !== (me.lastName || '')) {
      body.lastName = lastName.trim();
      fields.push('lastName');
    }
    if (about !== (me.aboutBio || '')) {
      body.aboutBio = about;
      fields.push('aboutBio');
    }
    if (!fields.length) return;
    setSaving(true);
    setError(null);
    try {
      const next = await patchMe(body);
      setMe(next);
      trackEvent('profile_updated', { fields: fields.join(',') });
      toast.show('Saved');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '';
      setError(/licen[cs]e/i.test(msg) ? 'Your name matches your driver’s licence. To change it, message us from Help.' : 'We couldn’t save those changes. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const saveAddress = async () => {
    if (!place) {
      setError('Choose an address from the list.');
      return;
    }
    setAddressSaving(true);
    setError(null);
    try {
      const next = await patchMe({
        addressLine: place.street || place.query,
        addressCity: place.city,
        addressProvince: place.region || place.regionCode || '',
        addressPostalCode: place.postalCode || '',
        addressCountry: place.country || '',
      });
      setMe(next);
      trackEvent('profile_updated', { fields: 'address' });
      toast.show('Address updated');
      setAddressOpen(false);
      setPlace(null);
      setAddressQuery('');
    } catch {
      setError('We couldn’t save that address. Try again.');
    } finally {
      setAddressSaving(false);
    }
  };

  const expiry = formatMonthYear(me.licenseExpiresAt);
  const licenceLine = [me.addressProvince, expiry ? `expires ${expiry}` : ''].filter(Boolean).join(' · ');

  return (
    <div className="acct-page">
      <div className="acct-head">
        <h1 className="acct-title">Personal info</h1>
      </div>
      {error ? <Note tone="error">{error}</Note> : null}

      <Card>
        <div className="acct-photo">
          <Avatar url={me.avatarUrl} firstName={me.firstName} lastName={me.lastName} size={88} />
          <div>
            <div className="acct-actions">
              <Button variant="secondary" size="sm" loading={photoBusy} onClick={() => fileRef.current?.click()}>
                Change photo
              </Button>
              {me.avatarUrl ? (
                <Button variant="ghost" size="sm" disabled={photoBusy} onClick={() => void onRemovePhoto()}>
                  Remove
                </Button>
              ) : null}
            </div>
            <p className="acct-muted">A clear photo of your face helps hosts and guests feel good about the trip.</p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => void onPhoto(e.target.files?.[0])}
          />
        </div>
      </Card>

      <div className="acct-fields">
        <TextField label="First name" value={firstName} disabled={locked} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" />
        <TextField label="Last name" value={lastName} disabled={locked} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" />
      </div>
      {locked ? (
        <p className="acct-muted">
          Your name matches your driver’s licence. To change it, <a href="/help">message us from Help</a>.
        </p>
      ) : null}

      <TextField
        label="About you"
        multiline
        rows={5}
        value={about}
        maxLength={ABOUT_MAX}
        onChange={(e) => setAbout(e.target.value.slice(0, ABOUT_MAX))}
        hint={`${about.length} / ${ABOUT_MAX}`}
      />

      <Card>
        <div className="acct-address">
          <div>
            <div className="acct-address__label">
              <b>Home address</b>
              <Pill tone="grey">Private</Pill>
            </div>
            {addr.line1 || addr.line2 ? (
              <p>
                {addr.line1 ? <span>{addr.line1}</span> : null}
                {addr.line2 ? <span>{addr.line2}</span> : null}
              </p>
            ) : (
              <p className="acct-muted">Add your home address.</p>
            )}
          </div>
          <Button variant="secondary" size="sm" onClick={() => setAddressOpen(true)}>
            Change
          </Button>
        </div>
        <p className="acct-muted">
          Only your city shows on your profile{cityNote ? `: “${cityNote}”` : ''}. If you host, it’s your default pickup spot.
        </p>
      </Card>

      <Card>
        <h2 className="acct-section">From your licence</h2>
        {me.licenseVerified ? (
          <dl className="acct-dl">
            <div>
              <dt>Date of birth</dt>
              <dd>{formatLongDate(me.dateOfBirth) || '—'}</dd>
            </div>
            <div>
              <dt>Licence</dt>
              <dd>{licenceLine || 'Verified'}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>Verified</dd>
            </div>
          </dl>
        ) : (
          <p className="acct-muted">
            These details show here after you <a href="/verify-licence">add your driver’s licence</a>.
          </p>
        )}
      </Card>

      <div className="acct-actions">
        <Button variant="secondary" href="/profile/public">
          See what others see
        </Button>
        <Button loading={saving} disabled={!dirty} onClick={() => void onSave()}>
          Save
        </Button>
      </div>

      <Dialog open={addressOpen} onClose={() => setAddressOpen(false)} title="Your address">
        <div className="acct-dialog">
          <p>Used as your default pickup spot if you host.</p>
          <PlacesAutocomplete
            value={addressQuery}
            onChange={(text) => {
              setAddressQuery(text);
              setPlace(null);
            }}
            onPlaceSelected={(next) => {
              setPlace(next);
              setAddressQuery(next.query || next.street || '');
            }}
            placeholder="Search for your address"
            showLabel={false}
          />
          <div className="acct-actions">
            <Button variant="secondary" onClick={() => setAddressOpen(false)}>
              Cancel
            </Button>
            <Button loading={addressSaving} onClick={() => void saveAddress()}>
              Save address
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export default function PersonalInfoPage() {
  return (
    <AccountShell title="Personal info">
      <PersonalBody />
    </AccountShell>
  );
}
