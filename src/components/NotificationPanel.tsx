import React from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import type { NotificationItem } from '../types/ledger';
import { formatDateTime } from '../utils/crypto';

interface NotificationPanelProps {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  title?: string;
}

export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  notifications,
  onMarkRead,
  onMarkAllRead,
  title = 'Notifications',
}) => {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="bg-white border border-[#DFE7E2] rounded-2xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#DFE7E2] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Bell className="w-5 h-5 text-[#15803D]" />
          <h3 className="text-lg font-bold text-[#0F2117]">{title}</h3>
          <span className="text-sm text-[#4C6256] tabular-nums">· {unreadCount} unread</span>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[#15803D] hover:bg-[#EFFAF3] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-base font-medium text-[#0F2117]">No notifications yet</p>
          <p className="text-sm text-[#4C6256] mt-1">
            Updates about debts, payments, and store status will appear here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#DFE7E2]">
          {notifications.map((item) => (
            <div
              key={item.id}
              className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                item.isRead ? 'bg-white' : 'bg-[#F3FAF6]'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-sm font-semibold ${item.isRead ? 'text-[#0F2117]' : 'text-[#14532D]'}`}>
                    {item.title}
                  </span>
                  <span className="text-xs text-[#4C6256]">·</span>
                  <span className="text-xs text-[#4C6256] capitalize">{item.kind}</span>
                  {!item.isRead && (
                    <>
                      <span className="text-xs text-[#4C6256]">·</span>
                      <span className="text-xs font-semibold text-[#15803D]">Unread</span>
                    </>
                  )}
                </div>
                <p className="text-sm text-[#4C6256] leading-relaxed">{item.message}</p>
                <p className="text-xs text-[#667A6F] tabular-nums">{formatDateTime(item.createdAt)}</p>
              </div>
              {!item.isRead && (
                <button
                  type="button"
                  onClick={() => onMarkRead(item.id)}
                  className="px-3 py-2 text-xs font-medium text-[#15803D] bg-white border border-[#DFE7E2] rounded-lg hover:bg-[#EFFAF3] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
