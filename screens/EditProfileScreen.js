import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Image,
  ScrollView,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActionSheetIOS,
  Keyboard,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import BottomActions from '../components/ui/BottomActions';
import TextField from '../components/ui/TextField';
import {
  fonts,
  palette,
  radius,
  shadow,
  spacing,
  type,
  useThemeColors,
} from '../constants/theme';
import { useUserProfile } from '../context/UserProfileContext';
import { clearAvatar, getMe, patchMe, uploadAvatar } from '../services/usersApi';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { formatAddressLine } from '../utils/formatAddress';
import {
  formatDateOfBirth,
  formatLicenseExpiry,
  formatLivesIn,
} from '../utils/profileFormatters';

const BIO_MAX = 500;

export default function EditProfileScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const aboutSectionY = useRef(0);
  const {
    firstName,
    lastName,
    photoUri,
    aboutBio,
    saveProfileDetails,
    refreshProfileFromApi,
  } = useUserProfile();

  const [localFirst, setLocalFirst] = useState(firstName || '');
  const [localLast, setLocalLast] = useState(lastName || '');
  const [localBio, setLocalBio] = useState(aboutBio || '');
  const [localPhoto, setLocalPhoto] = useState(photoUri);
  const [removedPhoto, setRemovedPhoto] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [licenseVerified, setLicenseVerified] = useState(false);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [licenseExpiresAt, setLicenseExpiresAt] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [addressCity, setAddressCity] = useState('');
  const [addressProvince, setAddressProvince] = useState('');
  const [busy, setBusy] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    setPhotoFailed(false);
  }, [localPhoto]);

  const namesLocked = licenseVerified;
  const displayInitial = (localFirst || localLast || 'G').trim().charAt(0).toUpperCase();
  const livesInPublic = formatLivesIn(addressCity, addressProvince);
  const licenceExpiryLabel = formatLicenseExpiry(licenseExpiresAt);

  const scrollAboutIntoView = useCallback(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, aboutSectionY.current - 8),
        animated: true,
      });
    });
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates?.height ?? 0);
      setTimeout(scrollAboutIntoView, Platform.OS === 'ios' ? 50 : 100);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollAboutIntoView]);

  useFocusEffect(
    useCallback(() => {
      setLocalFirst(firstName || '');
      setLocalLast(lastName || '');
      setLocalBio(aboutBio || '');
      setLocalPhoto(photoUri);
      setRemovedPhoto(false);
      let cancelled = false;
      (async () => {
        try {
          const me = await getMe();
          if (cancelled) return;
          setLicenseVerified(!!me.licenseVerified);
          setDateOfBirth(me.dateOfBirth || '');
          setLicenseExpiresAt(me.licenseExpiresAt || '');
          const parts = [
            me.addressLine,
            me.addressCity,
            me.addressProvince,
            me.addressPostalCode,
            me.addressCountry,
          ].filter((p) => p && String(p).trim());
          setAddressLine(formatAddressLine(parts));
          setAddressCity(me.addressCity || '');
          setAddressProvince(me.addressProvince || '');
        } catch {
          /* offline */
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [aboutBio, firstName, lastName, photoUri]),
  );

  const pickFromLibrary = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow photo library access to change your profile picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      setLocalPhoto(result.assets[0].uri);
      setRemovedPhoto(false);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Camera access is required to take a profile photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      setLocalPhoto(result.assets[0].uri);
      setRemovedPhoto(false);
    }
  };

  const showPhotoOptions = () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Take photo', 'Choose from library', 'Cancel'], cancelButtonIndex: 2 },
        (buttonIndex) => {
          if (buttonIndex === 0) takePhoto();
          if (buttonIndex === 1) pickFromLibrary();
        },
      );
      return;
    }
    Alert.alert('Profile photo', undefined, [
      { text: 'Take photo', onPress: takePhoto },
      { text: 'Choose from library', onPress: pickFromLibrary },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const onRemovePhoto = () => {
    Alert.alert('Remove photo?', 'Your initials will show until you add a new photo.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setLocalPhoto(null);
          setRemovedPhoto(true);
        },
      },
    ]);
  };

  const handleSave = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const body = { aboutBio: localBio.slice(0, BIO_MAX) };
      if (!namesLocked) {
        body.firstName = localFirst.trim();
        body.lastName = localLast.trim();
      }
      await patchMe(body);

      if (removedPhoto) {
        await clearAvatar();
      } else {
        const isLocalAsset =
          localPhoto &&
          (localPhoto.startsWith('file') ||
            localPhoto.startsWith('content') ||
            localPhoto.startsWith('ph'));
        if (isLocalAsset) {
          await uploadAvatar({
            uri: localPhoto,
            name: 'avatar.jpg',
            type: 'image/jpeg',
          });
        }
      }

      let savedPhotoUri = removedPhoto ? null : localPhoto ?? null;
      if (!removedPhoto && savedPhotoUri && !savedPhotoUri.startsWith('file')) {
        savedPhotoUri = resolveMediaUrl(savedPhotoUri) || savedPhotoUri;
      }
      await saveProfileDetails(savedPhotoUri, localBio.slice(0, BIO_MAX));
      await refreshProfileFromApi?.();
      navigation.goBack();
    } catch (e) {
      Alert.alert('Save failed', e?.message || 'Could not update profile.');
    } finally {
      setBusy(false);
    }
  };

  const scrollBottomPad =
    keyboardHeight > 0 ? keyboardHeight + 24 : Math.max(insets.bottom, spacing.bottomInset) + 160;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Personal info" onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scroll, { paddingBottom: scrollBottomPad }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.photoBlock}>
            <Pressable onPress={showPhotoOptions} accessibilityLabel="Profile photo">
              {localPhoto && !removedPhoto && !photoFailed ? (
                <Image
                  source={{ uri: localPhoto }}
                  style={styles.avatar}
                  onError={() => setPhotoFailed(true)}
                />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: palette.teal }]}>
                  <Text style={[styles.avatarLetter, { color: palette.white }]}>{displayInitial}</Text>
                </View>
              )}
              <View style={[styles.cameraBadge, { backgroundColor: colors.primary, borderColor: colors.surface }]}>
                <Ionicons name="camera" size={16} color={colors.onPrimary} />
              </View>
            </Pressable>
            <View style={styles.photoActions}>
              <Pressable onPress={showPhotoOptions} accessibilityRole="button">
                <Text style={[type.link, { color: colors.link }]}>Change photo</Text>
              </Pressable>
              {localPhoto && !removedPhoto ? (
                <Pressable onPress={onRemovePhoto} accessibilityRole="button">
                  <Text style={[type.link, { color: colors.link }]}>Remove</Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={[type.helper, styles.photoHint, { color: colors.textSecondary }]}>
              A clear photo of your face helps hosts and guests feel good about the trip.
            </Text>
          </View>

          <View style={styles.nameRow}>
            <View style={styles.nameField}>
              <TextField
                label="First name"
                value={localFirst}
                onChangeText={setLocalFirst}
                editable={!namesLocked}
                trailing={
                  namesLocked ? (
                    <Ionicons name="lock-closed" size={18} color={colors.textTertiary} />
                  ) : null
                }
              />
            </View>
            <View style={styles.nameField}>
              <TextField
                label="Last name"
                value={localLast}
                onChangeText={setLocalLast}
                editable={!namesLocked}
                trailing={
                  namesLocked ? (
                    <Ionicons name="lock-closed" size={18} color={colors.textTertiary} />
                  ) : null
                }
              />
            </View>
          </View>
          {namesLocked ? (
            <Text style={[type.helper, { color: colors.textSecondary, marginBottom: 16 }]}>
              Your name matches your driver&apos;s licence. To change it, message us from Help.
            </Text>
          ) : null}

          <View
            onLayout={(e) => {
              aboutSectionY.current = e.nativeEvent.layout.y;
            }}
          >
            <Text style={[styles.sectionLabel, { color: colors.text }]}>About you</Text>
            <View style={[styles.bioBox, { backgroundColor: colors.fill }]}>
              <TextInput
                style={[styles.bioInput, { color: colors.text }]}
                multiline
                placeholder="Tell hosts and guests a little about yourself"
                placeholderTextColor={colors.textTertiary}
                value={localBio}
                onChangeText={(t) => setLocalBio(t.slice(0, BIO_MAX))}
                onFocus={scrollAboutIntoView}
                textAlignVertical="top"
              />
              <Text style={[type.helper, styles.counter, { color: colors.textTertiary }]}>
                {localBio.length} / {BIO_MAX}
              </Text>
            </View>
          </View>

          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <View style={styles.cardHead}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>Home address</Text>
              <Text style={[type.linkSmall, { color: colors.textTertiary }]}>Private</Text>
            </View>
            <View style={styles.addressRow}>
              <View style={[styles.iconTile, { backgroundColor: colors.tinted }]}>
                <Ionicons name="location-outline" size={20} color={colors.primary} />
              </View>
              <Text style={[type.body, styles.addressText, { color: addressLine && addressLine !== '—' ? colors.text : colors.textSecondary }]} numberOfLines={3}>
                {addressLine && addressLine !== '—' ? addressLine : 'Add your home address'}
              </Text>
              <Pressable
                onPress={() => navigation.navigate('ChangeAddressScreen')}
                accessibilityRole="button"
              >
                <Text style={[type.link, { color: colors.link }]}>{addressLine && addressLine !== '—' ? 'Change' : 'Add'}</Text>
              </Pressable>
            </View>
            {livesInPublic ? (
              <Text style={[type.helper, { color: colors.textSecondary, marginTop: 8 }]}>
                Only your city shows on your profile: &apos;{livesInPublic}&apos;.
              </Text>
            ) : null}
          </View>

          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <Text style={[type.buttonSmall, { color: colors.text, marginBottom: 12 }]}>
              From your licence
            </Text>
            <View style={styles.licenceRow}>
              <Text style={[type.helper, { color: colors.textSecondary }]}>Date of birth</Text>
              <Text style={[type.buttonSmall, { color: colors.text }]}>
                {formatDateOfBirth(dateOfBirth)}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.separator }]} />
            <View style={styles.licenceRow}>
              <Text style={[type.helper, { color: colors.textSecondary }]}>Licence</Text>
              <View style={styles.licenceMeta}>
                <Text style={[type.buttonSmall, { color: colors.text }]}>
                  {licenseVerified ? 'Verified' : 'Not verified'}
                </Text>
                {licenseVerified && licenceExpiryLabel ? (
                  <Text style={[type.helper, { color: colors.textSecondary }]}>
                    {addressProvince ? `${addressProvince} · ` : ''}expires {licenceExpiryLabel}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>

          <Pressable
            style={[styles.publicRow, { backgroundColor: colors.tinted }]}
            onPress={() => navigation.navigate('UserProfileScreen')}
            accessibilityRole="button"
          >
            <Ionicons name="person-circle-outline" size={22} color={colors.primary} />
            <Text style={[type.buttonSmall, { color: colors.text, flex: 1 }]}>See what others see</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
      <BottomActions>
        <Button label="Save" loading={busy} onPress={handleSave} />
      </BottomActions>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: spacing.screen,
    paddingTop: 8,
    gap: 18,
  },
  photoBlock: { alignItems: 'center', gap: 10, marginBottom: 4 },
  avatar: { width: 120, height: 120, borderRadius: 60 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontFamily: fonts.display, fontSize: 40 },
  cameraBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
  },
  photoActions: { flexDirection: 'row', gap: 20 },
  photoHint: { textAlign: 'center', maxWidth: 300 },
  nameRow: { flexDirection: 'row', gap: 12 },
  nameField: { flex: 1 },
  sectionLabel: { fontFamily: fonts.bold, fontSize: 15, marginBottom: 8 },
  bioBox: { borderRadius: radius.field, padding: 14, minHeight: 140 },
  bioInput: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    lineHeight: 22,
    minHeight: 96,
  },
  counter: { textAlign: 'right', marginTop: 8 },
  card: { borderRadius: radius.card, padding: 16 },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addressText: { flex: 1, fontSize: 15, lineHeight: 21 },
  licenceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 8,
  },
  licenceMeta: { alignItems: 'flex-end', gap: 2 },
  divider: { height: StyleSheet.hairlineWidth },
  publicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: radius.card,
    padding: 16,
    marginTop: 4,
  },
});