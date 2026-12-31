import React from 'react';
import { Bell, CheckCheck, Megaphone } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { AnnouncementDoc, NotificationDoc, SupportedLang } from '../types/sowchat';
import { markNotificationRead } from '../services/firestoreService';
import { formatMessageTime } from '../utils/validation';

interface NotificationsViewProps {
  t: Translations;
  lang: SupportedLang;
  notifications: NotificationDoc[];
  announcements: AnnouncementDoc[];
  onOpenConversation: (convId: string) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  t,
  lang,
  notifications,
  announcements,
  onOpenConversation,
}) => {
  const sortedNotifs = [...notifications].sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt))
  );
  const unread = sortedNotifs.filter((n) => !n.read);

  const handleMarkAll = async () => {
    await Promise.all(unread.map((n) => markNotificationRead(n.id)));
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#090D16] p-6 pb-24 lg:pb-8">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex items-center justify-between gap-4">
          <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
            {t.notifications}
          </h1>
          {unread.length > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAll()}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-4 h-4" />
              {t.markAllRead}
            </button>
          )}
        </div>

        {/* Official announcements */}
        {announcements.length > 0 && (
          <section>
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              {t.officialAnnouncements}
            </h2>
            <div className="space-y-3">
              {announcements.map((a) => (
                <article
                  key={a.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <Megaphone className="w-4 h-4 text-violet-700 dark:text-violet-400 shrink-0" />
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {a.title}
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      {a.priority === 'important' ? `${t.important} · ` : ''}
                      {formatMessageTime(a.createdAt, lang)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{a.body}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Activity feed */}
        <section>
          {sortedNotifs.length === 0 ? (
            <div className="py-14 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
              <Bell className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <p className="text-sm text-slate-600 dark:text-slate-400">{t.noNotifications}</p>
            </div>
          ) : (
            <ul className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
              {sortedNotifs.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.read) void markNotificationRead(n.id);
                      if (n.linkConversationId) onOpenConversation(n.linkConversationId);
                    }}
                    className={`w-full px-4 py-3.5 text-start flex items-start justify-between gap-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                      !n.read ? 'bg-blue-50/50 dark:bg-violet-500/10' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {n.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">{n.body}</p>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      {formatMessageTime(n.createdAt, lang)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
