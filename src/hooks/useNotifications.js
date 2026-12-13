import { useContext } from 'react';
import { NotificationContext } from '../context/NotificationContext.jsx';

const FALLBACK = {
  notifications: [],
  unreadCount: 0,
  markRead: () => {},
  markAllRead: () => {},
  remove: () => {},
  clearAll: () => {},
  notify: () => null,
  refresh: () => {},
};

export function useNotifications() {
  return useContext(NotificationContext) || FALLBACK;
}
