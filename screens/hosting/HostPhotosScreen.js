import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../components/ui/Button';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useListings } from '../../context/ListingsContext';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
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

export default function HostPhotosScreen({ navigation }) {
  const colors = useThemeColors();
  const { draft } = useListings();
  const { saveStep, saving } = useSaveListingStep();
  const [photos, setPhotos] = useState(() => (Array.isArray(draft.photos) ? draft.photos.filter((photo) => photo?.type !== 'video') : []));
  const [video, setVideo] = useState(draft.video || null);
  const [dragFrom, setDragFrom] = useState(null);

  const guidedCount = GUIDED.filter((step) => photos.some((photo) => photo.slot === step.slot)).length;
  const missing = nextMissing(photos);
  const extras = photos.filter((photo) => !photo.slot).sort((a, b) => (a.order || 0) - (b.order || 0));

  const takeGuided = async (step) => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    setPhotos((current) => {
      const rest = current.filter((photo) => photo.slot !== step.slot);
      return [...rest, { uri: asset.uri, type: 'image', slot: step.slot, order: GUIDED.findIndex((item) => item.slot === step.slot) }];
    });
  };

  const addExtras = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.7, allowsMultipleSelection: true });
    if (result.canceled) return;
    const start = photos.length;
    const added = (result.assets || []).map((asset, index) => ({
      uri: asset.uri,
      type: 'image',
      order: start + index,
    }));
    setPhotos((current) => [...current, ...added]);
  };

  const pickVideo = async (record) => {
    const permission = record
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = record
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], videoMaxDuration: 30 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    const durationSec = asset.duration > 1000 ? Math.round(asset.duration / 1000) : Math.round(asset.duration || 0);
    if (durationSec > 30) return;
    setVideo({ uri: asset.uri, durationSec, muted: true, type: 'video' });
  };

  const moveExtra = (from, to) => {
    if (to < 0 || to >= extras.length || from === to) return;
    const next = [...extras];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    const ordered = next.map((photo, index) => ({ ...photo, order: 100 + index }));
    setPhotos((current) => [...current.filter((photo) => photo.slot), ...ordered]);
    setDragFrom(null);
  };

  const patch = {
    draftStep: 2,
    photos: video ? [...photos, { ...video, type: 'video', muted: true }] : photos,
    video,
  };

  return (
    <HostingStep
      navigation={navigation}
      step={2}
      label="Photos and video"
      patch={patch}
      footer={(
        <View style={styles.footerBlock}>
          <Button
            label="Continue"
            disabled={guidedCount < 6}
            loading={saving}
            onPress={async () => {
              const ok = await saveStep(patch, { uploadPhotos: true });
              if (ok) navigation.navigate('HostDescribeScreen');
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
            const photo = photos.find((item) => item.slot === step.slot);
            const active = missing?.slot === step.slot;
            return (
              <Pressable key={step.slot} style={styles.cell} onPress={() => takeGuided(step)}>
                <View style={[styles.tile, { backgroundColor: colors.tinted, borderColor: active ? palette.yellow : 'transparent', borderStyle: photo ? 'solid' : 'dashed' }]}>
                  {photo ? <Image source={{ uri: photo.uri }} style={styles.shot} /> : <Image source={step.stencil} style={[styles.stencil, index > 3 && styles.faded]} />}
                  {photo && index === 0 ? <Text style={styles.cover}>Cover</Text> : null}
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
          onPress={() => missing && takeGuided(missing)}
        />
        <View style={styles.moreHead}>
          <Text style={[styles.section, { color: colors.text }]}>More photos</Text>
          <Text style={[styles.optional, { color: colors.textSecondary }]}>Optional</Text>
        </View>
        <Text style={[styles.help, { color: colors.textSecondary }]}>The trunk, a scratch you want to be upfront about, the view from the driver's seat.</Text>
        <View style={styles.extras}>
          {extras.map((photo, index) => (
            <Pressable
              key={photo.uri}
              onLongPress={() => setDragFrom(index)}
              onPress={() => (dragFrom == null ? null : moveExtra(dragFrom, index))}
              style={[styles.extra, dragFrom === index && styles.dragging]}
            >
              <Image source={{ uri: photo.uri }} style={styles.extraImage} />
            </Pressable>
          ))}
          <Pressable onPress={addExtras} style={[styles.extra, styles.add, { borderColor: palette.teal, backgroundColor: colors.tinted }]}>
            <Ionicons name="add" size={22} color={palette.teal} />
            <Text style={styles.addText}>Camera roll</Text>
          </Pressable>
        </View>
        <View style={[styles.videoCard, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
          <View style={[styles.videoThumb, { backgroundColor: colors.fill }]}>
            <Ionicons name="play" size={18} color={palette.white} style={styles.play} />
            <Text style={styles.duration}>{video?.durationSec ? `0:${String(video.durationSec).padStart(2, '0')}` : ''}</Text>
          </View>
          <View style={styles.videoCopy}>
            <Text style={[styles.section, { color: colors.text }]}>Add a short video</Text>
            <Text style={[styles.help, { color: colors.textSecondary }]}>Up to 30 seconds. It plays without sound at the top of your listing.</Text>
          </View>
        </View>
        <View style={styles.videoActions}>
          <Pressable onPress={() => pickVideo(true)} style={[styles.videoBtn, { backgroundColor: colors.fill }]}>
            <Ionicons name="camera" size={16} color={colors.text} />
            <Text style={[styles.videoBtnText, { color: colors.text }]}>Record</Text>
          </Pressable>
          <Pressable onPress={() => pickVideo(false)} style={[styles.videoBtn, { backgroundColor: colors.fill }]}>
            <Text style={[styles.videoBtnText, { color: colors.text }]}>Camera roll</Text>
          </Pressable>
        </View>
        <Text style={[styles.help, { color: colors.textSecondary }]}>Drag photos to change the order. The first one is your cover. Long-press an extra, then tap where it should go.</Text>
      </ScrollView>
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
  videoThumb: { width: 72, height: 56, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  play: { backgroundColor: palette.nightRoad, borderRadius: 12, overflow: 'hidden', padding: 4 },
  duration: { position: 'absolute', left: 6, bottom: 4, color: palette.white, fontFamily: fonts.heavy, fontSize: 11 },
  videoCopy: { flex: 1, gap: 4 },
  videoActions: { flexDirection: 'row', gap: 8 },
  videoBtn: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingVertical: 12 },
  videoBtnText: { fontFamily: fonts.heavy, fontSize: 15 },
  footerBlock: { gap: 8 },
  count: { textAlign: 'center', fontFamily: fonts.semibold, fontSize: 13 },
});
