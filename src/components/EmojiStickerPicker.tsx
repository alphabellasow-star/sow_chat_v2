import React, { useMemo, useState } from 'react';
import { Clock, Plus, Search, Smile, Sparkles, X } from 'lucide-react';
import {
  ALL_STICKERS,
  EMOJI_CATEGORIES,
  STICKER_PACKS,
  loadCustomStickers,
  loadRecentEmojis,
  saveCustomSticker,
  searchEmojis,
  type SowSticker,
  type StickerMotif,
} from '../data/emojisAndStickers';
import { StickerGraphic } from './StickerGraphic';

interface EmojiStickerPickerProps {
  uid: string;
  mode?: 'composer' | 'reaction';
  initialTab?: 'emojis' | 'stickers';
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker?: (sticker: SowSticker) => void;
  onClose: () => void;
}

export const EmojiStickerPicker: React.FC<EmojiStickerPickerProps> = ({
  uid,
  mode = 'composer',
  initialTab = 'emojis',
  onSelectEmoji,
  onSelectSticker,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'emojis' | 'stickers'>(
    mode === 'reaction' ? 'emojis' : initialTab
  );
  const [emojiSearch, setEmojiSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<'recents' | 'smileys' | 'gestures' | 'celebration' | 'nature'>('smileys');
  const [activePack, setActivePack] = useState<'all' | 'greetings' | 'reactions' | 'celebrate' | 'custom' | 'create'>('all');

  // Custom sticker builder state
  const [customLabel, setCustomLabel] = useState('Mon Sticker');
  const [customBadge, setCustomBadge] = useState('SOWCHAT');
  const [customMotif, setCustomMotif] = useState<StickerMotif>('star');
  const [customPrimary, setCustomPrimary] = useState('#1E3A8A');
  const [customSecondary, setCustomSecondary] = useState('#7C3AED');

  const [customStickersList, setCustomStickersList] = useState<SowSticker[]>(() => loadCustomStickers(uid));

  const recentEmojis = useMemo(() => loadRecentEmojis(uid), [uid]);

  const displayedEmojis = useMemo(() => {
    if (emojiSearch.trim()) {
      return searchEmojis(emojiSearch).map((e) => e.emoji);
    }
    if (activeCategory === 'recents') {
      return recentEmojis;
    }
    const cat = EMOJI_CATEGORIES.find((c) => c.id === activeCategory);
    return cat ? cat.items.map((e) => e.emoji) : [];
  }, [emojiSearch, activeCategory, recentEmojis]);

  const displayedStickers = useMemo(() => {
    if (activePack === 'all') return ALL_STICKERS;
    if (activePack === 'custom') return customStickersList;
    if (activePack === 'create') return [];
    return STICKER_PACKS.find((p) => p.id === activePack)?.stickers || [];
  }, [activePack, customStickersList]);

  const handleCreateSticker = (e: React.FormEvent) => {
    e.preventDefault();
    const newSticker: SowSticker = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      packId: 'greetings',
      label: customLabel.trim() || 'Mon Sticker',
      badgeText: (customBadge.trim() || 'STICKER').toUpperCase().slice(0, 12),
      primaryColor: customPrimary,
      secondaryColor: customSecondary,
      accentColor: '#FDE047',
      motif: customMotif,
    };
    const updated = saveCustomSticker(uid, newSticker);
    setCustomStickersList(updated);
    setActivePack('custom');
  };

  return (
    <div
      className="mb-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200/90 dark:border-slate-700 shadow-xl overflow-hidden animate-sow-in"
      role="dialog"
      aria-label={mode === 'reaction' ? 'Choisir une réaction emoji' : 'Émojis et Stickers'}
    >
      {/* Top tabs */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-50/90 dark:bg-slate-800/80 border-b border-slate-200/80 dark:border-slate-700/80 gap-2">
        {mode === 'composer' ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('emojis')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors min-h-[34px] ${
                activeTab === 'emojis'
                  ? 'bg-blue-900 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              <Smile className="w-3.5 h-3.5" />
              <span>Émojis</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('stickers')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors min-h-[34px] ${
                activeTab === 'stickers'
                  ? 'bg-violet-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Stickers</span>
            </button>
          </div>
        ) : (
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
            <Smile className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            <span>Réagir avec un emoji</span>
          </span>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {activeTab === 'emojis' ? (
        <div className="p-2.5 space-y-2">
          {/* Keyword search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={emojiSearch}
              onChange={(e) => setEmojiSearch(e.target.value)}
              placeholder="Rechercher un emoji (ex: coeur, rire, merci)..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/30"
            />
          </div>

          {/* Category strip (hidden while searching) */}
          {!emojiSearch.trim() && (
            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveCategory('recents')}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors ${
                  activeCategory === 'recents'
                    ? 'bg-indigo-100 dark:bg-violet-900/50 text-blue-900 dark:text-violet-200 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Récents</span>
              </button>
              {EMOJI_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors ${
                    activeCategory === cat.id
                      ? 'bg-indigo-100 dark:bg-violet-900/50 text-blue-900 dark:text-violet-200 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Emoji grid */}
          <div className="max-h-52 overflow-y-auto grid grid-cols-7 sm:grid-cols-9 gap-1 pr-0.5">
            {displayedEmojis.length === 0 ? (
              <p className="col-span-full py-6 text-center text-xs text-slate-400">
                Aucun emoji trouvé pour « {emojiSearch} »
              </p>
            ) : (
              displayedEmojis.map((emoji, idx) => (
                <button
                  key={`${emoji}-${idx}`}
                  type="button"
                  onClick={() => onSelectEmoji(emoji)}
                  aria-label={`Emoji ${emoji}`}
                  className="h-10 rounded-xl text-2xl flex items-center justify-center hover:bg-indigo-50 dark:hover:bg-slate-800 active:scale-95 transition-transform"
                >
                  {emoji}
                </button>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="p-2.5 space-y-2">
          {/* Sticker pack & creator tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActivePack('all')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-colors ${
                activePack === 'all'
                  ? 'bg-violet-100 dark:bg-violet-900/50 text-violet-900 dark:text-violet-200 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Tous
            </button>
            {STICKER_PACKS.map((pack) => (
              <button
                key={pack.id}
                type="button"
                onClick={() => setActivePack(pack.id)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-colors ${
                  activePack === pack.id
                    ? 'bg-violet-100 dark:bg-violet-900/50 text-violet-900 dark:text-violet-200 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {pack.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActivePack('custom')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-colors inline-flex items-center gap-1 ${
                activePack === 'custom'
                  ? 'bg-violet-100 dark:bg-violet-900/50 text-violet-900 dark:text-violet-200 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              🎨 Mes stickers ({customStickersList.length})
            </button>
            <button
              type="button"
              onClick={() => setActivePack('create')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-colors inline-flex items-center gap-1 ${
                activePack === 'create'
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'bg-indigo-50 dark:bg-slate-800 text-blue-700 dark:text-sky-300 hover:bg-indigo-100'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Créer un sticker</span>
            </button>
          </div>

          {activePack === 'create' ? (
            <form onSubmit={handleCreateSticker} className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-white">Créer votre sticker personnalisé</span>
                <div className="w-16 h-16 bg-white dark:bg-slate-900 rounded-2xl p-1 shadow-sm flex items-center justify-center">
                  <StickerGraphic
                    sticker={{
                      id: 'preview',
                      packId: 'greetings',
                      label: customLabel,
                      badgeText: customBadge,
                      primaryColor: customPrimary,
                      secondaryColor: customSecondary,
                      accentColor: '#FDE047',
                      motif: customMotif,
                    }}
                    size="sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">Texte du badge</label>
                  <input
                    type="text"
                    maxLength={12}
                    value={customBadge}
                    onChange={(e) => setCustomBadge(e.target.value)}
                    placeholder="Ex: SUPER"
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">Description</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="Ex: C'est génial !"
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">Modèle icône</label>
                  <select
                    value={customMotif}
                    onChange={(e) => setCustomMotif(e.target.value as StickerMotif)}
                    className="w-full px-2 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="star">⭐ Étoile</option>
                    <option value="heart">❤️ Cœur</option>
                    <option value="fire">🔥 Feu</option>
                    <option value="thumb">👍 Pouce</option>
                    <option value="party">🎉 Fête</option>
                    <option value="laugh">😂 Rire</option>
                    <option value="rocket">🚀 Fusée</option>
                    <option value="trophy">🏆 Trophée</option>
                    <option value="coffee">☕ Café</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">Couleur 1</label>
                  <input
                    type="color"
                    value={customPrimary}
                    onChange={(e) => setCustomPrimary(e.target.value)}
                    className="w-full h-8 rounded-xl cursor-pointer bg-transparent border-0"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">Couleur 2</label>
                  <input
                    type="color"
                    value={customSecondary}
                    onChange={(e) => setCustomSecondary(e.target.value)}
                    className="w-full h-8 rounded-xl cursor-pointer bg-transparent border-0"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-gradient-to-r from-blue-900 to-violet-700 hover:from-blue-800 hover:to-violet-600 text-white font-bold text-xs shadow-md transition-all active:scale-95"
              >
                Créer et sauvegarder le sticker
              </button>
            </form>
          ) : displayedStickers.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">Aucun sticker personnel pour le moment.</p>
              <button
                type="button"
                onClick={() => setActivePack('create')}
                className="px-3 py-1.5 rounded-xl bg-blue-900 text-white text-xs font-semibold"
              >
                Créer mon premier sticker
              </button>
            </div>
          ) : (
            /* Stickers grid */
            <div className="max-h-56 overflow-y-auto grid grid-cols-4 sm:grid-cols-6 gap-2 pr-0.5">
              {displayedStickers.map((stk) => (
                <button
                  key={stk.id}
                  type="button"
                  onClick={() => onSelectSticker?.(stk)}
                  title={stk.label}
                  aria-label={`Envoyer le sticker ${stk.label}`}
                  className="p-1 rounded-2xl hover:bg-indigo-50 dark:hover:bg-slate-800 active:scale-95 transition-transform flex flex-col items-center justify-center relative group"
                >
                  <StickerGraphic sticker={stk} size="sm" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
