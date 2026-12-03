import { useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Video, ResizeMode } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../components/ui/Button';
import Sheet from '../../components/ui/Sheet';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useListings } from '../../context/ListingsContext';
import * as listingsApi from '../../services/listingsApi';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import { isLocalPhotoUri } from '../../utils/listingPhotos';
import { HostingStep, ScreenTitle } from './hostingSteps';

const GUIDED = [
  { slot: 'front', label: 'Front', stencil: require('../../assets/stencils/stencil-front.png') },
  { slot: 'back', label: 'Back', stencil: require('../../assets/stencils/stencil-rear.png') },
  { slot: 'driver_side', label: 'Driver side', stencil: require('../../assets/stencils/stencil-driver-side.png') },
  { slot: 'passenger_side', label: 'Passenger side', stencil: require('../../assets/stencils/stencil-passenger-side.png') },
  { slot: 'front_interior', label: 'Front interior', stencil: require('../../assets/stencils/stencil-front-seats.png') },
  { slot: 'back_interior', label: 'Back interior', stencil: require('../../design/redesign/03-trips/assets/stencil-front-seats.png') },
];

function nextMissing(photos) {
  return GUIDED.find((step) => !photos.some((photo) => photo.slot === step.slot));
}

function stills(photos) {
  return (Array.isArray(photos) ? photos : []).filter((photo) => photo?.type !== 'video' && photo?.uri);
}

function photoKey(photo) {
  return photo?.slot ? `slot:${photo.slot}` : `extra:${photo?.uri}`;
}

function withSingleCover(photos) {
  const list = stills(photos);
  if (!list.length) return [];
  const marked = list.find((photo) => photo.cover);
  const winner = marked || list.find((photo) => photo.slot === 'front') || list[0];
  const key = photoKey(winner);
  return list.map((photo) => ({ ...photo, cover: photoKey(photo) === key }));
}

function slotState(label, photo) {
  const parts = [`${label} photo`, photo ? 'added' : 'empty'];
  if (photo?.cover) parts.push('cover');
  return parts.join(', ');
}

export default function HostPhotosScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { draft, setDraftListing } = useListings();
  const { saveStep, saving } = useSaveListingStep();
  const saved = route.params?.listing;
  const seed = Array.isArray(saved?.photos) ? saved.photos : draft.photos;
  const seedVideo = saved?.video || draft.video || (Array.isArray(seed) ? seed.find((item) => item?.type === 'video') : null);
  const [photos, setPhotos] = useState(() => withSingleCover(seed));
  const [video, setVideo] = useState(seedVideo?.uri && !isLocalPhotoUri(seedVideo.uri) ? { ...seedVideo, muted: true, type: 'video' } : null);

  useEffect(() => {
    const id = route.params?.listingId || draft.serverListingId;
    if (!id) return undefined;
    let cancelled = false;
    listingsApi.hostListListings().then((rows) => {
      if (cancelled) return;
      const row = (Array.isArray(rows) ? rows : []).find((item) => item.id === id);
      if (!row) return;
      if (Array.isArray(row.photos) && row.photos.length) setPhotos(withSingleCover(row.photos));
      if (row.video?.uri && !isLocalPhotoUri(row.video.uri)) setVideo({ ...row.video, muted: true, type: 'video' });
      setDraftListing({ serverListingId: row.id, photos: row.photos, video: row.video });
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [route.params?.listingId, draft.serverListingId]);
  const [dragFrom, setDragFrom] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [cameraStep, setCameraStep] = useState(null);
  const cameraRef = useRef(null);
  const [permission, requestPermission] = useCameraPermissions();

  const shown = withSingleCover(photos);
  const guidedCount = GUIDED.filter((step) => shown.some((photo) => photo.slot === step.slot)).length;
  const missing = nextMissing(shown);
  const extras = shown.filter((photo) => !photo.slot).sort((a, b) => (a.order || 0) - (b.order || 0));

  const putGuided = (step, asset) => {
    setPhotos((current) => {
      const rest = current.filter((photo) => photo.slot !== step.slot);
      return [...rest, {
        uri: asset.uri,
        type: 'image',
        slot: step.slot,
        order: GUIDED.findIndex((item) => item.slot === step.slot),
      }];
    });
  };

  const openCamera = async (step) => {
    setSheet(null);
    if (!permission?.granted) {
      const next = await requestPermission();
      if (!next.granted) return;
    }
    setCameraStep(step);
  };

  const shoot = async () => {
    const pic = await cameraRef.current?.takePictureAsync?.({ quality: 0.7 });
    if (!pic?.uri || !cameraStep) return;
    if (cameraStep.slot) putGuided(cameraStep, pic);
    else {
      setPhotos((current) => [...current, { uri: pic.uri, type: 'image', order: 100 + current.length }]);
    }
    setCameraStep(null);
  };

  const pickGuided = async (step) => {
    setSheet(null);
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    putGuided(step, asset);
  };

  const addExtras = async (fromCamera) => {
    setSheet(null);
    if (fromCamera) {
      openCamera({ label: 'Extra' });
      return;
    }
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.7, allowsMultipleSelection: true, mediaTypes: ['images'] });
    if (result.canceled) return;
    const start = photos.length;
    const added = (result.assets || []).map((asset, index) => ({
      uri: asset.uri,
      type: 'image',
      order: 100 + start + index,
    }));
    setPhotos((current) => [...current, ...added]);
  };

  const pickVideo = async (record) => {
    setSheet(null);
    const permissionResult = record
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) return;
    const result = record
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], videoMaxDuration: 30 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    const durationSec = asset.duration > 1000 ? Math.round(asset.duration / 1000) : Math.round(asset.duration || 0);
    if (durationSec > 30) return;
    setVideo({ uri: asset.uri, durationSec, muted: true, type: 'video' });
  };

  const makeCover = (photo) => {
    setPhotos((current) => current.map((item) => ({ ...item, cover: photoKey(item) === photoKey(photo) })));
    setSheet(null);
  };

  const removePhoto = (photo) => {
    setPhotos((current) => current.filter((item) => photoKey(item) !== photoKey(photo)));
    setSheet(null);
  };

  const replaceExtra = async (photo) => {
    setSheet(null);
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    setPhotos((current) => current.map((item) => (
      photoKey(item) === photoKey(photo) ? { ...item, uri: asset.uri, type: 'image' } : item
    )));
  };

  const moveExtra = (from, to) => {
    setPhotos((current) => {
      const guided = current.filter((item) => item.slot);
      const extraPhotos = current.filter((item) => !item.slot).sort((a, b) => (a.order || 0) - (b.order || 0));
      const [moved] = extraPhotos.splice(from, 1);
      if (!moved) return current;
      extraPhotos.splice(to, 0, moved);
      return [...guided, ...extraPhotos.map((item, index) => ({ ...item, order: 100 + index }))];
    });
    setDragFrom(null);
  };

  const onGuidedPress = (step, photo) => {
    if (!photo) {
      setSheet({ mode: 'guided', step });
      return;
    }
    setSheet({ mode: 'edit-guided', step, photo });
  };

  const images = shown.map((photo) => ({
    uri: photo.uri,
    type: 'image',
    slot: photo.slot || null,
    order: photo.order ?? 0,
    cover: photo.cover === true,
  }));
  const patch = {
    draftStep: 2,
    photos: video ? [...images, { ...video, type: 'video', muted: true }] : images,
    video: video ? { ...video, muted: true } : null,
  };

  return (
    <HostingStep
      navigation={navigation}
      step={2}
      label="Photos and video"
      patch={patch}
      resumeScreen="HostPhotosScreen"
      uploadOnExit
      footer={(
        <View style={styles.footerBlock}>
          <Button
            label="Continue"
            disabled={guidedCount < 6}
            loading={saving}
            onPress={async () => {
              const savedStep = await saveStep({ ...patch, draftStep: 3 }, { uploadPhotos: true, screen: 'HostPhotosScreen' });
              if (!savedStep) return;
              const remote = savedStep.listing?.photos;
              if (Array.isArray(remote) && remote.length) setPhotos(withSingleCover(remote));
              if (savedStep.listing?.video?.uri) setVideo({ ...savedStep.listing.video, muted: true, type: 'video' });
              navigation.navigate('HostDescribeScreen');
            }}
          />
          <Text style={[styles.count, { color: colors.textSecondary }]}>{`${guidedCount} of 6 guided photos taken`}</Text>
        </View>
      )}
    >
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll}>
        <ScreenTitle title="Show it off" subtitle="Six guided photos, then add as many extras as you like." />
        <View style={styles.grid}>
          {GUIDED.map((step, index) => {
            const photo = shown.find((item) => item.slot === step.slot);
            const active = missing?.slot === step.slot;
            return (
              <Pressable
                key={step.slot}
                style={styles.cell}
                onPress={() => onGuidedPress(step, photo)}
                onLongPress={() => photo && setSheet({ mode: 'edit-guided', step, photo })}
                accessibilityLabel={slotState(step.label, photo)}
              >
                <View style={[styles.tile, { backgroundColor: colors.tinted, borderColor: active ? palette.yellow : 'transparent', borderStyle: photo ? 'solid' : 'dashed' }]}>
                  {photo ? <Image source={{ uri: photo.uri }} style={styles.shot} /> : <Image source={step.stencil} style={[styles.stencil, index > 3 && styles.faded]} />}
                  {photo?.cover ? <Text style={styles.cover}>Cover</Text> : null}
                  {photo ? <View style={styles.tick}><Ionicons name="checkmark" size={12} color={palette.white} /></View> : null}
                </View>
                <Text style={[styles.caption, { color: colors.text }]}>{`${index + 1}. ${step.label}`}</Text>
              </Pressable>
            );
          })}
        </View>
        <Button
          label={missing ? `Take photo ${GUIDED.indexOf(missing) + 1} · ${missing.label}` : 'Guided photos are in'}
          icon={<Ionicons name="camera" size={18} color={palette.white} />}
          disabled={!missing}
          onPress={() => missing && setSheet({ mode: 'guided', step: missing })}
        />
        <View style={styles.moreHead}>
          <Text style={[styles.section, { color: colors.text }]}>More photos</Text>
          <Text style={[styles.optional, { color: colors.textSecondary }]}>Optional</Text>
        </View>
        <Text style={[styles.help, { color: colors.textSecondary }]}>The trunk, a scratch you want to be upfront about, the view from the driver's seat.</Text>
        <View style={styles.extras}>
          {extras.map((photo, index) => (
            <Pressable
              key={`${photo.uri}-${index}`}
              accessibilityLabel={photo.cover ? `Extra photo ${index + 1}, cover` : `Extra photo ${index + 1}`}
              onLongPress={() => setDragFrom(index)}
              onPress={() => {
                if (dragFrom == null) {
                  setSheet({ mode: 'edit-extra', photo });
                  return;
                }
                if (dragFrom === index) {
                  setDragFrom(null);
                  setSheet({ mode: 'edit-extra', photo });
                  return;
                }
                moveExtra(dragFrom, index);
              }}
              style={[styles.extra, dragFrom === index && styles.dragging]}
            >
              <Image source={{ uri: photo.uri }} style={styles.extraImage} />
              {photo.cover ? <Text style={styles.cover}>Cover</Text> : null}
            </Pressable>
          ))}
          <Pressable onPress={() => setSheet({ mode: 'extras' })} accessibilityLabel="Add more photos" style={[styles.extra, styles.add, { borderColor: palette.teal, backgroundColor: colors.tinted }]}>
            <Ionicons name="add" size={22} color={palette.teal} />
            <Text style={styles.addText}>Add</Text>
          </Pressable>
        </View>
        <View style={[styles.videoCard, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
          <View style={[styles.videoThumb, { backgroundColor: colors.fill }]}>
            {video?.uri ? (
              <Video
                source={{ uri: video.uri }}
                style={styles.player}
                resizeMode={ResizeMode.COVER}
                isMuted
                shouldPlay
                isLooping
              />
            ) : (
              <Ionicons name="play" size={18} color={palette.white} style={styles.play} />
            )}
            <Text style={styles.duration}>{video?.durationSec ? `0:${String(video.durationSec).padStart(2, '0')}` : ''}</Text>
          </View>
          <View style={styles.videoCopy}>
            <Text style={[styles.section, { color: colors.text }]}>Add a short video</Text>
            <Text style={[styles.help, { color: colors.textSecondary }]}>Up to 30 seconds. It plays without sound at the top of your listing.</Text>
          </View>
        </View>
        <Pressable accessibilityLabel={video ? 'Replace video' : 'Add a video'} onPress={() => setSheet({ mode: 'video' })} style={[styles.videoBtn, { backgroundColor: colors.fill }]}>
          <Text style={[styles.videoBtnText, { color: colors.text }]}>{video ? 'Replace video' : 'Add a video'}</Text>
        </Pressable>
        <Text style={[styles.help, { color: colors.textSecondary }]}>Tap a photo to make it the cover, replace it or remove it.</Text>
      </ScrollView>
      <Sheet
        visible={!!sheet}
        onClose={() => setSheet(null)}
        title={sheet?.mode === 'video' ? 'Add a video' : sheet?.mode === 'edit-guided' ? sheet.step.label : sheet?.mode === 'edit-extra' ? 'Photo' : 'Add a photo'}
      >
        {sheet?.mode === 'video' ? (
          <View style={styles.sheetActions}>
            <Button label="Record" onPress={() => pickVideo(true)} />
            <Button label="Camera roll" variant="dark" onPress={() => pickVideo(false)} />
          </View>
        ) : null}
        {sheet?.mode === 'guided' || sheet?.mode === 'extras' ? (
          <View style={styles.sheetActions}>
            <Button label="Take photo" onPress={() => (sheet?.mode === 'guided' ? openCamera(sheet.step) : addExtras(true))} />
            <Button
              label="Choose from camera roll"
              variant="dark"
              onPress={() => (sheet?.mode === 'guided' ? pickGuided(sheet.step) : addExtras(false))}
            />
          </View>
        ) : null}
        {sheet?.mode === 'edit-guided' ? (
          <View style={styles.sheetActions}>
            <Button label="Retake" onPress={() => openCamera(sheet.step)} />
            <Button label="Choose another" variant="dark" onPress={() => pickGuided(sheet.step)} />
            <Button label="Remove" variant="dark" onPress={() => removePhoto(sheet.photo)} />
            <Button label="Make cover" variant="dark" onPress={() => makeCover(sheet.photo)} />
          </View>
        ) : null}
        {sheet?.mode === 'edit-extra' ? (
          <View style={styles.sheetActions}>
            <Button label="Make cover" onPress={() => makeCover(sheet.photo)} />
            <Button label="Replace" variant="dark" onPress={() => replaceExtra(sheet.photo)} />
            <Button label="Remove" variant="dark" onPress={() => removePhoto(sheet.photo)} />
          </View>
        ) : null}
      </Sheet>
      <Modal visible={!!cameraStep} animationType="slide" onRequestClose={() => setCameraStep(null)}>
        <View style={styles.camera}>
          <CameraView ref={cameraRef} style={styles.cameraFill} facing="back" />
          {cameraStep?.stencil ? <Image source={cameraStep.stencil} style={styles.overlay} /> : null}
          <View style={styles.cameraBar}>
            <Pressable onPress={() => setCameraStep(null)} accessibilityLabel="Close camera">
              <Text style={styles.cameraClose}>Close</Text>
            </Pressable>
            <Pressable onPress={shoot} style={styles.shutter} accessibilityLabel="Shutter" />
          </View>
        </View>
      </Modal>
    </HostingStep>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  cell: { width: '48%', gap: 6 },
  tile: { height: 104, borderRadius: 16, borderWidth: 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  shot: { width: '100%', height: '100%' },
  stencil: { width: 78, height: 48, resizeMode: 'contain' },
  faded: { opacity: 0.45 },
  cover: { position: 'absolute', left: 8, bottom: 8, backgroundColor: palette.white, color: palette.nightRoad, fontFamily: fonts.heavy, fontSize: 11, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  tick: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center' },
  caption: { fontFamily: fonts.semibold, fontSize: 13 },
  moreHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  section: { fontFamily: fonts.heavy, fontSize: 16 },
  optional: { fontFamily: fonts.semibold, fontSize: 13 },
  help: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  extras: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  extra: { width: 96, height: 72, borderRadius: 12, overflow: 'hidden' },
  extraImage: { width: '100%', height: '100%' },
  add: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  addText: { fontFamily: fonts.heavy, fontSize: 11, color: palette.teal },
  dragging: { borderWidth: 2, borderColor: palette.yellow },
  videoCard: { borderWidth: 1, borderRadius: 18, padding: 12, flexDirection: 'row', gap: 12 },
  videoThumb: { width: 72, height: 56, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  player: { width: '100%', height: '100%' },
  play: { backgroundColor: palette.nightRoad, borderRadius: 12, overflow: 'hidden', padding: 4 },
  duration: { position: 'absolute', left: 6, bottom: 4, color: palette.white, fontFamily: fonts.heavy, fontSize: 11 },
  videoCopy: { flex: 1, gap: 4 },
  videoBtn: { borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  videoBtnText: { fontFamily: fonts.heavy, fontSize: 15 },
  footerBlock: { gap: 8 },
  count: { textAlign: 'center', fontFamily: fonts.semibold, fontSize: 13 },
  sheetActions: { gap: 10, paddingBottom: 8 },
  camera: { flex: 1, backgroundColor: '#000' },
  cameraFill: { flex: 1 },
  overlay: { position: 'absolute', alignSelf: 'center', top: '28%', width: 220, height: 140, resizeMode: 'contain', opacity: 0.85 },
  cameraBar: { position: 'absolute', left: 0, right: 0, bottom: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  cameraClose: { color: palette.white, fontFamily: fonts.heavy, fontSize: 16 },
  shutter: { width: 68, height: 68, borderRadius: 34, backgroundColor: palette.white, borderWidth: 4, borderColor: palette.teal },
});
