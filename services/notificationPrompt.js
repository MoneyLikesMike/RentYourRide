import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@ryr_notif_prompt_v1';

let opener = null;

export function setNotificationPromptOpener(fn) {
  opener = fn;
  return () => {
    if (opener === fn) opener = null;
  };
}

export async function notificationPromptState() {
  return AsyncStorage.getItem(KEY).catch(() => null);
}

export async function markNotificationPrompt(value) {
  await AsyncStorage.setItem(KEY, value).catch(() => {});
}

/** First time after sign-in, or again after the first request if they chose Not now. */
export async function maybeOpenNotificationPrompt(reason) {
  const state = await notificationPromptState();
  if (reason === 'request') {
    if (state !== 'later') return;
  } else if (state) {
    return;
  }
  opener?.(reason);
}
