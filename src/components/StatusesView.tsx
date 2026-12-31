import React, { useEffect, useRef, useState } from 'react';
import { Eye, Image as ImageIcon, Link2, Play, Plus, Send, Trash2, Video, X } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { StatusPost, StatusView, StatusVisibility, SupportedLang, UserPublic } from '../types/sowchat';
import {
  createStatus,
  deleteStatus,
  getOrCreateDirectConversation,
  getStatusViews,
  logSecurityAlert,
  recordStatusView,
  sendMessage,
  subscribeStatuses,
} from '../services/firestoreService';
import { compressImageToDataUrl, getVideoDurationSeconds, readFileAsDataUrl } from '../utils/media';
import { scanTextForThreats } from '../utils/securityScanner';
import {
  ALLOWED_EXTENSIONS,
  DANGEROUS_EXTENSIONS,
  formatDuration,
  formatMessageTime,
  getSafeMediaUrl,
  isStatusActive,
  isValidHttpsVideoUrl,
  MAX_ATTACHMENT_BYTES,
  MAX_STATUS_VIDEO_SECONDS,
  validateAttachmentFile,
  validateStatusVideoDuration,
} from '../utils/validation';
import { Avatar } from './Avatar';

interface StatusesViewProps {
  t: Translations;
  lang: SupportedLang;
  currentUser: UserPublic;
  usersById: Record<string, UserPublic>;
  isAdmin?: boolean;
}

const GRADIENTS = [
  'from-blue-900 to-violet-800',
  'from-indigo-900 to-blue-700',
  'from-violet-800 to-purple-900',
  'from-slate-900 to-blue-900',
];

export const StatusesView: React.FC<StatusesViewProps> = ({ t, lang, currentUser, usersById, isAdmin = false }) => {
  const [statuses, setStatuses] = useState<StatusPost[]>([]);
  const [creating, setCreating] = useState(false);
  const [activeStatus, setActiveStatus] = useState<StatusPost | null>(null);
  const [views, setViews] = useState<StatusView[]>([]);
  const [replyText, setReplyText] = useState('');
  const [replySent, setReplySent] = useState(false);

  // Composer fields
  const [type, setType] = useState<'text' | 'image' | 'video'>('text');
  const [content, setContent] = useState('');
  const [bg, setBg] = useState(GRADIENTS[0]);
  const [mediaUrl, setMediaUrl] = useState('');
  const [videoDurationSec, setVideoDurationSec] = useState<number | null>(null);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [showVideoUrlInput, setShowVideoUrlInput] = useState(false);
  const [visibility, setVisibility] = useState<StatusVisibility>('everyone');
  const [busy, setBusy] = useState(false);
  const [checkingMedia, setCheckingMedia] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const viewerVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const unsub = subscribeStatuses(currentUser.uid, (list) => {
      const active = list
        .filter((s) => isStatusActive(s))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      setStatuses(active);
    });
    return unsub;
  }, [currentUser.uid]);

  const resetComposer = () => {
    setContent('');
    setMediaUrl('');
    setVideoDurationSec(null);
    setVideoUrlInput('');
    setShowVideoUrlInput(false);
    setType('text');
    setError('');
    setNotice('');
  };

  const openStatus = async (status: StatusPost) => {
    setActiveStatus(status);
    setReplyText('');
    setReplySent(false);
    setViews([]);
    if (status.authorId !== currentUser.uid) {
      await recordStatusView(status.id, currentUser);
    } else {
      const list = await getStatusViews(status.id);
      setViews(list);
    }
  };

  const probeExternalVideoDuration = async (url: string): Promise<number | null> => {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      const timer = window.setTimeout(() => {
        video.onloadedmetadata = null;
        video.onerror = null;
        resolve(null);
      }, 6000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const dur = Number(video.duration);
        video.onloadedmetadata = null;
        video.onerror = null;
        resolve(Number.isFinite(dur) && dur > 0 ? dur : null);
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        video.onloadedmetadata = null;
        video.onerror = null;
        resolve(null);
      };
      video.src = url;
    });
  };

  const handleUseVideoUrl = async () => {
    const trimmed = videoUrlInput.trim();
    setError('');
    setNotice('');
    if (!isValidHttpsVideoUrl(trimmed)) {
      setError('Veuillez saisir un lien vidéo HTTPS valide (ex : https://.../video.mp4).');
      return;
    }
    setCheckingMedia(true);
    try {
      const dur = await probeExternalVideoDuration(trimmed);
      if (dur !== null) {
        const durCheck = validateStatusVideoDuration(dur);
        if (!durCheck.ok) {
          setError(
            `La vidéo dure ${formatDuration(dur)}. Maximum autorisé pour un statut : ${formatDuration(MAX_STATUS_VIDEO_SECONDS)}.`
          );
          return;
        }
        setVideoDurationSec(durCheck.durationSec);
      } else {
        setVideoDurationSec(null);
        setNotice('Durée non lisible avant lecture : la vidéo sera limitée à 2:00 dans le lecteur.');
      }
      setMediaUrl(trimmed);
      setType('video');
    } finally {
      setCheckingMedia(false);
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setNotice('');

    const parts = file.name.toLowerCase().split('.');
    const ext = parts.length > 1 ? parts[parts.length - 1] : '';

    if (!ext || DANGEROUS_EXTENSIONS.has(ext) || !ALLOWED_EXTENSIONS.has(ext)) {
      void logSecurityAlert({
        actorId: currentUser.uid,
        actorName: currentUser.fullName,
        type: 'blocked_file',
        severity: 'high',
        detail: `Tentative de publication de fichier dangereux en statut : "${file.name}".`,
      });
      setError('Type de fichier refusé pour des raisons de sécurité.');
      return;
    }

    const isVideoFile =
      file.type.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext);

    if (isVideoFile) {
      setCheckingMedia(true);
      try {
        // Check real video duration FIRST so users get an exact 2:00 limit message
        const duration = await getVideoDurationSeconds(file);
        const durCheck = validateStatusVideoDuration(duration);
        if (!durCheck.ok) {
          setMediaUrl('');
          setVideoDurationSec(null);
          setError(
            durCheck.error === 'too_long'
              ? `La vidéo dure ${formatDuration(duration)}. Maximum autorisé pour un statut : 2:00.`
              : 'Impossible de lire la durée de cette vidéo.'
          );
          return;
        }

        if (file.size > MAX_ATTACHMENT_BYTES) {
          const sizeKb = Math.round(file.size / 1024);
          setVideoDurationSec(durCheck.durationSec);
          setShowVideoUrlInput(true);
          setMediaUrl('');
          setError(
            `Vidéo validée (${formatDuration(durCheck.durationSec)} / 2:00), mais le fichier fait ${sizeKb} Ko. L’envoi direct est limité à 350 Ko sans stockage cloud : compressez-la ou collez un lien HTTPS ci-dessous.`
          );
          return;
        }

        const url = await readFileAsDataUrl(file);
        setMediaUrl(url);
        setVideoDurationSec(durCheck.durationSec);
        setType('video');
      } catch {
        setError('Impossible de lire la durée ou le format de cette vidéo (MP4/WebM recommandé).');
      } finally {
        setCheckingMedia(false);
      }
      return;
    }

    const check = validateAttachmentFile(file.name, file.size);
    if (!check.ok || check.category !== 'image') {
      setError('Veuillez sélectionner une photo (JPG/PNG/WebP) ou une vidéo (max 2:00).');
      return;
    }

    try {
      const url = await compressImageToDataUrl(file, 720, 0.72);
      setMediaUrl(url);
      setVideoDurationSec(null);
      setType('image');
    } catch {
      setError('Impossible de traiter cette image.');
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (type === 'text' && !content.trim()) return;
    if ((type === 'image' || type === 'video') && !mediaUrl) {
      setError('Ajoutez une photo ou une vidéo (max 2:00).');
      return;
    }
    if (type === 'video' && videoDurationSec !== null) {
      const durCheck = validateStatusVideoDuration(videoDurationSec);
      if (!durCheck.ok) {
        setError(
          `La vidéo dure ${formatDuration(videoDurationSec)}. Maximum autorisé : 2:00.`
        );
        return;
      }
    }
    setBusy(true);
    setError('');
    const isSuperAdminAuthor = isAdmin || currentUser.fullName.toLowerCase().includes('alpha bella sow');
    const finalVisibility = isSuperAdminAuthor ? 'everyone' : visibility;
    try {
      if (type === 'text') {
        const threat = scanTextForThreats(content);
        if (threat.riskLevel !== 'safe') {
          void logSecurityAlert({
            actorId: currentUser.uid,
            actorName: currentUser.fullName,
            type: 'suspicious_activity',
            severity: threat.riskLevel === 'danger' ? 'high' : 'medium',
            detail: `${threat.title} en statut : "${content.trim().slice(0, 180)}"`,
          });
        }
      }
      await createStatus({
        author: currentUser,
        type,
        content: content.trim(),
        bgGradient: bg,
        mediaUrl,
        visibility: finalVisibility,
      });
      resetComposer();
      setCreating(false);
    } catch {
      setError('Erreur lors de la publication du statut.');
    } finally {
      setBusy(false);
    }
  };

  const handleReplyStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStatus || !replyText.trim() || activeStatus.authorId === currentUser.uid) return;
    const author = usersById[activeStatus.authorId] || {
      uid: activeStatus.authorId,
      fullName: activeStatus.authorName,
      username: activeStatus.authorUsername || 'user',
      usernameLower: (activeStatus.authorUsername || 'user').toLowerCase(),
      phoneVisible: false,
      isVerified: false,
      isSuspended: false,
      language: 'fr' as SupportedLang,
      theme: 'light' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const conv = await getOrCreateDirectConversation(currentUser.uid, author);
    await sendMessage({
      conversationId: conv.id,
      senderId: currentUser.uid,
      senderName: currentUser.fullName,
      type: 'text',
      text: replyText.trim(),
      replyTo: {
        id: activeStatus.id,
        text: activeStatus.content || 'Statut',
        sender: activeStatus.authorName,
      },
      recipientIds: [activeStatus.authorId],
    });
    setReplyText('');
    setReplySent(true);
  };

  const handleViewerTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const el = e.currentTarget;
    if (el.currentTime >= MAX_STATUS_VIDEO_SECONDS) {
      el.pause();
      el.currentTime = MAX_STATUS_VIDEO_SECONDS;
    }
  };

  const isAdminStatus = (s: StatusPost) =>
    s.authorName.toLowerCase().includes('alpha bella sow') || s.authorId === 'zeG06qIzKSNEBNeIEBG8TvdUPHK2';

  const ownStatuses = statuses.filter((s) => s.authorId === currentUser.uid);
  const otherStatuses = [...statuses.filter((s) => s.authorId !== currentUser.uid)].sort((a, b) => {
    const aAdmin = isAdminStatus(a);
    const bAdmin = isAdminStatus(b);
    if (aAdmin && !bAdmin) return -1;
    if (!aAdmin && bAdmin) return 1;
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#090D16] p-6 pb-24 lg:pb-8">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              {t.statuses}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">24h · Vidéo max 2:00</p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetComposer();
              setCreating(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2 min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            {t.publishStatus}
          </button>
        </div>

        {/* Own statuses */}
        {ownStatuses.length > 0 && (
          <section className="mb-8">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              {t.myStatus}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {ownStatuses.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void openStatus(s)}
                  className={`relative aspect-[3/4] rounded-2xl overflow-hidden text-left p-4 flex flex-col justify-between bg-gradient-to-br ${s.bgGradient || GRADIENTS[0]} text-white`}
                >
                  {s.type === 'image' && getSafeMediaUrl(s.mediaUrl) && (
                    <img src={getSafeMediaUrl(s.mediaUrl)!} alt="" className="absolute inset-0 w-full h-full object-cover" />
                  )}
                  {s.type === 'video' && getSafeMediaUrl(s.mediaUrl) && (
                    <video
                      src={getSafeMediaUrl(s.mediaUrl)!}
                      muted
                      playsInline
                      preload="metadata"
                      className="absolute inset-0 w-full h-full object-cover opacity-85"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
                  <div className="relative z-10 flex items-center justify-between text-[11px]">
                    <span className="font-mono tabular-nums">{formatMessageTime(s.createdAt, lang)}</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Eye className="w-3 h-3" /> {s.viewCount}
                    </span>
                  </div>
                  {s.type === 'video' && (
                    <div className="relative z-10 self-center w-11 h-11 rounded-full bg-black/45 backdrop-blur-sm border border-white/30 flex items-center justify-center">
                      <Play className="w-5 h-5 fill-white text-white ml-0.5" />
                    </div>
                  )}
                  <p className="relative z-10 text-xs font-medium line-clamp-3">
                    {s.content || (s.type === 'video' ? 'Vidéo' : t.myStatus)}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Other users' statuses */}
        <section>
          {otherStatuses.length === 0 && ownStatuses.length === 0 ? (
            <div className="py-16 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t.noStatuses}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.statusTextPlaceholder}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {otherStatuses.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void openStatus(s)}
                  className={`relative aspect-[3/4] rounded-2xl overflow-hidden text-left p-4 flex flex-col justify-between bg-gradient-to-br ${s.bgGradient || GRADIENTS[0]} text-white`}
                >
                  {s.type === 'image' && getSafeMediaUrl(s.mediaUrl) && (
                    <img src={getSafeMediaUrl(s.mediaUrl)!} alt="" className="absolute inset-0 w-full h-full object-cover" />
                  )}
                  {s.type === 'video' && getSafeMediaUrl(s.mediaUrl) && (
                    <video
                      src={getSafeMediaUrl(s.mediaUrl)!}
                      muted
                      playsInline
                      preload="metadata"
                      className="absolute inset-0 w-full h-full object-cover opacity-85"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/30" />
                  <div className="relative z-10 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Avatar name={s.authorName} src={s.authorPhoto} size="xs" className={isAdminStatus(s) ? 'ring-2 ring-violet-400' : ''} />
                      <span className="text-xs font-semibold truncate">{s.authorName}</span>
                    </div>
                    {isAdminStatus(s) && (
                      <span className="px-1.5 py-0.5 rounded-full bg-violet-600/90 text-white text-[9px] font-bold tracking-wider shrink-0 uppercase">
                        Officiel
                      </span>
                    )}
                  </div>
                  {s.type === 'video' && (
                    <div className="relative z-10 self-center w-11 h-11 rounded-full bg-black/45 backdrop-blur-sm border border-white/30 flex items-center justify-center">
                      <Play className="w-5 h-5 fill-white text-white ml-0.5" />
                    </div>
                  )}
                  <p className="relative z-10 text-xs line-clamp-3">
                    {s.content || (s.type === 'video' ? 'Vidéo' : '')}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Create Status Modal */}
      {creating && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 animate-sow-in">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display font-bold text-lg">{t.publishStatus}</h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Texte, photo ou vidéo (maximum 2:00)
                </p>
                {(isAdmin || currentUser.fullName.toLowerCase().includes('alpha bella sow')) && (
                  <p className="text-[11px] text-violet-700 dark:text-violet-300 font-semibold mt-0.5">
                    Statut officiel diffusé à toute la communauté SowChat
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setCreating(false)} aria-label={t.close}>
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && (
              <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl px-3 py-2 mb-3">
                {error}
              </p>
            )}
            {notice && (
              <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded-xl px-3 py-2 mb-3">
                {notice}
              </p>
            )}
            <form onSubmit={handlePublish} className="space-y-4">
              <div className={`rounded-2xl p-5 min-h-[160px] flex items-center justify-center bg-gradient-to-br ${bg} text-white relative overflow-hidden`}>
                {type === 'image' && mediaUrl ? (
                  <img src={mediaUrl} alt="Aperçu" className="absolute inset-0 w-full h-full object-cover" />
                ) : type === 'video' && mediaUrl ? (
                  <div className="w-full flex flex-col items-center gap-2">
                    <video
                      src={mediaUrl}
                      controls
                      playsInline
                      preload="metadata"
                      onTimeUpdate={handleViewerTimeUpdate}
                      className="max-h-48 w-full rounded-lg bg-black/50"
                    />
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-white/90">
                      <Video className="w-3.5 h-3.5" />
                      {videoDurationSec !== null
                        ? `${formatDuration(videoDurationSec)} / 2:00`
                        : 'Max 2:00'}
                    </span>
                  </div>
                ) : null}
                {type === 'text' && (
                  <textarea
                    rows={4}
                    maxLength={500}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder={t.statusTextPlaceholder}
                    className="w-full bg-transparent text-center text-white placeholder:text-white/60 text-base font-medium focus:outline-none resize-none"
                  />
                )}
              </div>

              {type !== 'text' && (
                <input
                  type="text"
                  maxLength={500}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Légende (facultatif)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm"
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {GRADIENTS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        setBg(g);
                        setType('text');
                        setMediaUrl('');
                        setVideoDurationSec(null);
                        setError('');
                        setNotice('');
                      }}
                      aria-label="Couleur de fond"
                      className={`w-6 h-6 rounded-full bg-gradient-to-br ${g} ${bg === g && type === 'text' ? 'ring-2 ring-offset-2 ring-blue-900' : ''}`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowVideoUrlInput((v) => !v)}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1"
                    title="Ajouter une vidéo via lien HTTPS (max 2:00)"
                  >
                    <Link2 className="w-3.5 h-3.5" /> Lien vidéo
                  </button>
                  <label className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" /> {checkingMedia ? 'Vérification…' : 'Photo / Vidéo'}
                    <input type="file" accept="image/*,video/*" onChange={handleFile} disabled={checkingMedia} className="sr-only" />
                  </label>
                </div>
              </div>

              {showVideoUrlInput && (
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={videoUrlInput}
                    onChange={(e) => setVideoUrlInput(e.target.value)}
                    placeholder="https://.../ma-video.mp4 (max 2:00)"
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs"
                  />
                  <button
                    type="button"
                    disabled={checkingMedia}
                    onClick={() => void handleUseVideoUrl()}
                    className="px-3 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-600 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                  >
                    Utiliser
                  </button>
                </div>
              )}

              <select
                aria-label="Visibilité"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as StatusVisibility)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium"
              >
                <option value="everyone">{t.visibilityEveryone}</option>
                <option value="contacts">{t.visibilityContacts}</option>
                <option value="nobody">{t.visibilityNobody}</option>
              </select>

              <button
                type="submit"
                disabled={busy || checkingMedia}
                className="w-full py-3 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-60"
              >
                {busy ? t.loading : t.publish}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Status Viewer Overlay */}
      {activeStatus && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-3xl overflow-hidden bg-gradient-to-br ${activeStatus.bgGradient || GRADIENTS[0]} text-white relative min-h-[520px] flex flex-col justify-between`}>
            {activeStatus.type === 'image' && getSafeMediaUrl(activeStatus.mediaUrl) && (
              <img src={getSafeMediaUrl(activeStatus.mediaUrl)!} alt="" className="absolute inset-0 w-full h-full object-cover" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/50 pointer-events-none" />

            <div className="relative z-10 p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar name={activeStatus.authorName} src={activeStatus.authorPhoto} size="sm" />
                <div>
                  <p className="text-sm font-semibold">{activeStatus.authorName}</p>
                  <p className="text-[11px] text-white/75 font-mono tabular-nums">
                    {formatMessageTime(activeStatus.createdAt, lang)}
                    {activeStatus.type === 'video' ? ' · Vidéo max 2:00' : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {activeStatus.authorId === currentUser.uid && (
                  <button
                    type="button"
                    aria-label={t.delete}
                    onClick={async () => {
                      await deleteStatus(activeStatus.id);
                      setActiveStatus(null);
                    }}
                    className="p-2 rounded-full bg-white/15 hover:bg-red-600/80"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={t.close}
                  onClick={() => setActiveStatus(null)}
                  className="p-2 rounded-full bg-white/15 hover:bg-white/25"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative z-10 px-6 text-center flex-1 flex flex-col items-center justify-center">
              {activeStatus.type === 'video' && getSafeMediaUrl(activeStatus.mediaUrl) && (
                <video
                  ref={viewerVideoRef}
                  src={getSafeMediaUrl(activeStatus.mediaUrl)!}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  onTimeUpdate={handleViewerTimeUpdate}
                  className="max-h-72 w-full rounded-2xl mb-4 bg-black/60"
                />
              )}
              {activeStatus.content && (
                <p className="text-lg font-medium leading-relaxed">{activeStatus.content}</p>
              )}
            </div>

            <div className="relative z-10 p-4">
              {activeStatus.authorId === currentUser.uid ? (
                <div className="bg-black/40 backdrop-blur-md rounded-2xl p-3">
                  <p className="text-xs font-semibold flex items-center gap-1.5 mb-1">
                    <Eye className="w-3.5 h-3.5" /> {activeStatus.viewCount} {t.views}
                  </p>
                  {views.length > 0 && (
                    <p className="text-[11px] text-white/80 truncate">
                      {views.map((v) => v.viewerName).join(' · ')}
                    </p>
                  )}
                </div>
              ) : replySent ? (
                <p className="text-center text-xs text-blue-200 py-2">Réponse envoyée en discussion privée.</p>
              ) : (
                <form onSubmit={handleReplyStatus} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`${t.reply}...`}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-white/15 backdrop-blur-md text-sm text-white placeholder:text-white/70 focus:outline-none"
                  />
                  <button type="submit" aria-label={t.send} className="p-2.5 rounded-xl bg-violet-600 hover:bg-violet-500">
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
