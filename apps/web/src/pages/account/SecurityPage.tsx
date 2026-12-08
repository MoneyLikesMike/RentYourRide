import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/http';
import {
  deleteMyAccount,
  finishPhoneVerification,
  getDeletionEligibility,
  linkApple,
  linkGoogle,
  patchPassword,
  setPassword,
  startEmailChange,
  startPhoneVerification,
  type AccountDeletionEligibility,
  type MeUser,
} from '../../api/users';
import AccountShell, { useAccount } from '../../components/account/AccountShell';
import { changedAgo, formatMonthYear, moneyAmount, formatMoney } from '../../components/account/format';
import LogoutDialog from '../../components/account/LogoutDialog';
import PhoneCountrySelect, { detectCountryFromE164, nationalFromE164 } from '../../components/PhoneCountrySelect';
import { OTP_ALLOWED_COUNTRY_CODES } from '../../data/otpAllowedCountries';
import { isAppleSignInCancellation, signInWithAppleWeb } from '../../auth/appleSignIn';
import { isGoogleSignInCancellation, signInWithGoogleWeb } from '../../auth/googleSignIn';
import { useAuth } from '../../auth/AuthContext';
import { validateEmail } from '../../auth/validation';
import { trackEvent } from '../../utils/analytics';
import {
  formatNationalPhone,
  formatPhoneForDisplay,
  placeholderForCountry,
  toE164,
} from '../../utils/phoneFormat';
import {
  AppleLogoIcon,
  Button,
  CheckIcon,
  CodeInput,
  Dialog,
  GoogleLogoIcon,
  ListGroup,
  ListRow,
  Note,
  TextField,
  useToast,
} from '../../components/ui';

function signInPhrase(me: MeUser): string {
  const parts = [me.appleConnected ? 'Apple' : '', me.googleConnected ? 'Google' : ''].filter(Boolean);
  if (parts.length === 1) return `You sign in with ${parts[0]}, so there’s no password`;
  if (parts.length > 1) return `You sign in with ${parts.join(' or ')}, so there’s no password`;
  return 'There’s no password on this account yet';
}

function alreadyUsed(err: unknown): boolean {
  const msg = err instanceof ApiError ? err.message : '';
  return /already used|someone else|another account/i.test(msg);
}

function SecurityBody() {
  const { me, setMe, reload } = useAccount();
  const { signOut } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [emailOpen, setEmailOpen] = useState(false);
  const [emailStep, setEmailStep] = useState<'edit' | 'sent'>('edit');
  const [newEmail, setNewEmail] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);

  const detected = detectCountryFromE164(me.phone);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneStep, setPhoneStep] = useState<'number' | 'code' | 'verified'>('number');
  const [countryCode, setCountryCode] = useState(detected.cca2);
  const [callingCode, setCallingCode] = useState(detected.callingCode);
  const [national, setNational] = useState(nationalFromE164(me.phone, detected.cca2));
  const [code, setCode] = useState('');
  const [codeWrong, setCodeWrong] = useState(false);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [sentTo, setSentTo] = useState('');

  const [passOpen, setPassOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passBusy, setPassBusy] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [addPassword, setAddPassword] = useState('');
  const [reauth, setReauth] = useState<{ googleIdToken?: string; appleIdentityToken?: string }>({});
  const [addBusy, setAddBusy] = useState(false);

  const [connectBusy, setConnectBusy] = useState<'google' | 'apple' | null>(null);
  const [connectedFlash, setConnectedFlash] = useState<'Google' | 'Apple' | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [eligibility, setEligibility] = useState<AccountDeletionEligibility | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    if (!deleteOpen) return;
    let cancelled = false;
    setEligibility(null);
    void getDeletionEligibility()
      .then((row) => {
        if (!cancelled) setEligibility(row);
      })
      .catch(() => {
        if (!cancelled) setError('We couldn’t check whether this account can be deleted. Try again.');
      });
    return () => {
      cancelled = true;
    };
  }, [deleteOpen]);

  const phoneShown = me.phone ? formatPhoneForDisplay(me.phone) : '';
  const longEnough = newPassword.length >= 8;
  const different = newPassword.length > 0 && newPassword !== currentPassword;
  const addLongEnough = addPassword.length >= 8;

  const sendEmail = async () => {
    const next = newEmail.trim();
    const emailErr = validateEmail(next, { rejectTypos: true });
    if (emailErr) {
      setError(emailErr);
      return;
    }
    setEmailBusy(true);
    setError(null);
    try {
      await startEmailChange(next);
      trackEvent('email_change_started');
      setEmailStep('sent');
    } catch {
      setError('We couldn’t send that link. Check the address and try again.');
    } finally {
      setEmailBusy(false);
    }
  };

  const sendPhone = async (channel: 'sms' | 'call') => {
    const e164 = toE164(national, countryCode, callingCode);
    if (!e164) {
      setError('Enter a mobile number.');
      return;
    }
    setPhoneBusy(true);
    setError(null);
    setCodeWrong(false);
    try {
      await startPhoneVerification(e164, channel);
      setSentTo(formatPhoneForDisplay(e164, countryCode));
      setCode('');
      setPhoneStep('code');
    } catch {
      setError(channel === 'call' ? 'We couldn’t call that number. Try a text instead.' : 'We couldn’t text that number. Check it and try again.');
    } finally {
      setPhoneBusy(false);
    }
  };

  const confirmPhone = async (value = code) => {
    if (value.length < 6) return;
    setPhoneBusy(true);
    setError(null);
    try {
      await finishPhoneVerification(value);
      trackEvent('phone_changed');
      await reload();
      setPhoneStep('verified');
    } catch {
      setCodeWrong(true);
      setCode('');
    } finally {
      setPhoneBusy(false);
    }
  };

  const savePassword = async () => {
    if (!longEnough || !different || !currentPassword) return;
    setPassBusy(true);
    setError(null);
    try {
      await patchPassword({ currentPassword, newPassword });
      trackEvent('password_changed');
      setPassOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      await reload();
      toast.show('Password changed');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '';
      setError(/current password/i.test(msg) ? 'That current password didn’t match.' : 'We couldn’t change your password. Try again.');
    } finally {
      setPassBusy(false);
    }
  };

  const beginAdd = async (provider: 'google' | 'apple') => {
    setError(null);
    try {
      if (provider === 'google') {
        const google = await signInWithGoogleWeb();
        setReauth({ googleIdToken: google.idToken });
      } else {
        const apple = await signInWithAppleWeb();
        setReauth({ appleIdentityToken: apple.identityToken });
      }
      setAddOpen(true);
    } catch (err) {
      if (isGoogleSignInCancellation(err) || isAppleSignInCancellation(err)) return;
      setError('Sign in again to add a password.');
    }
  };

  const saveAddedPassword = async () => {
    if (!addLongEnough) return;
    setAddBusy(true);
    setError(null);
    try {
      const next = await setPassword({ newPassword: addPassword, ...reauth });
      setMe(next);
      trackEvent('password_added');
      setAddOpen(false);
      setAddPassword('');
      setReauth({});
      toast.show('Password saved');
    } catch {
      setError('Sign in again to add a password.');
      setReauth({});
    } finally {
      setAddBusy(false);
    }
  };

  const connect = async (provider: 'google' | 'apple') => {
    setConnectBusy(provider);
    setError(null);
    try {
      const next = provider === 'google'
        ? await linkGoogle((await signInWithGoogleWeb()).idToken)
        : await linkApple((await signInWithAppleWeb()).identityToken);
      setMe(next);
      trackEvent('signin_connected', { provider });
      setConnectedFlash(provider === 'google' ? 'Google' : 'Apple');
    } catch (err) {
      if (isGoogleSignInCancellation(err) || isAppleSignInCancellation(err)) return;
      if (alreadyUsed(err)) {
        setError(`That ${provider === 'google' ? 'Google' : 'Apple'} account is already used by someone else.`);
      } else {
        setError(`We couldn’t connect ${provider === 'google' ? 'Google' : 'Apple'}. Try again.`);
      }
    } finally {
      setConnectBusy(null);
    }
  };

  const runDelete = async (creds: { password?: string; googleIdToken?: string; appleIdentityToken?: string }) => {
    setDeleteBusy(true);
    setError(null);
    try {
      await deleteMyAccount(creds);
      trackEvent('account_deleted');
      signOut();
      toast.show('Your account is closed. Sign in within 30 days if you change your mind.');
      navigate('/');
    } catch {
      setError('We couldn’t delete this account. Sign in again and try once more.');
    } finally {
      setDeleteBusy(false);
    }
  };

  const balance = moneyAmount(me.creditsBalance);
  const blockedTrip = eligibility?.blockers.some((b) => b.code === 'ACTIVE_TRIPS');
  const blockedBalance = eligibility?.blockers.some((b) => b.code === 'OUTSTANDING_BALANCE');
  const licenceExpiry = formatMonthYear(me.licenseExpiresAt);

  return (
    <div className="acct-page">
      <h1 className="acct-title">Login and security</h1>
      {error ? <Note tone="error">{error}</Note> : null}

      <section>
        <h2 className="acct-section">Sign-in details</h2>
        <ListGroup>
          <ListRow
            title="Email"
            sub={me.emailVerified ? `${me.email} · verified` : me.email}
            right={<Button variant="secondary" size="sm" onClick={() => { setEmailStep('edit'); setNewEmail(''); setEmailOpen(true); }}>Change</Button>}
          />
          <ListRow
            title="Phone"
            sub={phoneShown ? `${phoneShown}${me.phoneVerified ? ' · verified' : ''}` : 'Add a mobile number'}
            right={<Button variant="secondary" size="sm" onClick={() => { setPhoneStep('number'); setCodeWrong(false); setPhoneOpen(true); }}>Change</Button>}
          />
          <ListRow
            title="Password"
            sub={me.hasPassword ? (changedAgo(me.passwordChangedAt) || 'Password set') : signInPhrase(me)}
            right={
              me.hasPassword ? (
                <Button variant="secondary" size="sm" onClick={() => { setCurrentPassword(''); setNewPassword(''); setPassOpen(true); }}>Change</Button>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => void beginAdd(me.appleConnected && !me.googleConnected ? 'apple' : 'google')}>Add one</Button>
              )
            }
          />
        </ListGroup>
      </section>

      <section>
        <h2 className="acct-section">Connected sign-ins</h2>
        <ListGroup>
          <ListRow
            title="Apple"
            sub={me.appleConnected ? 'Used to sign in' : 'Not connected'}
            icon={<AppleLogoIcon size={18} />}
            right={me.appleConnected ? <span className="acct-connected">Connected</span> : (
              <Button variant="secondary" size="sm" loading={connectBusy === 'apple'} onClick={() => void connect('apple')}>Connect</Button>
            )}
          />
          <ListRow
            title="Google"
            sub={me.googleConnected ? 'Used to sign in' : 'Not connected'}
            icon={<GoogleLogoIcon size={18} />}
            right={me.googleConnected ? <span className="acct-connected">Connected</span> : (
              <Button variant="secondary" size="sm" loading={connectBusy === 'google'} onClick={() => void connect('google')}>Connect</Button>
            )}
          />
        </ListGroup>
      </section>

      <section>
        <h2 className="acct-section">Verification</h2>
        <ListGroup>
          <ListRow
            title="Driver’s licence"
            sub={me.licenseVerified ? `Verified${licenceExpiry ? ` · expires ${licenceExpiry}` : ''}` : 'Not verified yet'}
            right={<Button variant="secondary" size="sm" href="/verify-licence">{me.licenseVerified ? 'Update' : 'Add'}</Button>}
          />
        </ListGroup>
        <p className="acct-muted">Got a new licence, or yours expired? Check it again. Trips you’ve booked stay booked.</p>
      </section>

      <Note>
        We’ll never ask for your password or a code by text or email. If something looks off, message us from Help.
      </Note>

      <div className="acct-actions">
        <button type="button" className="acct-logout" onClick={() => setLogoutOpen(true)}>Log out</button>
        <button
          type="button"
          className="acct-delete"
          onClick={() => {
            setDeletePassword('');
            setDeleteOpen(true);
          }}
        >
          Delete account
        </button>
      </div>
      <p className="acct-muted">Delete account removes your profile for good.</p>

      <Dialog open={emailOpen} onClose={() => setEmailOpen(false)} title={emailStep === 'sent' ? 'Check your inbox' : 'New email'}>
        <div className="acct-dialog">
          {emailStep === 'edit' ? (
            <>
              <p>We’ll send a link to confirm it.</p>
              <TextField label="New email" type="email" value={newEmail} autoComplete="email" onChange={(e) => setNewEmail(e.target.value)} />
              <div className="acct-actions">
                <Button variant="secondary" onClick={() => setEmailOpen(false)}>Cancel</Button>
                <Button loading={emailBusy} onClick={() => void sendEmail()}>Send link</Button>
              </div>
            </>
          ) : (
            <>
              <p>Tap the link we sent to {newEmail.trim()}.</p>
              <div className="acct-actions">
                <Button variant="secondary" href="mailto:">Open Mail</Button>
                <Button loading={emailBusy} onClick={() => void sendEmail()}>Resend link</Button>
              </div>
            </>
          )}
        </div>
      </Dialog>

      <Dialog
        open={phoneOpen}
        onClose={() => setPhoneOpen(false)}
        title={phoneStep === 'verified' ? 'Phone verified' : codeWrong ? 'That code didn’t match' : 'New phone number'}
      >
        <div className="acct-dialog">
          {phoneStep === 'number' ? (
            <>
              <p>We’ll text a code to confirm it.</p>
              <div className="acct-phone">
                <PhoneCountrySelect
                  countryCode={countryCode}
                  callingCode={callingCode}
                  allowedCca2={OTP_ALLOWED_COUNTRY_CODES}
                  onChange={(country) => {
                    setCountryCode(country.cca2);
                    setCallingCode(country.callingCode);
                  }}
                />
                <TextField
                  label="Mobile number"
                  value={national}
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder={placeholderForCountry(countryCode)}
                  onChange={(e) => setNational(formatNationalPhone(e.target.value, countryCode))}
                />
              </div>
              <div className="acct-actions">
                <Button variant="secondary" onClick={() => setPhoneOpen(false)}>Cancel</Button>
                <Button loading={phoneBusy} onClick={() => void sendPhone('sms')}>Text me a code</Button>
              </div>
            </>
          ) : null}
          {phoneStep === 'code' ? (
            <>
              <p>{codeWrong ? 'Check the text and try again.' : `We sent a code to ${sentTo}.`}</p>
              <CodeInput value={code} onChange={setCode} onComplete={(value) => void confirmPhone(value)} error={codeWrong} />
              <div className="acct-actions">
                <Button variant="secondary" onClick={() => { setCode(''); setCodeWrong(false); }}>Try again</Button>
                <Button variant="ghost" loading={phoneBusy} onClick={() => void sendPhone('sms')}>Resend code</Button>
                {me.voiceAvailable ? (
                  <Button variant="ghost" loading={phoneBusy} onClick={() => void sendPhone('call')}>Call me instead</Button>
                ) : null}
              </div>
            </>
          ) : null}
          {phoneStep === 'verified' ? (
            <>
              <p>Trip texts go to {sentTo || phoneShown}.</p>
              <Button onClick={() => setPhoneOpen(false)}>Done</Button>
            </>
          ) : null}
        </div>
      </Dialog>

      <Dialog open={passOpen} onClose={() => setPassOpen(false)} title="New password">
        <div className="acct-dialog">
          <TextField label="Current password" type="password" value={currentPassword} autoComplete="current-password" onChange={(e) => setCurrentPassword(e.target.value)} />
          <TextField label="New password" type="password" value={newPassword} autoComplete="new-password" onChange={(e) => setNewPassword(e.target.value)} />
          <ul className="acct-checks">
            <li className={longEnough ? 'is-ok' : ''}><CheckIcon size={14} /> At least 8 characters</li>
            <li className={different ? 'is-ok' : ''}><CheckIcon size={14} /> Different from your current password</li>
          </ul>
          <Button variant="link" href="/forgot-password">Forgot your current password?</Button>
          <div className="acct-actions">
            <Button loading={passBusy} disabled={!longEnough || !different || !currentPassword} onClick={() => void savePassword()}>Update password</Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} title="Add a password">
        <div className="acct-dialog">
          <p>Then you can also log in with your email on any device.</p>
          {!reauth.googleIdToken && !reauth.appleIdentityToken ? (
            <div className="acct-actions">
              {me.appleConnected ? <Button variant="dark" onClick={() => void beginAdd('apple')}>Continue with Apple</Button> : null}
              {me.googleConnected ? <Button variant="secondary" onClick={() => void beginAdd('google')}>Continue with Google</Button> : null}
            </div>
          ) : (
            <>
              <TextField label="New password" type="password" value={addPassword} autoComplete="new-password" onChange={(e) => setAddPassword(e.target.value)} />
              <ul className="acct-checks">
                <li className={addLongEnough ? 'is-ok' : ''}><CheckIcon size={14} /> At least 8 characters</li>
              </ul>
              <Button loading={addBusy} disabled={!addLongEnough} onClick={() => void saveAddedPassword()}>Save password</Button>
            </>
          )}
        </div>
      </Dialog>

      <Dialog open={!!connectedFlash} onClose={() => setConnectedFlash(null)} title={`${connectedFlash} connected`}>
        <div className="acct-dialog">
          <p>You can now log in with {connectedFlash}. It opens the same account.</p>
          <Button onClick={() => setConnectedFlash(null)}>Done</Button>
        </div>
      </Dialog>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)} title={blockedTrip ? 'Finish your trips first' : blockedBalance ? 'Pay your balance first' : 'Delete your account?'}>
        <div className="acct-dialog">
          {!eligibility ? <p>Checking your trips…</p> : null}
          {blockedTrip ? (
            <>
              <p>Complete or cancel your upcoming trip, then try again.</p>
              <Button href="/profile/trips">Go to trips</Button>
            </>
          ) : null}
          {!blockedTrip && blockedBalance ? (
            <>
              <p>There’s a balance to pay before this account can be deleted.</p>
              <Button href="/profile/payments">Go to payments</Button>
            </>
          ) : null}
          {eligibility?.canDelete ? (
            <>
              <p>This removes your profile, listings and reviews for good.</p>
              {balance > 0 ? <p>You’ll lose {formatMoney(balance)} in travel credit.</p> : null}
              {me.hasPassword ? (
                <TextField label="Password" type="password" value={deletePassword} autoComplete="current-password" onChange={(e) => setDeletePassword(e.target.value)} />
              ) : null}
              <div className="acct-actions">
                <Button variant="secondary" onClick={() => setDeleteOpen(false)}>Keep my account</Button>
                {me.hasPassword ? (
                  <Button variant="danger" loading={deleteBusy} onClick={() => void runDelete({ password: deletePassword })}>Delete account</Button>
                ) : null}
                {!me.hasPassword && me.googleConnected ? (
                  <Button variant="danger" loading={deleteBusy} onClick={() => void (async () => {
                    try {
                      const google = await signInWithGoogleWeb();
                      await runDelete({ googleIdToken: google.idToken });
                    } catch (err) {
                      if (!isGoogleSignInCancellation(err)) setError('Sign in again to delete your account.');
                    }
                  })()}>Delete account</Button>
                ) : null}
                {!me.hasPassword && !me.googleConnected && me.appleConnected ? (
                  <Button variant="danger" loading={deleteBusy} onClick={() => void (async () => {
                    try {
                      const apple = await signInWithAppleWeb();
                      await runDelete({ appleIdentityToken: apple.identityToken });
                    } catch (err) {
                      if (!isAppleSignInCancellation(err)) setError('Sign in again to delete your account.');
                    }
                  })()}>Delete account</Button>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </Dialog>

      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
}

export default function SecurityPage() {
  return (
    <AccountShell title="Login and security">
      <SecurityBody />
    </AccountShell>
  );
}
