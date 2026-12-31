import React, { useEffect, useState } from 'react';
import { Ban, Flag, MessageSquare, Phone, Search, Users, Video, X } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { CallType, UserPublic } from '../types/sowchat';
import { searchUsersDirectory } from '../services/firestoreService';
import { projectPublicUser } from '../utils/validation';
import { Avatar } from './Avatar';

interface DirectoryViewProps {
  t: Translations;
  currentUser: UserPublic;
  blockedUserIds: string[];
  onStartChat: (user: UserPublic) => void;
  onCreateGroupWith: (user: UserPublic) => void;
  onStartCall: (type: CallType, calleeIds: string[], isGroup: boolean) => void;
  onToggleBlock: (targetUid: string) => void;
  onReport: (user: UserPublic) => void;
}

export const DirectoryView: React.FC<DirectoryViewProps> = ({
  t,
  currentUser,
  blockedUserIds,
  onStartChat,
  onCreateGroupWith,
  onStartCall,
  onToggleBlock,
  onReport,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<UserPublic | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void searchUsersDirectory(query)
      .then((list) => {
        if (!cancelled) {
          setResults(list.filter((u) => u.uid !== currentUser.uid).map(projectPublicUser));
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, currentUser.uid]);

  return (
    <div className="h-full overflow-y-auto sow-app-bg p-6 pb-24 lg:pb-8">
      <div className="max-w-3xl mx-auto">
        <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white mb-1">
          {t.membersOnSowChat}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          {t.searchUsersPlaceholder}
        </p>

        <div className="relative mb-6">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchUsersPlaceholder}
            aria-label={t.searchUsersPlaceholder}
            className="w-full pl-11 pr-4 py-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-indigo-200/80 dark:border-indigo-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/30 shadow-sm"
          />
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">{t.loading}</p>
        ) : results.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
            Aucun utilisateur trouvé pour cette recherche.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {results.map((u) => (
              <div
                key={u.uid}
                className="bg-white/85 dark:bg-[#0f1730]/85 backdrop-blur-sm border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => setSelected(u)}
                  className="flex items-center gap-3 min-w-0 text-start flex-1"
                >
                  <Avatar name={u.fullName} src={u.photoUrl} size="md" />
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {u.fullName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {u.country || 'Membre SowChat'}
                    </p>
                    {u.phoneVisible && u.publicPhone && (
                      <p className="text-[11px] font-mono text-slate-400 truncate">{u.publicPhone}</p>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onStartChat(u)}
                  aria-label={`${t.chats} ${u.fullName}`}
                  className="p-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 hover:from-blue-700 hover:to-violet-600 text-white shrink-0"
                >
                  <MessageSquare className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Public profile modal with Create Group With button */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#0f1730] border border-indigo-200 dark:border-indigo-800 rounded-3xl p-6 text-center relative shadow-2xl animate-sow-in">
            <button
              type="button"
              aria-label={t.close}
              onClick={() => setSelected(null)}
              className="absolute right-4 top-4 p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex justify-center mb-3">
              <Avatar name={selected.fullName} src={selected.photoUrl} size="xl" />
            </div>
            <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
              {selected.fullName}
            </h2>
            <p className="text-xs text-violet-700 dark:text-violet-300 mb-2">
              {selected.country || 'Membre SowChat'}
            </p>
            {selected.bio && (
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-3">{selected.bio}</p>
            )}
            {selected.phoneVisible && selected.publicPhone && (
              <p className="text-xs font-mono text-slate-500 mb-4">{selected.publicPhone}</p>
            )}

            <div className="grid grid-cols-3 gap-2 mb-3">
              <button
                type="button"
                onClick={() => {
                  onStartChat(selected);
                  setSelected(null);
                }}
                className="py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-xs font-semibold flex flex-col items-center gap-1"
              >
                <MessageSquare className="w-4 h-4" /> {t.chats}
              </button>
              <button
                type="button"
                onClick={() => {
                  onStartCall('audio', [selected.uid], false);
                  setSelected(null);
                }}
                className="py-2.5 rounded-xl bg-indigo-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold flex flex-col items-center gap-1"
              >
                <Phone className="w-4 h-4" /> Audio
              </button>
              <button
                type="button"
                onClick={() => {
                  onStartCall('video', [selected.uid], false);
                  setSelected(null);
                }}
                className="py-2.5 rounded-xl bg-indigo-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold flex flex-col items-center gap-1"
              >
                <Video className="w-4 h-4" /> Vidéo
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const target = selected;
                setSelected(null);
                onCreateGroupWith(target);
              }}
              className="w-full mb-4 py-2.5 px-3 rounded-xl bg-indigo-100/80 dark:bg-violet-950/60 border border-indigo-200 dark:border-violet-800 text-indigo-950 dark:text-indigo-100 text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <Users className="w-4 h-4" />
              {t.createGroupWith} {selected.fullName}
            </button>

            <div className="flex gap-2 pt-3 border-t border-indigo-200/70 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onToggleBlock(selected.uid)}
                className="flex-1 py-2 rounded-xl border border-indigo-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center justify-center gap-1.5"
              >
                <Ban className="w-3.5 h-3.5" />
                {blockedUserIds.includes(selected.uid) ? t.unblock : t.block}
              </button>
              <button
                type="button"
                onClick={() => {
                  onReport(selected);
                  setSelected(null);
                }}
                className="flex-1 py-2 rounded-xl bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Flag className="w-3.5 h-3.5" />
                {t.report}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
