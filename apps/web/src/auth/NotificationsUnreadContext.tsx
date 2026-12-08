import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getInAppNotificationUnreadCount,
  listInAppNotifications,
  markAllInAppNotificationsRead,
  markInAppNotificationRead,
  type InAppNotification,
} from '../api/users';
import { useAuth } from './AuthContext';

const POLL_MS = 60_000;

type NotificationsUnreadContextValue = {
  count: number;
  items: InAppNotification[];
  listReady: boolean;
  refreshCount: () => Promise<void>;
  loadList: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
};

const NotificationsUnreadContext = createContext<NotificationsUnreadContextValue>({
  count: 0,
  items: [],
  listReady: false,
  refreshCount: async () => {},
  loadList: async () => {},
  markRead: async () => {},
  markAllRead: async () => {},
});

export function NotificationsUnreadProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [count, setCount] = useState(0);
  const [items, setItems] = useState<InAppNotification[]>([]);
  const [listReady, setListReady] = useState(false);

  const refreshCount = useCallback(async () => {
    if (!isAuthenticated) {
      setCount(0);
      return;
    }
    try {
      const res = await getInAppNotificationUnreadCount();
      setCount(Math.max(0, Number(res?.count) || 0));
    } catch {
      /* keep the last count */
    }
  }, [isAuthenticated]);

  const loadList = useCallback(async () => {
    if (!isAuthenticated) {
      setItems([]);
      setListReady(true);
      return;
    }
    try {
      const rows = await listInAppNotifications();
      setItems(Array.isArray(rows) ? rows : []);
      setListReady(true);
    } catch {
      setListReady(true);
    }
  }, [isAuthenticated]);

  const markRead = useCallback(async (id: string) => {
    setItems((cur) => cur.map((row) => (row.id === id && !row.readAt ? { ...row, readAt: Date.now() } : row)));
    setCount((n) => {
      const row = items.find((r) => r.id === id);
      return row && !row.readAt ? Math.max(0, n - 1) : n;
    });
    try {
      await markInAppNotificationRead(id);
    } catch {
      void refreshCount();
    }
  }, [items, refreshCount]);

  const markAllRead = useCallback(async () => {
    setItems((cur) => cur.map((row) => (row.readAt ? row : { ...row, readAt: Date.now() })));
    setCount(0);
    try {
      await markAllInAppNotificationsRead();
    } catch {
      void refreshCount();
      void loadList();
    }
  }, [loadList, refreshCount]);

  useEffect(() => {
    if (!isAuthenticated) {
      setCount(0);
      setItems([]);
      setListReady(false);
      return;
    }
    void refreshCount();
    const id = window.setInterval(() => void refreshCount(), POLL_MS);
    const onFocus = () => {
      if (document.visibilityState === 'visible') void refreshCount();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [isAuthenticated, refreshCount]);

  const value = useMemo(
    () => ({ count, items, listReady, refreshCount, loadList, markRead, markAllRead }),
    [count, items, listReady, refreshCount, loadList, markRead, markAllRead],
  );

  return (
    <NotificationsUnreadContext.Provider value={value}>
      {children}
    </NotificationsUnreadContext.Provider>
  );
}

export function useNotificationsUnread(): NotificationsUnreadContextValue {
  return useContext(NotificationsUnreadContext);
}
