import React, { useState } from 'react';
import { Bot, MessageSquare, Plus, Sparkles, UserPlus, Users, X } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { SupportedLang, UserPublic } from '../types/sowchat';
import {
  normalizePhoneDigits,
  partitionContacts,
  type LocalContact,
} from '../utils/contactsAndCalls';
import { Avatar } from './Avatar';

interface FloatingPlusMenuProps {
  t: Translations;
  lang: SupportedLang;
  currentUser: UserPublic;
  directoryUsers: UserPublic[];
  onStartDirectChat: (user: UserPublic) => void;
  onOpenAiAssistant: () => void;
}

export const FloatingPlusMenu: React.FC<FloatingPlusMenuProps> = ({
  t,
  currentUser,
  directoryUsers,
  onStartDirectChat,
  onOpenAiAssistant,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showContactsModal, setShowContactsModal] = useState(false);
  const [showCreateContactModal, setShowCreateContactModal] = useState(false);

  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const [localContacts, setLocalContacts] = useState<LocalContact[]>(() => {
    try {
      const stored = localStorage.getItem(`sowchat_local_contacts_${currentUser.uid}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    const phone = newPhone.trim();
    if (!name || !phone) return;

    const targetDigits = normalizePhoneDigits(phone);
    const matchedUser = directoryUsers.find(
      (u) => u.publicPhone && normalizePhoneDigits(u.publicPhone) === targetDigits
    );

    const newEntry: LocalContact = {
      id: `lc_${Date.now()}`,
      name,
      phone,
      isSowChat: Boolean(matchedUser),
      user: matchedUser,
    };

    const updated = [newEntry, ...localContacts];
    setLocalContacts(updated);
    try {
      localStorage.setItem(`sowchat_local_contacts_${currentUser.uid}`, JSON.stringify(updated));
    } catch {
      // ignore storage quota errors
    }

    setNewName('');
    setNewPhone('');
    setShowCreateContactModal(false);
  };

  const { sowChatContacts, otherContacts } = partitionContacts(
    directoryUsers,
    localContacts,
    currentUser.uid
  );

  return (
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-30"
        />
      )}

      {/* Floating stack above mobile bottom nav: AI Assistant ON TOP, square '+' BELOW */}
      <div className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 flex flex-col items-center gap-3">
        {/* AI Assistant Button directly above the '+' button */}
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            onOpenAiAssistant();
          }}
          aria-label="Assistant IA Meta SowChat"
          title="Assistant IA"
          className="group relative w-12 h-12 rounded-full bg-gradient-to-tr from-sky-500 via-indigo-600 to-fuchsia-600 text-white flex items-center justify-center shadow-lg border-2 border-white/90 dark:border-slate-800 hover:scale-105 active:scale-95 transition-transform"
        >
          <Bot className="w-5 h-5" />
          <Sparkles className="w-3 h-3 text-amber-200 absolute -top-0.5 -right-0.5" />
          <span className="sr-only">Assistant IA</span>
        </button>

        {/* Framed Square '+' Button with strictly 2 functions */}
        <div className="relative">
          {isOpen && (
            <div className="absolute bottom-16 right-0 w-64 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-2xl shadow-2xl p-2 space-y-1 mb-2">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setShowContactsModal(true);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-2.5 transition-colors text-start"
              >
                <Users className="w-4 h-4 text-blue-800 dark:text-violet-400 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate">Tous les contacts</p>
                  <p className="text-[10px] text-slate-400 font-normal">Téléphone & SowChat</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setShowCreateContactModal(true);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-2.5 transition-colors text-start"
              >
                <UserPlus className="w-4 h-4 text-blue-800 dark:text-violet-400 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate">Enregistrer un contact</p>
                  <p className="text-[10px] text-slate-400 font-normal">Ajouter une personne</p>
                </div>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            aria-label="Ouvrir le menu contacts"
            aria-expanded={isOpen}
            className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-900 via-indigo-800 to-violet-700 hover:from-blue-800 hover:to-violet-600 text-white flex items-center justify-center shadow-2xl border-2 border-white/85 dark:border-indigo-300/40 transition-transform active:scale-95"
          >
            <Plus className={`w-7 h-7 transition-transform ${isOpen ? 'rotate-45' : ''}`} />
          </button>
        </div>
      </div>

      {/* Contacts Modal: SowChat users on top, dividing line, phone contacts on bottom */}
      {showContactsModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-indigo-100 dark:border-slate-800">
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-800 dark:text-violet-400" />
                <span>Tous les contacts</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowContactsModal(false)}
                aria-label={t.close}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-5 pr-1">
              {/* Top Section: Contacts using SowChat */}
              <div>
                <p className="text-[11px] font-semibold text-indigo-900 dark:text-indigo-300 uppercase tracking-wider mb-2">
                  Utilisent SowChat ({sowChatContacts.length})
                </p>
                {sowChatContacts.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2">Aucun utilisateur SowChat trouvé.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {sowChatContacts.map((user) => (
                      <li key={user.uid}>
                        <button
                          type="button"
                          onClick={() => {
                            setShowContactsModal(false);
                            onStartDirectChat(user);
                          }}
                          className="w-full px-3 py-2.5 rounded-xl bg-indigo-50/70 dark:bg-slate-800/70 hover:bg-indigo-100/80 dark:hover:bg-slate-800 flex items-center justify-between gap-3 text-start transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar name={user.fullName} src={user.photoUrl} size="sm" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {user.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {user.country || 'SowChat'} {user.publicPhone ? `· ${user.publicPhone}` : ''}
                              </p>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-blue-900 text-white text-[11px] font-semibold shrink-0 inline-flex items-center gap-1">
                            <MessageSquare className="w-3.5 h-3.5" /> Parler
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Dividing Line */}
              <hr className="border-indigo-200 dark:border-slate-700" />

              {/* Bottom Section: Phone mobile contacts not using SowChat */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    N’utilisent pas SowChat ({otherContacts.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowContactsModal(false);
                      setShowCreateContactModal(true);
                    }}
                    className="text-[11px] font-semibold text-blue-700 dark:text-violet-400 hover:underline"
                  >
                    + Enregistrer
                  </button>
                </div>
                {otherContacts.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2">Aucun autre contact mobile enregistré.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {otherContacts.map((c) => (
                      <li key={c.id} className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/40 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={c.name} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {c.name}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                              {c.phone}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-300 bg-slate-200 dark:bg-slate-700 px-2 py-0.5 rounded-md shrink-0">
                          Mobile
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Register Contact Modal */}
      {showCreateContactModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Enregistrer un contact
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateContactModal(false)}
                aria-label={t.close}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveContact} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nom complet
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex: Mamadou Sow"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-800/25"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Numéro de téléphone
                </label>
                <input
                  type="tel"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Ex: +224 620 00 00 00"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-800/25 font-mono"
                />
              </div>
              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateContactModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold shadow-sm"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
