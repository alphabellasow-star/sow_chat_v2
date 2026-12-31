import React, { useEffect, useState } from 'react';
import { Camera, Check, Lock, X } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { Conversation, UserPublic } from '../types/sowchat';
import { createGroupConversation, searchUsersDirectory } from '../services/firestoreService';
import { compressImageToDataUrl } from '../utils/media';
import { Avatar } from './Avatar';

interface GroupCreateModalProps {
  t: Translations;
  currentUser: UserPublic;
  initialMember: UserPublic;
  onClose: () => void;
  onCreated: (conv: Conversation) => void;
}

export const GroupCreateModal: React.FC<GroupCreateModalProps> = ({
  t,
  currentUser,
  initialMember,
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [adminOnlySend, setAdminOnlySend] = useState(false);
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set([initialMember.uid]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void searchUsersDirectory('').then((list) => {
      setUsers(list.filter((u) => u.uid !== currentUser.uid && u.uid !== initialMember.uid));
    });
  }, [currentUser.uid, initialMember.uid]);

  const toggle = (uid: string) => {
    if (uid === initialMember.uid) return; // Founding second member is required (min 2 people)
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageToDataUrl(file, 320, 0.72);
      setPhotoUrl(url);
    } catch {
      setError('Image invalide.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Veuillez saisir un nom de groupe.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const extraUsers = users.filter((u) => selectedIds.has(u.uid));
      const conv = await createGroupConversation({
        creator: currentUser,
        name: name.trim(),
        description: description.trim(),
        photoUrl,
        adminOnlySend,
        members: [initialMember, ...extraUsers],
      });
      onCreated(conv);
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Erreur lors de la création du groupe.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.createGroup}
        className="w-full max-w-md bg-white dark:bg-[#0f1730] border border-indigo-200 dark:border-indigo-800 rounded-3xl p-6 max-h-[90vh] overflow-y-auto shadow-2xl animate-sow-in"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white truncate">
              {t.createGroupWith} {initialMember.fullName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Minimum 2 membres requis (vous et {initialMember.fullName}).
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={t.close} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        {error && <p className="text-xs text-red-700 dark:text-red-300 mb-3">{error}</p>}

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="flex items-center gap-4">
            <label className="w-14 h-14 rounded-full bg-indigo-50 dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 overflow-hidden flex items-center justify-center cursor-pointer shrink-0">
              {photoUrl ? (
                <img src={photoUrl} alt="Groupe" className="w-full h-full object-cover" />
              ) : (
                <Camera className="w-5 h-5 text-indigo-500" />
              )}
              <input type="file" accept="image/*" onChange={handlePhoto} className="sr-only" />
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.groupName}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-indigo-50/60 dark:bg-slate-800 border border-indigo-200/70 dark:border-slate-700 text-sm"
            />
          </div>

          <textarea
            rows={2}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={`${t.groupDesc} (${t.optional})`}
            className="w-full px-3.5 py-2.5 rounded-xl bg-indigo-50/60 dark:bg-slate-800 border border-indigo-200/70 dark:border-slate-700 text-sm resize-none"
          />

          <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <span>{t.adminOnlySend}</span>
            <input
              type="checkbox"
              checked={adminOnlySend}
              onChange={(e) => setAdminOnlySend(e.target.checked)}
              className="w-4 h-4 accent-blue-800"
            />
          </label>

          {/* Locked-in founding friend */}
          <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar name={initialMember.fullName} src={initialMember.photoUrl} size="xs" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {initialMember.fullName}
                </p>
                <p className="text-[11px] text-indigo-700 dark:text-indigo-300 truncate">
                  {initialMember.country || 'Membre fondateur'}
                </p>
              </div>
            </div>
            <Lock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-300 shrink-0" />
          </div>

          {users.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                Ajouter d’autres membres ({selectedIds.size + 1} au total)
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1 border border-indigo-200/70 dark:border-slate-800 rounded-xl p-2">
                {users.map((u) => {
                  const picked = selectedIds.has(u.uid);
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => toggle(u.uid)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start transition-colors ${
                        picked ? 'bg-blue-700/10 dark:bg-violet-500/20' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={u.fullName} src={u.photoUrl} size="xs" />
                        <div className="min-w-0">
                          <span className="text-xs font-medium text-slate-900 dark:text-white block truncate">
                            {u.fullName}
                          </span>
                          {u.country && (
                            <span className="text-[10px] text-slate-400 block truncate">{u.country}</span>
                          )}
                        </div>
                      </div>
                      {picked && <Check className="w-4 h-4 text-blue-800 dark:text-violet-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-indigo-200 dark:border-slate-700 text-sm font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 hover:from-blue-700 hover:to-violet-600 text-white text-sm font-semibold disabled:opacity-60"
            >
              {busy ? t.loading : t.createGroup}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
