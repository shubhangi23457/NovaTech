import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import {
  clearAllNotifications,
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  pushNotification,
} from '../services/notificationService.js';

export const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id || '';
  const [notifications, setNotifications] = useState(() => (userId ? getNotifications(userId) : []));

  const sync = useCallback(() => {
    setNotifications(userId ? getNotifications(userId) : []);
  }, [userId]);

  useEffect(() => {
    sync();
  }, [sync]);

  useEffect(() => {
    if (!userId) return undefined;
    const onLocal = (e) => {
      if (!e.detail?.userId || e.detail.userId === userId) sync();
    };
    const onStorage = (e) => {
      if (!e.key || e.key.includes(':notifications')) sync();
    };
    window.addEventListener('novatech:notifications', onLocal);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('novatech:notifications', onLocal);
      window.removeEventListener('storage', onStorage);
    };
  }, [userId, sync]);

  const markRead = useCallback((id) => {
    if (!userId) return;
    setNotifications(markNotificationRead(userId, id));
  }, [userId]);

  const markAllRead = useCallback(() => {
    if (!userId) return;
    setNotifications(markAllNotificationsRead(userId));
  }, [userId]);

  const remove = useCallback((id) => {
    if (!userId) return;
    setNotifications(deleteNotification(userId, id));
  }, [userId]);

  const clearAll = useCallback(() => {
    if (!userId) return;
    setNotifications(clearAllNotifications(userId));
  }, [userId]);

  const notify = useCallback((payload) => {
    if (!userId) return null;
    const created = pushNotification(userId, payload);
    sync();
    return created;
  }, [userId, sync]);

  const value = useMemo(() => ({
    notifications,
    unreadCount: notifications.filter((n) => !n.isRead).length,
    markRead,
    markAllRead,
    remove,
    clearAll,
    notify,
    refresh: sync,
  }), [notifications, markRead, markAllRead, remove, clearAll, notify, sync]);

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}
