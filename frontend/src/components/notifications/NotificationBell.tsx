import { useEffect, useRef } from 'react';
import { Bell, Check, CheckCheck, Trash2, X, MessageSquare, UserPlus, ArrowRightLeft, Clock, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotificationStore } from '../../stores/notificationStore';
import type { Notification } from '../../services/notifications';

function formatTimeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function getNotificationIcon(type: string) {
  switch (type) {
    case 'MENTION': return <MessageSquare className="h-4 w-4 text-blue-500" />;
    case 'ASSIGNMENT': return <UserPlus className="h-4 w-4 text-green-500" />;
    case 'UNASSIGNMENT': return <UserPlus className="h-4 w-4 text-gray-400" />;
    case 'STATUS_CHANGE': return <ArrowRightLeft className="h-4 w-4 text-purple-500" />;
    case 'DUE_DATE_APPROACHING': return <Clock className="h-4 w-4 text-yellow-500" />;
    case 'DUE_DATE_PASSED': return <AlertCircle className="h-4 w-4 text-red-500" />;
    case 'COMMENT_REPLY': return <MessageSquare className="h-4 w-4 text-indigo-500" />;
    case 'COMMENT_ON_ITEM': return <MessageSquare className="h-4 w-4 text-gray-500" />;
    default: return <Bell className="h-4 w-4 text-gray-400" />;
  }
}

function NotificationItem({ notification, onNavigate }: { notification: Notification; onNavigate: (n: Notification) => void }) {
  const { markAsRead, deleteNotification } = useNotificationStore();

  return (
    <div
      className={`group flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors ${
        notification.isRead ? 'bg-white hover:bg-gray-50' : 'bg-blue-50/50 hover:bg-blue-50'
      }`}
      onClick={() => onNavigate(notification)}
    >
      {/* Icon */}
      <div className="mt-0.5 flex-shrink-0">
        {getNotificationIcon(notification.type)}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p className={`text-sm ${notification.isRead ? 'text-gray-700' : 'text-gray-900 font-medium'}`}>
          {notification.title}
        </p>
        {notification.body && (
          <p className="text-xs text-gray-500 mt-0.5 truncate">{notification.body}</p>
        )}
        <p className="text-xs text-gray-400 mt-1">{formatTimeAgo(notification.createdAt)}</p>
      </div>

      {/* Actions */}
      <div className="flex-shrink-0 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        {!notification.isRead && (
          <button
            onClick={(e) => { e.stopPropagation(); markAsRead(notification.id); }}
            className="p-1 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600"
            title="Mark as read"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          onClick={(e) => { e.stopPropagation(); deleteNotification(notification.id); }}
          className="p-1 rounded hover:bg-gray-200 text-gray-400 hover:text-red-500"
          title="Remove"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Unread dot */}
      {!notification.isRead && (
        <div className="flex-shrink-0 mt-2">
          <div className="h-2 w-2 rounded-full bg-blue-500" />
        </div>
      )}
    </div>
  );
}

export default function NotificationBell() {
  const navigate = useNavigate();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const {
    notifications,
    unreadCount,
    hasMore,
    isLoading,
    isOpen,
    toggleOpen,
    setOpen,
    fetchNotifications,
    fetchUnreadCount,
    markAllAsRead,
  } = useNotificationStore();

  // Fetch unread count on mount and poll every 30s
  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  // Fetch notifications when dropdown opens
  useEffect(() => {
    if (isOpen) {
      fetchNotifications(true);
    }
  }, [isOpen, fetchNotifications]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen, setOpen]);

  const handleNavigate = (n: Notification) => {
    if (!n.isRead) {
      useNotificationStore.getState().markAsRead(n.id);
    }
    setOpen(false);
    if (n.boardId) {
      navigate(`/project/${n.boardId}`);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell button */}
      <button
        onClick={toggleOpen}
        className="relative p-2 rounded-lg hover:bg-gray-100 transition-colors"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5 text-gray-600" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-red-500 rounded-full">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-96 max-h-[480px] bg-white rounded-xl shadow-xl border border-gray-200 overflow-hidden z-50">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-900">Notifications</h3>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  onClick={markAllAsRead}
                  className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded hover:bg-gray-100"
              >
                <X className="h-4 w-4 text-gray-400" />
              </button>
            </div>
          </div>

          {/* Notification list */}
          <div className="overflow-y-auto max-h-[400px] divide-y divide-gray-50">
            {notifications.length === 0 && !isLoading && (
              <div className="py-12 text-center">
                <Bell className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm text-gray-500">No notifications yet</p>
              </div>
            )}

            {notifications.map((n) => (
              <NotificationItem key={n.id} notification={n} onNavigate={handleNavigate} />
            ))}

            {hasMore && (
              <button
                onClick={() => fetchNotifications()}
                disabled={isLoading}
                className="w-full py-3 text-sm text-blue-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                {isLoading ? 'Loading...' : 'Load more'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
