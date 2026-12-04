import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

function qaOfflineApi() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) {
    return { current: () => false, subscribe: () => () => {} };
  }
  const api = require('../utils/qaOffline');
  return { current: api.qaForceOffline, subscribe: api.subscribeQaForceOffline };
}

const NetworkContext = createContext({ online: true, epoch: 0, refresh: () => {} });

function netInfo() {
  try {
    return require('@react-native-community/netinfo').default;
  } catch {
    return null;
  }
}

export function NetworkProvider({ children }) {
  const [online, setOnline] = useState(true);
  const [forcedOffline, setForcedOffline] = useState(() => qaOfflineApi().current());
  const [epoch, setEpoch] = useState(0);

  useEffect(() => qaOfflineApi().subscribe(setForcedOffline), []);

  useEffect(() => {
    const NetInfo = netInfo();
    if (!NetInfo?.addEventListener) return undefined;
    let sub;
    try {
      sub = NetInfo.addEventListener((state) => {
        const next = state.isConnected !== false && state.isInternetReachable !== false;
        setOnline((prev) => {
          if (!prev && next) setEpoch((n) => n + 1);
          return next;
        });
      });
    } catch {
      return undefined;
    }
    return () => sub?.();
  }, []);

  const shownOnline = forcedOffline ? false : online;
  const value = useMemo(() => ({
    online: shownOnline,
    epoch,
    refresh: () => {
      const NetInfo = netInfo();
      NetInfo?.refresh?.().catch(() => {});
      setEpoch((n) => n + 1);
    },
  }), [shownOnline, epoch]);

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}

export function useNetwork() {
  return useContext(NetworkContext);
}
