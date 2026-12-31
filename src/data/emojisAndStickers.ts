import type { ChatMessage } from '../types/sowchat';
import { formatDuration } from '../utils/validation';

export interface EmojiItem {
  emoji: string;
  keywords: string;
}

export interface EmojiCategory {
  id: 'smileys' | 'gestures' | 'celebration' | 'nature';
  label: string;
  icon: string;
  items: EmojiItem[];
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Visages',
    icon: '😊',
    items: [
      { emoji: '😊', keywords: 'sourire content heureux smile happy' },
      { emoji: '😂', keywords: 'rire larmes mdr lol laugh joy' },
      { emoji: '🤣', keywords: 'rire plie rofl laugh' },
      { emoji: '😍', keywords: 'amour coeur yeux love heart eyes' },
      { emoji: '🥰', keywords: 'amour tendresse coeurs love affection' },
      { emoji: '😘', keywords: 'bisou baiser amour kiss love' },
      { emoji: '😁', keywords: 'grand sourire dent grin happy' },
      { emoji: '😄', keywords: 'joie sourire happy smile' },
      { emoji: '😅', keywords: 'gêne sueur rire relief sweat' },
      { emoji: '😉', keywords: 'clin oeil wink complice' },
      { emoji: '😋', keywords: 'miam délicieux langue yum' },
      { emoji: '😜', keywords: 'fou blague langue wink tongue' },
      { emoji: '🤪', keywords: 'délire fou crazy' },
      { emoji: '😎', keywords: 'cool lunettes soleil style sunglasses' },
      { emoji: '🤩', keywords: 'etoiles waouh star struck' },
      { emoji: '🥳', keywords: 'fete anniversaire celebration party' },
      { emoji: '🤗', keywords: 'calin bras ouverts hug' },
      { emoji: '🤔', keywords: 'penser reflexion doute think' },
      { emoji: '🤫', keywords: 'chut silence secret quiet' },
      { emoji: '🤭', keywords: 'oops rire cache' },
      { emoji: '😏', keywords: 'malin sourire smirk' },
      { emoji: '😌', keywords: 'calme serein paix relieved' },
      { emoji: '😔', keywords: 'triste pensif decu sad' },
      { emoji: '😪', keywords: 'sommeil fatigue sleepy' },
      { emoji: '😴', keywords: 'dormir dodo nuit sleep' },
      { emoji: '🤤', keywords: 'bave envie drool' },
      { emoji: '😷', keywords: 'masque malade sante mask' },
      { emoji: '🤒', keywords: 'fievre malade sick' },
      { emoji: '🤕', keywords: 'blesse bobo hurt' },
      { emoji: '🥶', keywords: 'froid glacer cold' },
      { emoji: '🥵', keywords: 'chaud soleil chaleur hot' },
      { emoji: '🤯', keywords: 'choque explosion tete mind blown' },
      { emoji: '🤠', keywords: 'chapeau cowboy' },
      { emoji: '🥺', keywords: 'supplie mignon yeux please' },
      { emoji: '😢', keywords: 'pleurer larme triste cry sad' },
      { emoji: '😭', keywords: 'sanglot pleurer beaucoup cry sob' },
      { emoji: '😮', keywords: 'surpris bouche ouverte wow' },
      { emoji: '😱', keywords: 'peur choque scream' },
      { emoji: '😨', keywords: 'effraye peur fear' },
      { emoji: '😰', keywords: 'stresse sueur anxious' },
      { emoji: '😤', keywords: 'enerve souffle proud' },
      { emoji: '😡', keywords: 'colere fache rouge angry' },
      { emoji: '🤬', keywords: 'jurer colere furieux furious' },
      { emoji: '😇', keywords: 'ange gentil innocent angel' },
      { emoji: '🤓', keywords: 'lunettes intello geek nerd' },
      { emoji: '🧐', keywords: 'monocle observer inspect' },
      { emoji: '🤐', keywords: 'bouche fermee secret zip' },
      { emoji: '🙄', keywords: 'yeux ciel agace eye roll' },
    ],
  },
  {
    id: 'gestures',
    label: 'Gestes & Cœurs',
    icon: '❤️',
    items: [
      { emoji: '❤️', keywords: 'coeur rouge amour love heart' },
      { emoji: '🧡', keywords: 'coeur orange love heart' },
      { emoji: '💛', keywords: 'coeur jaune amitie love heart' },
      { emoji: '💚', keywords: 'coeur vert espoir love heart' },
      { emoji: '💙', keywords: 'coeur bleu confiance love heart' },
      { emoji: '💜', keywords: 'coeur violet sowchat love heart' },
      { emoji: '🖤', keywords: 'coeur noir love heart' },
      { emoji: '🤍', keywords: 'coeur blanc paix purete love heart' },
      { emoji: '🤎', keywords: 'coeur marron love heart' },
      { emoji: '💔', keywords: 'coeur brise peine broken heart' },
      { emoji: '❤️‍🔥', keywords: 'coeur feu passion fire love' },
      { emoji: '💕', keywords: 'deux coeurs amour love' },
      { emoji: '💖', keywords: 'coeur brillant love sparkle' },
      { emoji: '💘', keywords: 'coeur fleche cupidon love' },
      { emoji: '💝', keywords: 'coeur cadeau ruban gift' },
      { emoji: '👍', keywords: 'pouce haut ok bien oui like thumbs up' },
      { emoji: '👎', keywords: 'pouce bas non dislike thumbs down' },
      { emoji: '🙏', keywords: 'merci priere sil vous plait salam namaste please pray thanks' },
      { emoji: '👏', keywords: 'bravo applaudir felicitation clap' },
      { emoji: '🙌', keywords: 'joie victoire mains leve hooray' },
      { emoji: '🫶', keywords: 'mains coeur amour heart hands' },
      { emoji: '🤝', keywords: 'accord poignee main deal handshake' },
      { emoji: '👋', keywords: 'bonjour salut au revoir coucou wave hello bye' },
      { emoji: '✋', keywords: 'main stop bonjour hand' },
      { emoji: '👌', keywords: 'parfait ok super' },
      { emoji: '🤌', keywords: 'italien chef parfait' },
      { emoji: '✌️', keywords: 'paix victoire deux peace' },
      { emoji: '🤞', keywords: 'chance croise doigts luck' },
      { emoji: '🤟', keywords: 'amour signe rock' },
      { emoji: '🤙', keywords: 'appel telephone cool shaka' },
      { emoji: '💪', keywords: 'force courage muscle fort strong' },
      { emoji: '☝️', keywords: 'un attention doigt point' },
      { emoji: '👆', keywords: 'haut dessus point up' },
      { emoji: '👇', keywords: 'bas dessous point down' },
      { emoji: '👉', keywords: 'droite la right' },
      { emoji: '👈', keywords: 'gauche ici left' },
      { emoji: '✊', keywords: 'poing solidarite force fist' },
      { emoji: '👊', keywords: 'check poing bump' },
      { emoji: '🤲', keywords: 'mains priere invocation doua dua' },
      { emoji: '🫂', keywords: 'etreinte calin soutien hug' },
    ],
  },
  {
    id: 'celebration',
    label: 'Fêtes & Objets',
    icon: '🎉',
    items: [
      { emoji: '🎉', keywords: 'fete confettis bravo celebration party' },
      { emoji: '🎊', keywords: 'fete boule celebration' },
      { emoji: '✨', keywords: 'etoiles magie brillant propre sparkle' },
      { emoji: '🔥', keywords: 'feu chaud top genial fire lit' },
      { emoji: '💯', keywords: 'cent pour cent parfait exact 100' },
      { emoji: '⭐', keywords: 'etoile favori star' },
      { emoji: '🌟', keywords: 'etoile brillante star' },
      { emoji: '⚡', keywords: 'eclair rapide energie turbo lightning' },
      { emoji: '💥', keywords: 'boom explosion choc' },
      { emoji: '🏆', keywords: 'coupe champion victoire trophee trophy' },
      { emoji: '🥇', keywords: 'medaille or premier winner' },
      { emoji: '👑', keywords: 'couronne roi reine chef crown' },
      { emoji: '💎', keywords: 'diamant precieux luxe gem' },
      { emoji: '🎁', keywords: 'cadeau surprise anniversaire gift' },
      { emoji: '🎈', keywords: 'ballon fete anniversaire balloon' },
      { emoji: '🎂', keywords: 'gateau anniversaire cake birthday' },
      { emoji: '🍰', keywords: 'part gateau dessert cake' },
      { emoji: '☕', keywords: 'cafe the matin pause coffee' },
      { emoji: '🍵', keywords: 'the vert menthe tea' },
      { emoji: '🥤', keywords: 'boisson jus soda drink' },
      { emoji: '🍕', keywords: 'pizza repas food' },
      { emoji: '🍗', keywords: 'poulet viande repas food' },
      { emoji: '🍉', keywords: 'pasteque fruit ete watermelon' },
      { emoji: '🥭', keywords: 'mangue fruit tropique mango' },
      { emoji: '🎵', keywords: 'musique note son music' },
      { emoji: '🎶', keywords: 'musique chanson notes music' },
      { emoji: '🎤', keywords: 'micro voix chanter mic' },
      { emoji: '🎧', keywords: 'casque ecouter audio' },
      { emoji: '📱', keywords: 'telephone mobile smartphone' },
      { emoji: '📞', keywords: 'appel telephone call' },
      { emoji: '💬', keywords: 'message bulle chat discussion' },
      { emoji: '📷', keywords: 'photo camera appareil' },
      { emoji: '🎥', keywords: 'video film camera' },
      { emoji: '🚀', keywords: 'fusee lancement rapide rocket' },
      { emoji: '✅', keywords: 'valide oui check ok done' },
      { emoji: '❌', keywords: 'non erreur annuler cross' },
      { emoji: '⚠️', keywords: 'attention alerte warning' },
      { emoji: '🔒', keywords: 'cadenas prive securite lock' },
      { emoji: '🛡️', keywords: 'bouclier protection securite shield' },
      { emoji: '📌', keywords: 'epingle important pin' },
    ],
  },
  {
    id: 'nature',
    label: 'Nature & Monde',
    icon: '🌍',
    items: [
      { emoji: '🌍', keywords: 'terre afrique europe monde globe world' },
      { emoji: '🌎', keywords: 'terre amerique monde globe' },
      { emoji: '🌏', keywords: 'terre asie monde globe' },
      { emoji: '☀️', keywords: 'soleil jour beau temps sun' },
      { emoji: '🌙', keywords: 'lune nuit croissant ramadan moon' },
      { emoji: '🌈', keywords: 'arc en ciel espoir rainbow' },
      { emoji: '☁️', keywords: 'nuage temps cloud' },
      { emoji: '🌧️', keywords: 'pluie averse rain' },
      { emoji: '⛈️', keywords: 'orage eclair storm' },
      { emoji: '🌸', keywords: 'fleur cerisier rose flower' },
      { emoji: '🌺', keywords: 'hibiscus fleur tropique flower' },
      { emoji: '🌻', keywords: 'tournesol fleur soleil sunflower' },
      { emoji: '🌹', keywords: 'rose amour fleur flower' },
      { emoji: '🌷', keywords: 'tulipe fleur printemps' },
      { emoji: '🌴', keywords: 'palmier plage ete palm' },
      { emoji: '🌳', keywords: 'arbre foret nature tree' },
      { emoji: '🍀', keywords: 'trefle chance nature luck' },
      { emoji: '🦁', keywords: 'lion roi courage animal' },
      { emoji: '🦅', keywords: 'aigle oiseau syli eagle' },
      { emoji: '🕊️', keywords: 'colombe paix oiseau peace dove' },
      { emoji: '🦋', keywords: 'papillon joli butterfly' },
      { emoji: '🐝', keywords: 'abeille miel travail bee' },
      { emoji: '🐘', keywords: 'elephant force afrique' },
      { emoji: '🦒', keywords: 'girafe afrique animal' },
      { emoji: '🐎', keywords: 'cheval rapide horse' },
      { emoji: '🐬', keywords: 'dauphin mer ocean dolphin' },
      { emoji: '🐕', keywords: 'chien ami dog' },
      { emoji: '🐈', keywords: 'chat mignon cat' },
      { emoji: '🦜', keywords: 'perroquet oiseau couleur parrot' },
      { emoji: '🍎', keywords: 'pomme fruit sante apple' },
      { emoji: '🍌', keywords: 'banane fruit banana' },
      { emoji: '🍇', keywords: 'raisin fruit grape' },
      { emoji: '🕌', keywords: 'mosquee priere eid ramadan mosque' },
      { emoji: '🛫', keywords: 'avion voyage depart travel' },
      { emoji: '🏠', keywords: 'maison famille foyer home' },
      { emoji: '🕌', keywords: 'mosquee vendredi jumua mosque' },
    ].filter((item, idx, arr) => arr.findIndex((x) => x.emoji === item.emoji) === idx),
  },
];

export const ALL_EMOJIS: EmojiItem[] = EMOJI_CATEGORIES.flatMap((c) => c.items);

export function searchEmojis(query: string): EmojiItem[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return ALL_EMOJIS;
  const terms = needle.split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const matches: EmojiItem[] = [];
  for (const item of ALL_EMOJIS) {
    if (seen.has(item.emoji)) continue;
    const hay = `${item.emoji} ${item.keywords}`.toLowerCase();
    if (terms.every((t) => hay.includes(t))) {
      seen.add(item.emoji);
      matches.push(item);
    }
  }
  return matches;
}

const RECENT_EMOJIS_KEY_PREFIX = 'sowchat_recent_emojis_';
const DEFAULT_RECENTS = ['😊', '😂', '❤️', '🙏', '👍', '🔥', '🎉', '🤝'];

export function loadRecentEmojis(uid: string): string[] {
  if (typeof window === 'undefined' || !uid) return DEFAULT_RECENTS;
  try {
    const raw = localStorage.getItem(`${RECENT_EMOJIS_KEY_PREFIX}${uid}`);
    if (!raw) return DEFAULT_RECENTS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_RECENTS;
    const clean = parsed.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 24);
    return clean.length > 0 ? clean : DEFAULT_RECENTS;
  } catch {
    return DEFAULT_RECENTS;
  }
}

export function recordRecentEmoji(uid: string, emoji: string): string[] {
  const trimmed = emoji.trim();
  if (!trimmed) return loadRecentEmojis(uid);
  const current = loadRecentEmojis(uid);
  const next = [trimmed, ...current.filter((e) => e !== trimmed)].slice(0, 24);
  if (typeof window !== 'undefined' && uid) {
    try {
      localStorage.setItem(`${RECENT_EMOJIS_KEY_PREFIX}${uid}`, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

// ─── SOWCHAT CUSTOM STICKER PACKS ─────────────────────────────────────────────

export type StickerMotif =
  | 'wave'
  | 'heart'
  | 'thumb'
  | 'clap'
  | 'sun'
  | 'moon'
  | 'star'
  | 'muscle'
  | 'laugh'
  | 'love'
  | 'wow'
  | 'fire'
  | 'kiss'
  | 'shh'
  | 'think'
  | 'clock'
  | 'party'
  | 'rocket'
  | 'cake'
  | 'trophy'
  | 'dove'
  | 'welcome'
  | 'meeting'
  | 'coffee';

export interface SowSticker {
  id: string;
  packId: 'greetings' | 'reactions' | 'celebrate';
  label: string;
  badgeText: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  motif: StickerMotif;
}

export interface StickerPack {
  id: 'greetings' | 'reactions' | 'celebrate';
  label: string;
  stickers: SowSticker[];
}

export const STICKER_PACKS: StickerPack[] = [
  {
    id: 'greetings',
    label: 'Salutations',
    stickers: [
      { id: 'stk_salam', packId: 'greetings', label: 'Salam !', badgeText: 'SALAM', primaryColor: '#1E3A8A', secondaryColor: '#6D28D9', accentColor: '#FDE047', motif: 'wave' },
      { id: 'stk_bonjour', packId: 'greetings', label: 'Bonjour !', badgeText: 'BONJOUR', primaryColor: '#0284C7', secondaryColor: '#38BDF8', accentColor: '#FEF08A', motif: 'sun' },
      { id: 'stk_merci', packId: 'greetings', label: 'Merci infiniment', badgeText: 'MERCI', primaryColor: '#059669', secondaryColor: '#10B981', accentColor: '#FDE68A', motif: 'heart' },
      { id: 'stk_top', packId: 'greetings', label: 'C’est top !', badgeText: 'TOP !', primaryColor: '#2563EB', secondaryColor: '#4F46E5', accentColor: '#34D399', motif: 'thumb' },
      { id: 'stk_bravo', packId: 'greetings', label: 'Bravo !', badgeText: 'BRAVO', primaryColor: '#7C3AED', secondaryColor: '#EC4899', accentColor: '#FDE047', motif: 'clap' },
      { id: 'stk_bonne_nuit', packId: 'greetings', label: 'Bonne nuit', badgeText: 'BONNE NUIT', primaryColor: '#1E1B4B', secondaryColor: '#4338CA', accentColor: '#FACC15', motif: 'moon' },
      { id: 'stk_inshaallah', packId: 'greetings', label: 'Incha’Allah', badgeText: 'INCHA’ALLAH', primaryColor: '#0F766E', secondaryColor: '#0D9488', accentColor: '#FDE047', motif: 'star' },
      { id: 'stk_courage', packId: 'greetings', label: 'Force à toi !', badgeText: 'FORCE !', primaryColor: '#B45309', secondaryColor: '#EA580C', accentColor: '#FEF08A', motif: 'muscle' },
    ],
  },
  {
    id: 'reactions',
    label: 'Réactions',
    stickers: [
      { id: 'stk_haha', packId: 'reactions', label: 'Hahaha !', badgeText: 'HAHA !', primaryColor: '#D97706', secondaryColor: '#F59E0B', accentColor: '#FFFFFF', motif: 'laugh' },
      { id: 'stk_amour', packId: 'reactions', label: 'Je t’aime', badgeText: 'AMOUR', primaryColor: '#BE123C', secondaryColor: '#F43F5E', accentColor: '#FBCFE8', motif: 'love' },
      { id: 'stk_wow', packId: 'reactions', label: 'Incroyable !', badgeText: 'WAOUH !', primaryColor: '#6D28D9', secondaryColor: '#9333EA', accentColor: '#67E8F9', motif: 'wow' },
      { id: 'stk_feu', packId: 'reactions', label: 'C’est du feu !', badgeText: 'EN FEU', primaryColor: '#DC2626', secondaryColor: '#F97316', accentColor: '#FEF08A', motif: 'fire' },
      { id: 'stk_bisou', packId: 'reactions', label: 'Gros bisous', badgeText: 'BISOU', primaryColor: '#DB2777', secondaryColor: '#EC4899', accentColor: '#FEF08A', motif: 'kiss' },
      { id: 'stk_chut', packId: 'reactions', label: 'Motus et bouche cousue', badgeText: 'SECRET', primaryColor: '#334155', secondaryColor: '#475569', accentColor: '#38BDF8', motif: 'shh' },
      { id: 'stk_reflexion', packId: 'reactions', label: 'Laisse-moi réfléchir', badgeText: 'HMM…', primaryColor: '#0369A1', secondaryColor: '#0EA5E9', accentColor: '#FDE047', motif: 'think' },
      { id: 'stk_jarrive', packId: 'reactions', label: 'J’arrive tout de suite', badgeText: 'J’ARRIVE', primaryColor: '#4338CA', secondaryColor: '#6366F1', accentColor: '#A7F3D0', motif: 'clock' },
    ],
  },
  {
    id: 'celebrate',
    label: 'Fêtes & Équipe',
    stickers: [
      { id: 'stk_felicitations', packId: 'celebrate', label: 'Félicitations !', badgeText: 'FÉLICITATIONS', primaryColor: '#4F46E5', secondaryColor: '#7C3AED', accentColor: '#FDE047', motif: 'party' },
      { id: 'stk_letsgo', packId: 'celebrate', label: 'On y va !', badgeText: 'LET’S GO', primaryColor: '#1D4ED8', secondaryColor: '#06B6D4', accentColor: '#FDE047', motif: 'rocket' },
      { id: 'stk_anniversaire', packId: 'celebrate', label: 'Joyeux anniversaire !', badgeText: 'ANNIV !', primaryColor: '#C026D3', secondaryColor: '#EC4899', accentColor: '#FEF08A', motif: 'cake' },
      { id: 'stk_champion', packId: 'celebrate', label: 'Numéro 1 !', badgeText: 'CHAMPION', primaryColor: '#B45309', secondaryColor: '#EAB308', accentColor: '#FFFFFF', motif: 'trophy' },
      { id: 'stk_paix', packId: 'celebrate', label: 'Paix & Fraternité', badgeText: 'PAIX', primaryColor: '#047857', secondaryColor: '#14B8A6', accentColor: '#FFFFFF', motif: 'dove' },
      { id: 'stk_bienvenue', packId: 'celebrate', label: 'Bienvenue dans le groupe', badgeText: 'BIENVENUE', primaryColor: '#1E40AF', secondaryColor: '#7C3AED', accentColor: '#67E8F9', motif: 'welcome' },
      { id: 'stk_reunion', packId: 'celebrate', label: 'On se parle bientôt', badgeText: 'À BIENTÔT', primaryColor: '#3730A3', secondaryColor: '#5B21B6', accentColor: '#FDE047', motif: 'meeting' },
      { id: 'stk_cafe', packId: 'celebrate', label: 'Pause café', badgeText: 'PAUSE CAFÉ', primaryColor: '#78350F', secondaryColor: '#B45309', accentColor: '#FDE68A', motif: 'coffee' },
    ],
  },
];

export const ALL_STICKERS: SowSticker[] = STICKER_PACKS.flatMap((p) => p.stickers);

export function getStickerById(id?: string): SowSticker | undefined {
  if (!id) return undefined;
  return ALL_STICKERS.find((s) => s.id === id);
}

export function resolveStickerFromMessage(
  msg: Pick<ChatMessage, 'type' | 'mediaName' | 'text'>
): SowSticker | undefined {
  if (msg.type !== 'sticker') return undefined;
  if (msg.mediaName) {
    const byId = getStickerById(msg.mediaName);
    if (byId) return byId;
  }
  const needle = msg.text.trim().toLowerCase();
  return ALL_STICKERS.find((s) => s.label.toLowerCase() === needle) || ALL_STICKERS[0];
}

// ─── TEXT & REPLY HELPERS ────────────────────────────────────────────────────

const SINGLE_EMOJI_OR_ZWJ_REGEX =
  /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*|\p{Regional_Indicator}{2})+$/u;

export function isEmojiOnlyText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || /[a-zA-Z0-9]/.test(trimmed)) return false;

  // Prefer Intl.Segmenter when available for accurate grapheme counting
  const Seg = (Intl as unknown as { Segmenter?: new (loc: string, opts: { granularity: 'grapheme' }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
  if (Seg) {
    const segmenter = new Seg('fr', { granularity: 'grapheme' });
    const segments = Array.from(segmenter.segment(trimmed))
      .map((s) => s.segment)
      .filter((seg) => !/^\s+$/.test(seg));
    if (segments.length === 0 || segments.length > 3) return false;
    return segments.every((seg) => /\p{Extended_Pictographic}/u.test(seg) || /^\p{Regional_Indicator}{2}$/u.test(seg));
  }

  const compact = trimmed.replace(/\s+/g, '');
  if (compact.length === 0 || compact.length > 18) return false;
  return SINGLE_EMOJI_OR_ZWJ_REGEX.test(compact);
}

export function formatReplyPreview(
  msg: Pick<ChatMessage, 'type' | 'text' | 'mediaName' | 'durationSec' | 'deleted'>
): string {
  if (msg.deleted) return 'Message supprimé';
  if (msg.type === 'voice') {
    return typeof msg.durationSec === 'number' && msg.durationSec > 0
      ? `🎤 Message vocal (${formatDuration(msg.durationSec)})`
      : '🎤 Message vocal';
  }
  if (msg.type === 'sticker') {
    const sticker = resolveStickerFromMessage(msg);
    return `🎨 Sticker · ${sticker?.label || msg.text || 'SowChat'}`;
  }
  if (msg.type === 'image') {
    return msg.text?.trim() ? `📷 ${msg.text.trim()}` : '📷 Photo';
  }
  if (msg.type === 'video') {
    return msg.text?.trim() ? `🎬 ${msg.text.trim()}` : '🎬 Vidéo';
  }
  if (msg.type === 'file') {
    return `📄 ${msg.mediaName || msg.text || 'Document'}`;
  }
  return msg.text || '';
}

const CUSTOM_STICKERS_KEY_PREFIX = 'sowchat_custom_stickers_';

export function loadCustomStickers(uid: string): SowSticker[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = localStorage.getItem(`${CUSTOM_STICKERS_KEY_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s): s is SowSticker => Boolean(s && typeof s === 'object' && typeof (s as SowSticker).id === 'string'));
  } catch {
    return [];
  }
}

export function saveCustomSticker(uid: string, sticker: SowSticker): SowSticker[] {
  if (typeof window === 'undefined' || !uid) return [sticker];
  const current = loadCustomStickers(uid);
  const next = [sticker, ...current.filter((s) => s.id !== sticker.id)];
  try {
    localStorage.setItem(`${CUSTOM_STICKERS_KEY_PREFIX}${uid}`, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

