import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Platform, StatusBar as RNStatusBar, Image, Animated, Easing } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

const SPLASH_BG = '#DFF2F1';
const FALLBACK_LOGO = require('../assets/logo/ryrLogoNew.png');
const EXIT_MS = 300;
const REDUCE_EXIT_MS = 200;

let Video = null;
let ResizeMode = null;
let videoModuleFailed = false;
try {
  const av = require('expo-av');
  Video = av.Video;
  ResizeMode = av.ResizeMode;
} catch (e) {
  videoModuleFailed = true;
  console.warn('[LaunchSplash] expo-av unavailable', e?.message || e);
}

const LAUNCH_VIDEO = !videoModuleFailed
  ? require('../assets/splash/ryr_launch_animation.mp4')
  : null;

export default function LaunchSplashVideo({ fontsReady = false, exiting, reduceMotion, onVideoEnded, onExitDone }) {
  const [videoEnded, setVideoEnded] = useState(videoModuleFailed || !Video);
  const [useFallback, setUseFallback] = useState(videoModuleFailed || !Video);
  const endedRef = useRef(videoModuleFailed || !Video);
  const exitStarted = useRef(false);
  const videoRef = useRef(null);
  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const nativeHidden = useRef(false);

  useEffect(() => {
    RNStatusBar.setBarStyle('dark-content');
    if (Platform.OS === 'android') {
      RNStatusBar.setTranslucent(true);
      RNStatusBar.setBackgroundColor(SPLASH_BG);
    }
  }, []);

  const hideNativeSplash = useCallback(() => {
    if (nativeHidden.current || !fontsReady) return;
    nativeHidden.current = true;
    SplashScreen.hideAsync().catch(() => {});
  }, [fontsReady]);

  useEffect(() => {
    hideNativeSplash();
  }, [hideNativeSplash]);

  const markEnded = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    setVideoEnded(true);
    onVideoEnded?.();
  }, [onVideoEnded]);

  useEffect(() => {
    if (videoModuleFailed || !Video) onVideoEnded?.();
  }, [onVideoEnded]);

  useEffect(() => {
    const timeout = setTimeout(markEnded, useFallback ? 1200 : 6000);
    return () => clearTimeout(timeout);
  }, [markEnded, useFallback]);

  useEffect(() => {
    if (!exiting || exitStarted.current) return;
    exitStarted.current = true;
    const duration = reduceMotion ? REDUCE_EXIT_MS : EXIT_MS;
    const fade = Animated.timing(opacity, {
      toValue: 0,
      duration,
      easing: reduceMotion ? Easing.linear : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    const grow = reduceMotion
      ? null
      : Animated.timing(scale, {
          toValue: 1.04,
          duration,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        });
    Animated.parallel(grow ? [fade, grow] : [fade]).start(({ finished }) => {
      if (finished) onExitDone?.();
    });
  }, [exiting, onExitDone, opacity, reduceMotion, scale]);

  const handlePlaybackStatusUpdate = useCallback((status) => {
    if (!status) return;
    if (status.error) {
      console.warn('[LaunchSplash] playback error', status.error);
      setUseFallback(true);
      markEnded();
      return;
    }
    if (!status.isLoaded) return;
    if (status.didJustFinish) markEnded();
  }, [markEnded]);

  const handleReadyForDisplay = useCallback(() => {
    hideNativeSplash();
    videoRef.current?.playAsync?.().catch(() => {
      setUseFallback(true);
      markEnded();
    });
  }, [hideNativeSplash, markEnded]);

  const handleVideoError = useCallback(() => {
    setUseFallback(true);
    markEnded();
  }, [markEnded]);

  return (
    <Animated.View
      pointerEvents={videoEnded ? 'none' : 'auto'}
      style={[styles.overlay, { opacity }]}
    >
      <StatusBar style="dark" translucent backgroundColor="transparent" />
      <Animated.View style={[styles.fill, { transform: [{ scale }] }]}>
        {useFallback || !Video ? (
          <View style={styles.fallback}>
            <Image source={FALLBACK_LOGO} style={styles.logo} resizeMode="contain" />
          </View>
        ) : (
          <Video
            ref={videoRef}
            style={styles.video}
            source={LAUNCH_VIDEO}
            resizeMode={ResizeMode?.CONTAIN ?? 'contain'}
            shouldPlay
            isLooping={false}
            isMuted
            volume={0}
            onPlaybackStatusUpdate={handlePlaybackStatusUpdate}
            onReadyForDisplay={handleReadyForDisplay}
            onError={handleVideoError}
          />
        )}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: SPLASH_BG,
  },
  fill: {
    flex: 1,
  },
  video: {
    flex: 1,
    backgroundColor: SPLASH_BG,
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SPLASH_BG,
  },
  logo: {
    width: 180,
    height: 180,
  },
});
