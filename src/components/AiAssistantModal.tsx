import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  BellOff,
  Bookmark,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Forward,
  Info,
  ListPlus,
  MessageSquarePlus,
  Mic,
  MicOff,
  MoreVertical,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type {
  AiHistoryMessage,
  Conversation,
  SecurityAlertDoc,
  SupportedLang,
  UserPublic,
} from '../types/sowchat';
import {
  adminUpdateUserModeration,
  clearAiHistory,
  saveAiHistoryMessage,
  sendMessage,
  subscribeAiHistory,
  subscribeSecurityAlerts,
  updateAiHistoryMessage,
  updateSecurityAlertStatus,
} from '../services/firestoreService';
import { buildThreatAnalysisPrompt, scanTextForThreats, type ThreatScanResult } from '../utils/securityScanner';
import { parseAiSseBuffer } from '../utils/aiStreamParser';
import { Avatar } from './Avatar';

interface AiAssistantModalProps {
  t: Translations;
  lang: SupportedLang;
  currentUser: UserPublic;
  isAdmin: boolean;
  conversations: Conversation[];
  usersById: Record<string, UserPublic>;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onClose: () => void;
  onSelectConversation?: (convId: string) => void;
}

interface LocalAiMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  seq: number;
  favorite?: boolean;
  feedback?: '' | 'up' | 'down';
  isError?: boolean;
  streaming?: boolean;
}

const SUPER_ADMIN_UID = 'zeG06qIzKSNEBNeIEBG8TvdUPHK2';

const ADMIN_QUICK_TASKS = [
  {
    label: 'Sécurité & Menaces',
    prompt:
      "Fais un diagnostic immédiat des menaces actives sur NEXILYA (virus, piratage, arnaques) et donne-moi les solutions rapides numérotées pour tout stopper tout de suite.",
  },
  {
    label: 'Rédiger une annonce',
    prompt:
      "Rédige une annonce officielle courte et claire pour tous les membres NEXILYA concernant les nouveautés de l'application.",
  },
  {
    label: 'Règles de modération',
    prompt:
      'Propose 5 règles simples et fermes pour modérer les groupes et protéger les membres NEXILYA.',
  },
  {
    label: 'Optimiser connexion',
    prompt:
      "En tant qu'administrateur de NEXILYA, donne 3 actions concrètes pour garder l'application ultra-rapide sur faible connexion.",
  },
];

const USER_QUICK_PROMPTS = [
  {
    label: 'Vérifier une arnaque',
    prompt: 'Analyse ce message ou lien suspect et dis-moi comment bloquer la menace :',
  },
  { label: 'Expliquer simplement', prompt: 'Explique-moi clairement un sujet de mon choix en quelques points simples.' },
  { label: 'Rédiger un message', prompt: 'Aide-moi à rédiger un message poli et clair pour un ami ou un collègue.' },
  { label: 'Traduire un texte', prompt: 'Traduis ce texte en français, anglais ou arabe de façon naturelle :' },
];

function formatAiTime(seq: number): string {
  try {
    return new Date(seq).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const FormattedAiText: React.FC<{ text: string; isUser: boolean }> = ({ text, isUser }) => {
  if (isUser) {
    return <p className="whitespace-pre-wrap break-words text-[13px] sm:text-sm leading-relaxed">{text}</p>;
  }

  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[13px] sm:text-sm leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={i} className="h-1" />;
        }
        if (trimmed.startsWith('>')) {
          return (
            <blockquote
              key={i}
              className="pl-3 border-l-2 border-indigo-400 dark:border-violet-400 italic text-slate-700 dark:text-slate-200 bg-indigo-50/50 dark:bg-slate-900/40 py-1 pr-2 rounded-r-lg"
            >
              {renderInlineBold(trimmed.replace(/^>\s*/, ''))}
            </blockquote>
          );
        }
        if (/^(\*|-|•)\s+/.test(trimmed)) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="text-indigo-500 dark:text-violet-400 font-bold mt-0.5">•</span>
              <span className="flex-1 break-words">{renderInlineBold(trimmed.replace(/^(\*|-|•)\s+/, ''))}</span>
            </div>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap break-words">
            {renderInlineBold(line)}
          </p>
        );
      })}
    </div>
  );
};

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  lang,
  currentUser,
  isAdmin,
  conversations,
  usersById,
  initialPrompt,
  onConsumeInitialPrompt,
  onClose,
  onSelectConversation,
}) => {
  const isSuperAdmin =
    currentUser.uid === SUPER_ADMIN_UID ||
    currentUser.fullName.toLowerCase().includes('alpha bella sow') ||
    isAdmin;

  const storageKey = `sowchat_meta_ai_history_${currentUser.uid}`;
  const mutedKey = `sowchat_meta_ai_muted_${currentUser.uid}`;

  const [messages, setMessages] = useState<LocalAiMessage[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalAiMessage[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore invalid cache
    }
    return [];
  });

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiMode, setAiMode] = useState<'fast' | 'deep'>('fast');
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(mutedKey) === '1';
    } catch {
      return false;
    }
  });

  // Live security alerts & scanner state
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlertDoc[]>([]);
  const [scannerInput, setScannerInput] = useState('');
  const [scannerResult, setScannerResult] = useState<ThreatScanResult | null>(null);
  const [handlingAlertId, setHandlingAlertId] = useState<string | null>(null);

  // WhatsApp-style menu & panels
  const [menuOpen, setMenuOpen] = useState(false);
  const [subMenuPlus, setSubMenuPlus] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSheet, setActiveSheet] = useState<'none' | 'contact' | 'media' | 'app' | 'favorites' | 'scanner'>('none');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [forwardMsgText, setForwardMsgText] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [listening, setListening] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const consumedInitialRef = useRef<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? '' : prev)), 2600);
  };

  // Sync persistent history from Firestore
  useEffect(() => {
    const unsub = subscribeAiHistory(currentUser.uid, (remoteMsgs: AiHistoryMessage[]) => {
      if (remoteMsgs.length === 0) {
        setMessages((prev) => {
          // Keep streaming placeholder if actively streaming, otherwise reflect empty Firestore
          if (prev.some((m) => m.streaming)) return prev;
          try {
            localStorage.removeItem(storageKey);
          } catch {
            // ignore
          }
          return [];
        });
        return;
      }

      const mapped: LocalAiMessage[] = remoteMsgs.map((m) => ({
        id: m.id,
        sender: m.sender,
        text: m.text,
        seq: m.seq,
        favorite: Boolean(m.favorite),
        feedback: m.feedback || '',
      }));

      setMessages((prev) => {
        const streamingItems = prev.filter((p) => p.streaming || p.isError);
        if (streamingItems.length === 0) {
          try {
            localStorage.setItem(storageKey, JSON.stringify(mapped));
          } catch {
            // ignore
          }
          return mapped;
        }
        const ids = new Set(mapped.map((m) => m.id));
        const merged = [...mapped, ...streamingItems.filter((s) => !ids.has(s.id))];
        return merged.sort((a, b) => a.seq - b.seq);
      });
    });
    return () => unsub();
  }, [currentUser.uid, storageKey]);

  // Subscribe Super-Admin to live threat alerts so Meta AI stays informed
  useEffect(() => {
    if (!isSuperAdmin) {
      setSecurityAlerts([]);
      return;
    }
    const unsub = subscribeSecurityAlerts(setSecurityAlerts);
    return () => unsub();
  }, [isSuperAdmin]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    try {
      localStorage.setItem(mutedKey, next ? '1' : '0');
    } catch {
      // ignore
    }
    setMenuOpen(false);
    setSubMenuPlus(false);
    showToast(next ? 'Mode silencieux activé pour Meta AI' : 'Mode silencieux désactivé');
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      showToast('Impossible de copier automatiquement.');
    }
  };

  const handleFeedback = (msg: LocalAiMessage, vote: 'up' | 'down') => {
    const nextVote = msg.feedback === vote ? '' : vote;
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, feedback: nextVote } : m)));
    void updateAiHistoryMessage(currentUser.uid, msg.id, { feedback: nextVote }).catch(() => undefined);
  };

  const handleToggleFavorite = (msg: LocalAiMessage) => {
    const nextFav = !msg.favorite;
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, favorite: nextFav } : m)));
    void updateAiHistoryMessage(currentUser.uid, msg.id, { favorite: nextFav }).catch(() => undefined);
    showToast(nextFav ? 'Ajouté aux favoris Meta AI' : 'Retiré des favoris');
  };

  const handleExportChat = () => {
    setMenuOpen(false);
    setSubMenuPlus(false);
    const lines = messages
      .filter((m) => !m.isError)
      .map((m) => `[${formatAiTime(m.seq)}] ${m.sender === 'user' ? currentUser.fullName : 'Meta AI'}:\n${m.text}\n`);
    const content = lines.join('\n---\n\n') || 'Aucun message dans la discussion.';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NEXILYA-Meta-AI-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Discussion exportée');
  };

  const handleAddShortcut = async () => {
    setMenuOpen(false);
    setSubMenuPlus(false);
    const shortcutUrl = `${window.location.origin}/?ai=1`;
    try {
      await navigator.clipboard.writeText(shortcutUrl);
      showToast('Raccourci Meta AI copié : ouvrez ce lien pour un accès direct');
    } catch {
      showToast(`Raccourci : ${shortcutUrl}`);
    }
  };

  const handleClearDiscussion = async () => {
    setConfirmClearOpen(false);
    setMenuOpen(false);
    setSubMenuPlus(false);
    setMessages([]);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
    try {
      await clearAiHistory(currentUser.uid);
      showToast('Discussion effacée');
    } catch {
      showToast('Historique effacé localement');
    }
  };

  const handleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      showToast('Dictée vocale non prise en charge sur ce navigateur.');
      return;
    }

    try {
      const rec = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      rec.lang = lang === 'en' ? 'en-US' : lang === 'ar' ? 'ar-SA' : 'fr-FR';
      rec.interimResults = false;
      setListening(true);
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const sendPrompt = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed || loading) return;

    const nowSeq = Date.now();
    const userMsgId = `ai_u_${nowSeq}_${Math.random().toString(36).slice(2, 6)}`;
    const aiMsgId = `ai_r_${nowSeq + 1}_${Math.random().toString(36).slice(2, 6)}`;

    const userMsg: LocalAiMessage = {
      id: userMsgId,
      sender: 'user',
      text: trimmed,
      seq: nowSeq,
    };

    const streamingAiMsg: LocalAiMessage = {
      id: aiMsgId,
      sender: 'ai',
      text: '',
      seq: nowSeq + 1,
      streaming: true,
    };

    const historyForContext = [...messages.filter((m) => !m.isError), userMsg];
    setMessages([...historyForContext, streamingAiMsg]);
    setInput('');
    setLoading(true);

    // Save user message immediately in Firestore & localStorage
    try {
      localStorage.setItem(storageKey, JSON.stringify(historyForContext));
    } catch {
      // ignore
    }
    void saveAiHistoryMessage(currentUser.uid, {
      id: userMsgId,
      sender: 'user',
      text: trimmed,
      seq: nowSeq,
    }).catch(() => undefined);

    const activeAlertsSummary = isSuperAdmin
      ? securityAlerts
          .filter((a) => a.status === 'new')
          .slice(0, 6)
          .map((a) => `[${a.severity.toUpperCase()} / ${a.type}] Auteur: ${a.actorName} (${a.actorId}) — ${a.detail}`)
          .join('\n')
      : '';

    try {
      const requestPayload = {
        messages: historyForContext.map((m) => ({ sender: m.sender, text: m.text })),
        userName: currentUser.fullName,
        userUid: currentUser.uid,
        isAdmin: isSuperAdmin,
        lang,
        mode: aiMode,
        ...(activeAlertsSummary ? { securityContext: activeAlertsSummary } : {}),
      };

      const fetchNonStreamReply = async (): Promise<string> => {
        const fallbackResp = await fetch('/api/ai-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...requestPayload, stream: false }),
        });
        const data = (await fallbackResp.json().catch(() => ({}))) as { reply?: string; error?: string };
        if (!fallbackResp.ok || !data.reply) {
          throw new Error(data.error || "Impossible d'obtenir une réponse pour le moment.");
        }
        return data.reply;
      };

      const resp = await fetch('/api/ai-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...requestPayload, stream: true }),
      });

      const contentType = resp.headers.get('content-type') || '';
      let finalReply = '';

      if (resp.ok && contentType.includes('text/event-stream') && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamErrorMsg: string | null = null;

        while (true) {
          const { value, done } = await reader.read();
          if (value) {
            buffer += decoder.decode(value, { stream: !done });
          } else if (done) {
            buffer += decoder.decode();
          }

          const parsed = parseAiSseBuffer(buffer, done);
          buffer = parsed.rest;

          for (const ev of parsed.events) {
            if (ev.type === 'delta' && ev.text) {
              finalReply += ev.text;
              setMessages((prev) =>
                prev.map((m) => (m.id === aiMsgId ? { ...m, text: finalReply } : m))
              );
            } else if (ev.type === 'error') {
              streamErrorMsg = ev.error || 'Erreur de réponse IA';
            }
          }

          if (done) break;
        }

        if (!finalReply.trim()) {
          if (streamErrorMsg) {
            try {
              finalReply = await fetchNonStreamReply();
            } catch (fallbackErr) {
              throw fallbackErr instanceof Error ? fallbackErr : new Error(streamErrorMsg);
            }
          } else {
            finalReply = await fetchNonStreamReply();
          }
        }
      } else {
        const data = (await resp.json().catch(() => ({}))) as { reply?: string; error?: string };
        if (!resp.ok || !data.reply) {
          throw new Error(data.error || "Impossible d'obtenir une réponse pour le moment.");
        }
        finalReply = data.reply;
      }

      const cleanReply = finalReply.trim();
      if (!cleanReply) {
        throw new Error("L'assistant n'a pas renvoyé de texte exploitable. Réessayez.");
      }

      const completedAiMsg: LocalAiMessage = {
        id: aiMsgId,
        sender: 'ai',
        text: cleanReply,
        seq: nowSeq + 1,
        favorite: false,
        feedback: '',
        streaming: false,
      };

      setMessages((prev) => {
        const next = prev.map((m) => (m.id === aiMsgId ? completedAiMsg : m));
        try {
          localStorage.setItem(storageKey, JSON.stringify(next.filter((m) => !m.isError)));
        } catch {
          // ignore
        }
        return next;
      });

      void saveAiHistoryMessage(currentUser.uid, {
        id: aiMsgId,
        sender: 'ai',
        text: cleanReply,
        seq: nowSeq + 1,
      }).catch(() => undefined);
    } catch (err) {
      const errMsg =
        err instanceof Error && err.message
          ? err.message
          : 'Connexion au serveur impossible. Réessayez.';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === aiMsgId ? { ...m, text: errMsg, streaming: false, isError: true } : m
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  // Auto-run initialPrompt when launched from a suspicious chat message
  useEffect(() => {
    if (initialPrompt && initialPrompt.trim() && consumedInitialRef.current !== initialPrompt) {
      consumedInitialRef.current = initialPrompt;
      void sendPrompt(initialPrompt);
      onConsumeInitialPrompt?.();
    }
  }, [initialPrompt]);

  const activeSecurityAlerts = useMemo(
    () => securityAlerts.filter((a) => a.status === 'new'),
    [securityAlerts]
  );

  const handleResolveAlert = async (alert: SecurityAlertDoc) => {
    setHandlingAlertId(alert.id);
    try {
      await updateSecurityAlertStatus(alert.id, 'resolved');
      showToast('Alerte sécurité marquée résolue.');
    } catch {
      showToast('Impossible de mettre à jour cette alerte.');
    } finally {
      setHandlingAlertId(null);
    }
  };

  const handleSuspendActorFromAlert = async (alert: SecurityAlertDoc) => {
    if (!alert.actorId || alert.actorId === currentUser.uid) {
      showToast('Action ignorée sur votre propre compte.');
      return;
    }
    setHandlingAlertId(alert.id);
    try {
      await Promise.all([
        adminUpdateUserModeration(alert.actorId, { isSuspended: true }),
        updateSecurityAlertStatus(alert.id, 'resolved'),
      ]);
      showToast(`${alert.actorName} suspendu et menace stoppée.`);
    } catch {
      showToast('Impossible de suspendre ce compte pour le moment.');
    } finally {
      setHandlingAlertId(null);
    }
  };

  const handleAskSolutionsForAlert = (alert: SecurityAlertDoc) => {
    const prompt = [
      `Alerte de sécurité NEXILYA (${alert.severity} / ${alert.type}) :`,
      `Auteur : ${alert.actorName} (ID : ${alert.actorId})`,
      `Détail : ${alert.detail}`,
      `Donne-moi immédiatement les solutions rapides étape par étape pour stopper ce danger (virus, piratage ou arnaque) et protéger les membres NEXILYA.`,
    ].join('\n');
    void sendPrompt(prompt);
  };

  const handleForwardToConv = async (conv: Conversation) => {
    if (!forwardMsgText) return;
    try {
      await sendMessage({
        conversationId: conv.id,
        senderId: currentUser.uid,
        senderName: currentUser.fullName,
        type: 'text',
        text: forwardMsgText.slice(0, 3900),
        forwardedFrom: 'Meta AI',
      });
      setForwardMsgText(null);
      showToast('Réponse transférée dans la discussion !');
      if (onSelectConversation) {
        onSelectConversation(conv.id);
        onClose();
      }
    } catch {
      showToast('Impossible de transférer ce message.');
    }
  };

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => m.text.toLowerCase().includes(q));
  }, [messages, searchQuery]);

  const favoriteMessages = useMemo(() => messages.filter((m) => m.favorite && !m.isError), [messages]);
  const extractedLinks = useMemo(() => {
    const links: Array<{ id: string; url: string; seq: number }> = [];
    const urlRe = /https?:\/\/[^\s)>]+/g;
    messages.forEach((m) => {
      const matches = m.text.match(urlRe);
      if (matches) {
        matches.forEach((u) => links.push({ id: `${m.id}_${u}`, url: u, seq: m.seq }));
      }
    });
    return links;
  }, [messages]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center sm:p-4">
      <div className="w-full h-full sm:h-[88vh] sm:max-h-[680px] sm:max-w-lg bg-slate-50 dark:bg-[#0b101b] sm:border border-slate-200 dark:border-slate-800 sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden relative">
        {/* WhatsApp-Style Meta AI Top Header */}
        <header className="px-3 py-2.5 bg-white dark:bg-[#111827] border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Retour"
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {/* Meta AI Iridescent Ring Icon */}
            <div className="w-9 h-9 rounded-full p-[3px] bg-gradient-to-tr from-cyan-400 via-blue-600 to-fuchsia-500 shrink-0 shadow-sm">
              <div className="w-full h-full rounded-full bg-white dark:bg-[#111827] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveSheet('contact')}
              className="min-w-0 text-start"
            >
              <div className="flex items-center gap-1">
                <span className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                  Meta AI
                </span>
                <BadgeCheck className="w-4 h-4 text-sky-500 shrink-0" />
                {isSuperAdmin && (
                  <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-400 text-slate-900 text-[9px] font-bold">
                    Admin
                  </span>
                )}
              </div>
              {muted && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                  <BellOff className="w-3 h-3 text-slate-400" />
                  <span>Mode silencieux</span>
                </p>
              )}
            </button>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveSheet('scanner')}
              aria-label="Scanner un lien ou message suspect"
              title="Bouclier sécurité (virus, piratage, arnaque)"
              className="relative p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-indigo-600 dark:text-sky-400"
            >
              <ShieldCheck className="w-5 h-5" />
              {isSuperAdmin && activeSecurityAlerts.length > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              aria-label="Créer une nouvelle discussion"
              title="Nouvelle discussion"
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <MessageSquarePlus className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen((v) => !v);
                setSubMenuPlus(false);
              }}
              aria-label="Options Meta AI"
              aria-expanded={menuOpen}
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Search bar when toggled */}
        {searchOpen && (
          <div className="px-3 py-2 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 z-10">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher dans l'historique Meta AI…"
              className="flex-1 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none"
            />
            {searchQuery && (
              <span className="text-[11px] font-mono text-slate-400">
                {filteredMessages.length} résultat(s)
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
              }}
              aria-label="Fermer la recherche"
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Dropdown Menu (matching Screenshot 1 & Screenshot 2) */}
        {menuOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={() => {
                setMenuOpen(false);
                setSubMenuPlus(false);
              }}
              className="fixed inset-0 z-20"
            />
            <div className="absolute top-14 right-3 z-30 w-64 bg-white dark:bg-[#1e242c] border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl py-1.5 text-sm text-slate-800 dark:text-slate-100">
              {!subMenuPlus ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmClearOpen(true);
                    }}
                    className="w-full px-4 py-2.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3"
                  >
                    <span>Créer une nouvelle discussion</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setActiveSheet('contact');
                    }}
                    className="w-full px-4 py-2.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3"
                  >
                    <span>Afficher le contact</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setSearchOpen(true);
                    }}
                    className="w-full px-4 py-2.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3"
                  >
                    <span>Rechercher</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setActiveSheet('media');
                    }}
                    className="w-full px-4 py-2.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3"
                  >
                    <span>Médias, liens et docs</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="w-full px-4 py-2.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between"
                  >
                    <span>Mode silencieux</span>
                    {muted && <Check className="w-4 h-4 text-emerald-500" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setActiveSheet('app');
                    }}
                    className="w-full px-4 py-2.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3"
                  >
                    <span>Application Meta AI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubMenuPlus(true)}
                    className="w-full px-4 py-2.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between"
                  >
                    <span>Plus</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setSubMenuPlus(false)}
                    className="w-full px-4 py-2 text-start text-xs font-semibold text-indigo-600 dark:text-sky-400 border-b border-slate-100 dark:border-slate-700/70 flex items-center gap-2"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Retour</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setSubMenuPlus(false);
                      setConfirmClearOpen(true);
                    }}
                    className="w-full px-4 py-2.5 text-start hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 flex items-center gap-3"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>Effacer la discussion</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportChat}
                    className="w-full px-4 py-2.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3"
                  >
                    <Download className="w-4 h-4 shrink-0 text-slate-500" />
                    <span>Exporter discussion</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAddShortcut()}
                    className="w-full px-4 py-2.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0 text-slate-500" />
                    <span>Ajouter un raccourci</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setSubMenuPlus(false);
                      setActiveSheet('favorites');
                    }}
                    className="w-full px-4 py-2.5 text-start hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3"
                  >
                    <ListPlus className="w-4 h-4 shrink-0 text-slate-500" />
                    <span>Ajouter à la liste</span>
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {/* Toast feedback banner */}
        {toastMsg && (
          <div className="mx-3 mt-2 px-3 py-2 rounded-xl bg-slate-900 dark:bg-indigo-950 text-white text-xs font-medium text-center shadow-md z-10">
            {toastMsg}
          </div>
        )}

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 space-y-4 sow-chat-canvas">
          {/* Live Security Shield Card for Super-Admin when threats are detected */}
          {isSuperAdmin && activeSecurityAlerts.length > 0 && (
            <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700/80 rounded-2xl p-3.5 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <p className="text-xs font-bold text-rose-900 dark:text-rose-100 truncate">
                    {activeSecurityAlerts.length} alerte{activeSecurityAlerts.length > 1 ? 's' : ''} sécurité active{activeSecurityAlerts.length > 1 ? 's' : ''}
                  </p>
                </div>
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-600 text-white shrink-0">
                  {activeSecurityAlerts[0].severity}
                </span>
              </div>
              <p className="text-xs text-rose-800 dark:text-rose-200 break-words">
                <strong>{activeSecurityAlerts[0].actorName}</strong> : {activeSecurityAlerts[0].detail}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleAskSolutionsForAlert(activeSecurityAlerts[0])}
                  className="px-2.5 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-[11px] font-semibold"
                >
                  Solutions rapides Meta AI
                </button>
                {activeSecurityAlerts[0].actorId !== currentUser.uid && (
                  <button
                    type="button"
                    disabled={handlingAlertId === activeSecurityAlerts[0].id}
                    onClick={() => void handleSuspendActorFromAlert(activeSecurityAlerts[0])}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold disabled:opacity-50"
                  >
                    Bloquer l’auteur
                  </button>
                )}
                <button
                  type="button"
                  disabled={handlingAlertId === activeSecurityAlerts[0].id}
                  onClick={() => void handleResolveAlert(activeSecurityAlerts[0])}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-[11px] font-semibold disabled:opacity-50"
                >
                  Résoudre
                </button>
              </div>
            </div>
          )}

          {/* Welcome card when history is empty */}
          {messages.length === 0 && (
            <div className="bg-white/95 dark:bg-[#131b2b]/95 border border-indigo-200/70 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full p-[2px] bg-gradient-to-tr from-cyan-400 via-blue-600 to-fuchsia-500">
                  <div className="w-full h-full rounded-full bg-white dark:bg-[#131b2b] flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
                  </div>
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1">
                    Meta AI {isSuperAdmin ? '· Mode Administrateur' : ''}
                  </p>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {isSuperAdmin
                  ? `Bonjour ! Posez n'importe quelle question ou gérez vos tâches NEXILYA.`
                  : `Bonjour ${currentUser.fullName} ! Posez-moi n'importe quelle question (culture, religion, études, rédaction, conseils, aide sur NEXILYA).`}
              </p>
            </div>
          )}

          {filteredMessages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 shadow-sm ${
                  m.sender === 'user'
                    ? 'bg-gradient-to-br from-blue-900 to-indigo-800 text-white rounded-br-sm'
                    : m.isError
                      ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800/70 rounded-bl-sm flex items-start gap-2'
                      : 'bg-white dark:bg-[#1a2230] text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/60 rounded-bl-sm'
                }`}
              >
                {m.isError && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />}
                <div className="min-w-0 flex-1">
                  {m.streaming && !m.text ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 italic">
                      <Zap className="w-3.5 h-3.5 text-sky-500 animate-pulse" />
                      Meta AI rédige…
                    </span>
                  ) : (
                    <FormattedAiText text={m.text} isUser={m.sender === 'user'} />
                  )}
                  <div
                    className={`mt-1 text-[10px] font-mono tabular-nums text-end ${
                      m.sender === 'user' ? 'text-indigo-200' : 'text-slate-400'
                    }`}
                  >
                    {formatAiTime(m.seq)}
                  </div>
                </div>
              </div>

              {/* Per-Message Action Bar (Copy, Forward, Thumbs Up, Thumbs Down, Bookmark) */}
              {m.sender === 'ai' && !m.isError && !m.streaming && m.text && (
                <div className="flex items-center gap-1.5 mt-1.5 pl-1">
                  <button
                    type="button"
                    onClick={() => void handleCopy(m.id, m.text)}
                    aria-label="Copier la réponse"
                    title="Copier"
                    className="w-8 h-8 rounded-full bg-white/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-700 flex items-center justify-center shadow-xs"
                  >
                    {copiedId === m.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setForwardMsgText(m.text)}
                    aria-label="Transférer la réponse"
                    title="Transférer"
                    className="w-8 h-8 rounded-full bg-white/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-700 flex items-center justify-center shadow-xs"
                  >
                    <Forward className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFeedback(m, 'up')}
                    aria-label="Bonne réponse"
                    title="Utile"
                    className={`w-8 h-8 rounded-full border flex items-center justify-center shadow-xs transition-colors ${
                      m.feedback === 'up'
                        ? 'bg-emerald-500 text-white border-emerald-500'
                        : 'bg-white/90 dark:bg-slate-800/90 border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFeedback(m, 'down')}
                    aria-label="Réponse à améliorer"
                    title="Pas utile"
                    className={`w-8 h-8 rounded-full border flex items-center justify-center shadow-xs transition-colors ${
                      m.feedback === 'down'
                        ? 'bg-rose-500 text-white border-rose-500'
                        : 'bg-white/90 dark:bg-slate-800/90 border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleFavorite(m)}
                    aria-label="Enregistrer dans la liste"
                    title="Favori"
                    className={`w-8 h-8 rounded-full border flex items-center justify-center shadow-xs transition-colors ${
                      m.favorite
                        ? 'bg-amber-400 text-slate-900 border-amber-400'
                        : 'bg-white/90 dark:bg-slate-800/90 border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Quick prompts strip (Admin tasks for Alpha Bella Sow, helpful prompts for others) */}
        <div className="px-3 py-1.5 bg-white/95 dark:bg-[#111827] border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {(isSuperAdmin ? ADMIN_QUICK_TASKS : USER_QUICK_PROMPTS).map((task) => (
            <button
              key={task.label}
              type="button"
              disabled={loading}
              onClick={() => {
                if (task.prompt.endsWith(':')) {
                  setInput(`${task.prompt} `);
                } else {
                  void sendPrompt(task.prompt);
                }
              }}
              className="shrink-0 px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-slate-700 text-[11px] font-medium text-indigo-800 dark:text-sky-300 border border-indigo-200/70 dark:border-slate-700 transition-colors disabled:opacity-50"
            >
              {task.label}
            </button>
          ))}
        </div>

        {/* WhatsApp-style Bottom Composer */}
        <form
          onSubmit={handleSend}
          className="px-3 py-2.5 bg-white dark:bg-[#111827] border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0"
        >
          <button
            type="button"
            onClick={() => setActiveSheet('app')}
            aria-label="Options rapides Meta AI"
            className="p-2 rounded-full text-indigo-600 dark:text-sky-400 hover:bg-indigo-50 dark:hover:bg-slate-800 shrink-0"
          >
            <Sparkles className="w-5 h-5" />
          </button>

          <input
            type="text"
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isSuperAdmin ? 'Message ou tâche à Meta AI…' : 'Message à Meta AI…'}
            className="flex-1 px-4 py-2.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
          />

          {input.trim() ? (
            <button
              type="submit"
              disabled={loading}
              aria-label="Envoyer"
              className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-800 to-violet-600 hover:opacity-95 disabled:opacity-50 text-white flex items-center justify-center shadow-md shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleVoiceInput}
              aria-label="Dicter un message"
              className={`w-10 h-10 rounded-full flex items-center justify-center shadow-md shrink-0 transition-colors ${
                listening
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-gradient-to-tr from-emerald-600 to-teal-500 text-white hover:opacity-95'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}
        </form>

        {/* Sub-sheets for Contact / Media / App / Favorites */}
        {activeSheet !== 'none' && (
          <div className="absolute inset-0 z-40 bg-white dark:bg-[#0f172a] flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSheet('none')}
                  aria-label="Fermer le panneau"
                  className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h3 className="font-display font-bold text-sm sm:text-base">
                  {activeSheet === 'contact' && 'Infos du contact Meta AI'}
                  {activeSheet === 'media' && 'Médias, liens et docs'}
                  {activeSheet === 'app' && 'Application Meta AI'}
                  {activeSheet === 'favorites' && 'Liste des favoris Meta AI'}
                  {activeSheet === 'scanner' && 'Bouclier anti-virus, piratage & arnaques'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Fermer"
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeSheet === 'scanner' && (
                <div className="space-y-4">
                  <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                    <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
                      Vérifier un lien, un message ou un fichier suspect
                    </p>
                    <textarea
                      rows={4}
                      value={scannerInput}
                      onChange={(e) => setScannerInput(e.target.value)}
                      placeholder="Collez ici un message douteux, un lien reçu, une demande de code SMS ou un nom de fichier (.apk, .exe)…"
                      className="w-full p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setScannerResult(scanTextForThreats(scannerInput))}
                        disabled={!scannerInput.trim()}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold"
                      >
                        Analyser tout de suite
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const scan = scanTextForThreats(scannerInput);
                          setScannerResult(scan);
                          const prompt = buildThreatAnalysisPrompt(scannerInput, scan);
                          setActiveSheet('none');
                          void sendPrompt(prompt);
                        }}
                        disabled={!scannerInput.trim() || loading}
                        className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-violet-700 hover:opacity-95 disabled:opacity-50 text-white text-xs font-semibold"
                      >
                        Solutions rapides Meta AI
                      </button>
                    </div>
                  </div>

                  {scannerResult && (
                    <div
                      className={`rounded-2xl p-4 border space-y-2.5 ${
                        scannerResult.riskLevel === 'danger'
                          ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
                          : scannerResult.riskLevel === 'warning'
                            ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
                      }`}
                    >
                      <p className="text-xs sm:text-sm font-bold">{scannerResult.title}</p>
                      {scannerResult.reasons.length > 0 && (
                        <ul className="list-disc pl-4 space-y-1 text-xs">
                          {scannerResult.reasons.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      )}
                      {scannerResult.stopActions.length > 0 && (
                        <div className="pt-1 border-t border-current/15 space-y-1">
                          <p className="text-[11px] font-bold uppercase tracking-wide">Solutions rapides pour stopper :</p>
                          <ol className="list-decimal pl-4 space-y-1 text-xs">
                            {scannerResult.stopActions.map((act) => (
                              <li key={act}>{act}</li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>
                  )}

                  {isSuperAdmin && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Alertes récentes NEXILYA ({securityAlerts.length})
                      </p>
                      {securityAlerts.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Aucune alerte enregistrée.</p>
                      ) : (
                        securityAlerts.slice(0, 12).map((alert) => (
                          <div
                            key={alert.id}
                            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-slate-900 dark:text-white truncate">
                                {alert.actorName} · {alert.type}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  alert.status === 'new'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                }`}
                              >
                                {alert.status === 'new' ? 'Nouvelle' : 'Résolue'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-200">{alert.detail}</p>
                            {alert.status === 'new' && (
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveSheet('none');
                                    handleAskSolutionsForAlert(alert);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold"
                                >
                                  Solutions Meta AI
                                </button>
                                {alert.actorId !== currentUser.uid && (
                                  <button
                                    type="button"
                                    disabled={handlingAlertId === alert.id}
                                    onClick={() => void handleSuspendActorFromAlert(alert)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold disabled:opacity-50"
                                  >
                                    Bloquer l’auteur
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={handlingAlertId === alert.id}
                                  onClick={() => void handleResolveAlert(alert)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 text-[11px] font-semibold"
                                >
                                  Résoudre
                                </button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
              {activeSheet === 'contact' && (
                <div className="space-y-4 text-center pt-2">
                  <div className="w-20 h-20 mx-auto rounded-full p-1 bg-gradient-to-tr from-cyan-400 via-blue-600 to-fuchsia-500 shadow-lg">
                    <div className="w-full h-full rounded-full bg-white dark:bg-slate-900 flex items-center justify-center">
                      <Sparkles className="w-9 h-9 text-indigo-600 dark:text-sky-400" />
                    </div>
                  </div>
                  <div>
                    <h4 className="font-display font-bold text-lg flex items-center justify-center gap-1.5">
                      <span>Meta AI</span>
                      <BadgeCheck className="w-5 h-5 text-sky-500" />
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Assistant officiel intégré à NEXILYA
                    </p>
                  </div>
                  <div className="text-start bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-4 space-y-2 text-xs text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                    <p className="font-semibold flex items-center gap-2">
                      <Info className="w-4 h-4 text-indigo-600 dark:text-sky-400" /> À propos
                    </p>
                    <p>
                      Meta AI sur NEXILYA répond en temps réel à toutes vos questions tout en respectant vos règles d’économie de connexion.
                    </p>
                    {isSuperAdmin && (
                      <p className="pt-1 font-semibold text-amber-600 dark:text-amber-300">
                        Mode avancé actif.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {activeSheet === 'app' && (
                <div className="space-y-4">
                  <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Moteur & Vitesse de réponse
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setAiMode('fast')}
                        className={`p-3 rounded-xl border text-start transition-colors ${
                          aiMode === 'fast'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <p className="text-xs font-bold flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5" /> Ultra-rapide
                        </p>
                        <p className="text-[11px] opacity-85 mt-0.5">Réponse immédiate et légère</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAiMode('deep')}
                        className={`p-3 rounded-xl border text-start transition-colors ${
                          aiMode === 'deep'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <p className="text-xs font-bold flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" /> Approfondi
                        </p>
                        <p className="text-[11px] opacity-85 mt-0.5">Analyse détaillée & rédaction</p>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Demandes rapides
                    </p>
                    {(isSuperAdmin ? ADMIN_QUICK_TASKS : USER_QUICK_PROMPTS).map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setActiveSheet('none');
                          void sendPrompt(item.prompt);
                        }}
                        className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-indigo-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-start text-xs font-medium"
                      >
                        <p className="font-bold text-slate-900 dark:text-white">{item.label}</p>
                        <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{item.prompt}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeSheet === 'media' && (
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Liens détectés ({extractedLinks.length})
                    </p>
                    {extractedLinks.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">Aucun lien partagé dans cette discussion.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {extractedLinks.map((lnk) => (
                          <li key={lnk.id}>
                            <a
                              href={lnk.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-blue-600 dark:text-sky-400 underline break-all"
                            >
                              {lnk.url}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Documents / Réponses enregistrées ({favoriteMessages.length})
                    </p>
                    {favoriteMessages.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">
                        Appuyez sur l’icône marque-page sous une réponse pour l’enregistrer ici.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {favoriteMessages.map((fm) => (
                          <li key={fm.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                            <p className="font-semibold flex items-center gap-1.5 text-indigo-700 dark:text-sky-300">
                              <FileText className="w-3.5 h-3.5" /> {formatAiTime(fm.seq)}
                            </p>
                            <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{fm.text}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {activeSheet === 'favorites' && (
                <div className="space-y-2">
                  {favoriteMessages.length === 0 ? (
                    <div className="text-center py-12 space-y-2">
                      <Bookmark className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Aucune réponse dans votre liste pour le moment. Appuyez sur l’icône marque-page sous une réponse de Meta AI pour l’ajouter ici.
                      </p>
                    </div>
                  ) : (
                    favoriteMessages.map((fm) => (
                      <div key={fm.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-mono text-slate-400">{formatAiTime(fm.seq)}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(fm)}
                            className="text-xs text-rose-500 hover:underline"
                          >
                            Retirer
                          </button>
                        </div>
                        <FormattedAiText text={fm.text} isUser={false} />
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Forward to SowChat Conversation Picker */}
        {forwardMsgText && (
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xl max-h-[75vh] flex flex-col">
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200 dark:border-slate-800">
                <h4 className="font-display font-bold text-sm">Transférer la réponse vers…</h4>
                <button
                  type="button"
                  onClick={() => setForwardMsgText(null)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-1.5">
                {conversations.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">Aucune discussion NEXILYA disponible.</p>
                ) : (
                  conversations.map((conv) => {
                    const otherUid = conv.participantIds.find((id) => id !== currentUser.uid) || '';
                    const other = usersById[otherUid];
                    const name = conv.type === 'group' ? conv.title || 'Groupe' : other?.fullName || 'Contact';
                    const photo = conv.type === 'group' ? conv.photoUrl : other?.photoUrl;
                    return (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => void handleForwardToConv(conv)}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center gap-3 text-start"
                      >
                        <Avatar name={name} src={photo} size="sm" />
                        <span className="text-xs font-semibold truncate">{name}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* Confirm Clear Discussion Modal */}
        {confirmClearOpen && (
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="w-full max-w-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-3">
              <h4 className="font-display font-bold text-base">Effacer la discussion Meta AI ?</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tout l’historique de vos échanges avec Meta AI sera supprimé définitivement.
              </p>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(false)}
                  className="flex-1 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => void handleClearDiscussion()}
                  className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                >
                  Effacer
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
