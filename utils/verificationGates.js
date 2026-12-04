import { Alert } from 'react-native';
import { getAccessToken } from '../services/authTokens';
import { getMe } from '../services/usersApi';
import { buildAccountSetupSteps } from './accountSetupSteps';
import { askForAccount } from './guestIntent';
import { getDevVerificationMode } from './devVerification';
import { navigateRootStack, navigateInNearestStack } from './navigateRootStack';

/** @param {object | null | undefined} me */
export function isIdentityVerificationComplete(me) {
  return buildAccountSetupSteps(me).allDone;
}

/** Email, phone and licence only. Sign up is not one of these steps. */
export function guestVerificationSteps(me) {
  return buildAccountSetupSteps(me).steps.filter((step) => step.id !== 'signup');
}

let openVerifySheet = null;

/** The focused screen registers the sheet. Returns an unregister function. */
export function registerVerifySheet(opener) {
  openVerifySheet = opener;
  return () => {
    if (openVerifySheet === opener) openVerifySheet = null;
  };
}

function requestVerifySheet() {
  if (typeof openVerifySheet !== 'function') return Promise.resolve(false);
  return Promise.resolve(openVerifySheet());
}

function licencePendingOnly(me) {
  const steps = guestVerificationSteps(me);
  const licence = steps.find((step) => step.id === 'license');
  const othersOpen = steps.some((step) => step.id !== 'license' && step.status !== 'verified');
  return licence?.status === 'pending' && !othersOpen;
}

function getRootNavigator(navigation) {
  let nav = navigation;
  let parent = navigation?.getParent?.();
  while (parent) {
    nav = parent;
    parent = parent.getParent?.();
  }
  return nav;
}

function routeNamesOf(nav) {
  try {
    return nav?.getState?.()?.routeNames || [];
  } catch (_) {
    return [];
  }
}

/** Open VerificationStepsScreen on the current stack when possible (Back returns here). */
export function navigateToVerificationSteps(navigation) {
  if (navigateInNearestStack(navigation, 'VerificationStepsScreen')) {
    return;
  }
  const root = getRootNavigator(navigation);
  if (routeNamesOf(root).includes('MainTabs')) {
    root.navigate('MainTabs', {
      screen: 'ProfileScreen',
      params: { screen: 'VerificationStepsScreen', initial: false },
    });
    return;
  }
  const tabNav = navigation.getParent?.();
  if (routeNamesOf(tabNav).includes('ProfileScreen')) {
    tabNav.navigate('ProfileScreen', { screen: 'VerificationStepsScreen', initial: false });
    return;
  }
  navigation.navigate?.('VerificationStepsScreen');
}

/** Open Edit Profile on the current stack when possible (Back returns here). */
export function navigateToEditProfile(navigation) {
  if (navigateInNearestStack(navigation, 'EditProfileScreen')) {
    return;
  }
  const root = getRootNavigator(navigation);
  if (routeNamesOf(root).includes('MainTabs')) {
    root.navigate('MainTabs', {
      screen: 'ProfileScreen',
      params: { screen: 'EditProfileScreen', initial: false },
    });
    return;
  }
  const tabNav = navigation.getParent?.();
  if (routeNamesOf(tabNav).includes('ProfileScreen')) {
    tabNav.navigate('ProfileScreen', { screen: 'EditProfileScreen', initial: false });
    return;
  }
  navigation.navigate?.('EditProfileScreen');
}

/**
 * Ensure the signed-in user has completed email + phone + license verification.
 * @returns {Promise<boolean>} true if allowed to continue
 */
export async function ensureIdentityVerified(navigation, options = {}) {
  const { alertTitle = 'Verification required', sheet = false, deferToCheckout = false, forceSheet = false, continueIfLicencePending = false, fromServer = false } = options;
  // Simulator/dev skips Didit unless the dev switch is on.
  // A refusal from the server still opens the Verify sheet, even when Skip checks is on.
  if (typeof __DEV__ !== 'undefined' && __DEV__ && !fromServer) {
    const preview = getDevVerificationMode();
    // Skip means the simulator treats the guest as verified, including on Request to book.
    if (preview === 'skip') return true;
    if (preview === 'pending') {
      // A pending licence can still reach checkout. The request is saved there.
      if (options.continueIfLicencePending || deferToCheckout) return true;
      navigation.navigate?.('LicenseVerificationPendingScreen');
      return false;
    }
    if (sheet) return requestVerifySheet();
    // The sheet opens on Request to book / Book now. Let the guest reach that button.
    if (deferToCheckout) return true;
    Alert.alert(
      alertTitle,
      'Complete email, phone, and license verification before you can book or list a ride.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Verify now',
          onPress: () => navigateToVerificationSteps(navigation),
        },
      ],
    );
    return false;
  }

  let me = null;
  try {
    me = await getMe();
    if (isIdentityVerificationComplete(me)) return true;
  } catch (_) {
    Alert.alert(
      alertTitle,
      'Sign in and complete email, phone, and license verification before continuing.',
    );
    return false;
  }

  if (licencePendingOnly(me)) {
    // A pending licence can still reach checkout. The request is saved there.
    if (continueIfLicencePending || deferToCheckout) return true;
    navigation.navigate?.('LicenseVerificationPendingScreen');
    return false;
  }

  if (sheet) {
    return requestVerifySheet();
  }

  Alert.alert(
    alertTitle,
    'Complete email, phone, and license verification before you can book or list a ride.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Verify now',
        onPress: () => navigateToVerificationSteps(navigation),
      },
    ],
  );
  return false;
}

/**
 * Hosts must have a public profile photo before listing a vehicle.
 * @returns {Promise<boolean>}
 */
export async function ensureHostProfilePhoto(navigation, options = {}) {
  if (typeof __DEV__ !== 'undefined' && __DEV__) return true;

  const { alertTitle = 'Profile photo required' } = options;
  try {
    const me = await getMe();
    if (me?.avatarUrl && String(me.avatarUrl).trim()) return true;
  } catch (_) {
    Alert.alert(alertTitle, 'Sign in and add a profile photo before listing a vehicle.');
    return false;
  }

  Alert.alert(
    alertTitle,
    'Add a profile photo before you can list a vehicle. Guests need to see who they are booking with.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Add photo',
        onPress: () => navigateToEditProfile(navigation),
      },
    ],
  );
  return false;
}

/** Identity first, then profile photo, then the list wizard. Get Paid is after booking mode (inListing). */
export async function startListRideFlow(navigation, { canUseListingsHub } = {}) {
  const token = await getAccessToken();
  if (!token) {
    askForAccount('list', { kind: 'list' });
    return false;
  }
  const ok = await ensureIdentityVerified(navigation, {
    alertTitle: 'Verify your account to list',
  });
  if (!ok) return false;
  if (!(await ensureHostProfilePhoto(navigation))) return false;
  // canUseListingsHub is unused here — payouts run at the end of the wizard / from Your rides.
  void canUseListingsHub;
  navigateRootStack(navigation, 'ListRideStack');
  return true;
}
