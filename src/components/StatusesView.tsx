import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Image as ImageIcon,
  Link2,
  Play,
  Plus,
  Scissors,
  Send,
  Trash2,
  Video,
  X,
} from 'lucide-react';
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
import { uploadSowChatMedia } from '../services/storageService';
import { compressImageToDataUrl, getVideoDurationSeconds } from '../utils/media';
import { scanTextForThreats } from '../utils/securityScanner';
import {
  ALLOWED_EXTENSIONS,
  DANGEROUS_EXTENSIONS,
  formatDuration,
  formatMessageTime,
  getSafeMediaUrl,
  isStatusActive,
  isValidHttpsVideoUrl,
  MAX_STATUS_VIDEO_SECONDS,
  MAX_UPLOAD_BYTES,
  normalizeStatusClipRange,
  validateAttachmentFile,
} from '../utils/validation';
import { Avatar } from './Avatar';

interface StatusesViewProps {
  t: Translations;
  lang: SupportedLang;
  currentUser: UserPublic;
  usersById: Record<string, UserPublic>;
  contactIds?: string[];
  isAdmin?: boolean;
}

const GRADIENTS = [
  'from-blue-900 to-violet-800',
  'from-indigo-900 to-blue-700',
  'from-violet-800 to-purple-900',
  'from-slate-900 to-blue-900',
];

const SUPER_ADMIN_UID = 'zeG06qIzKSNEBNeIEBG8TvdUPHK2';

interface StatusAuthorGroup {
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  isAdminAuthor: boolean;
  items: StatusPost[];
  latest: StatusPost;
}

function getCreatedTimeMs(value: StatusPost['createdAt']): number {
  if (!value) return 0;
  if (typeof value === 'string' || typeof value === 'number') {
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate().getTime();
  }
  if (value instanceof Date) return value.getTime();
  return 0;
}

export const StatusesView: React.FC<StatusesViewProps> = ({
  t,
  lang,
  currentUser,
  usersById,
  contactIds = [],
  isAdmin = false,
}) => {
  const [statuses, setStatuses] = useState<StatusPost[]>([]);
  const [creating, setCreating] = useState(false);

  // Multi-status Story Viewer state
  const [viewerSlides, setViewerSlides] = useState<StatusPost[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [views, setViews] = useState<StatusView[]>([]);
  const [replyText, setReplyText] = useState('');
  const [replySent, setReplySent] = useState(false);

  // Composer fields
  const [type, setType] = useState<'text' | 'image' | 'video'>('text');
  const [content, setContent] = useState('');
  const [bg, setBg] = useState(GRADIENTS[0]);
  const [mediaUrl, setMediaUrl] = useState('');
  const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);
  const [videoDurationSec, setVideoDurationSec] = useState<number | null>(null);
  const [clipStartSec, setClipStartSec] = useState(0);
  const [clipDurationSec, setClipDurationSec] = useState(MAX_STATUS_VIDEO_SECONDS);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [showVideoUrlInput, setShowVideoUrlInput] = useState(false);
  const [visibility, setVisibility] = useState<StatusVisibility>('everyone');
  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [checkingMedia, setCheckingMedia] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const viewerVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewBlobUrlRef = useRef<string | null>(null);

  const activeStatus = viewerSlides[viewerIndex] || null;

  useEffect(() => {
    const unsub = subscribeStatuses(currentUser.uid, (list) => {
      const active = list
        .filter((s) => isStatusActive(s))
        .sort((a, b) => getCreatedTimeMs(a.createdAt) - getCreatedTimeMs(b.createdAt));
      setStatuses(active);
    });
    return unsub;
  }, [currentUser.uid]);

  const revokePreviewBlobUrl = () => {
    if (previewBlobUrlRef.current) {
      URL.revokeObjectURL(previewBlobUrlRef.current);
      previewBlobUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      revokePreviewBlobUrl();
    };
  }, []);

  const resetComposer = () => {
    revokePreviewBlobUrl();
    setContent('');
    setMediaUrl('');
    setPendingVideoFile(null);
    setVideoDurationSec(null);
    setClipStartSec(0);
    setClipDurationSec(MAX_STATUS_VIDEO_SECONDS);
    setVideoUrlInput('');
    setShowVideoUrlInput(false);
    setType('text');
    setUploadPct(null);
    setError('');
    setNotice('');
  };

  const activeClipRange = useMemo(() => {
    if (type !== 'video') return { clipStartSec: 0, clipEndSec: MAX_STATUS_VIDEO_SECONDS, clipDurationSec: MAX_STATUS_VIDEO_SECONDS };
    const total = videoDurationSec ?? MAX_STATUS_VIDEO_SECONDS;
    return normalizeStatusClipRange(total, clipStartSec, clipDurationSec);
  }, [type, videoDurationSec, clipStartSec, clipDurationSec]);

  const loadSlideTelemetry = async (status: StatusPost) => {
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

  const openStoryGroup = async (items: StatusPost[], startIndex = 0) => {
    if (items.length === 0) return;
    const clampedIndex = Math.max(0, Math.min(items.length - 1, startIndex));
    setViewerSlides(items);
    setViewerIndex(clampedIndex);
    await loadSlideTelemetry(items[clampedIndex]);
  };

  const goToSlide = async (nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= viewerSlides.length) {
      setViewerSlides([]);
      setViewerIndex(0);
      return;
    }
    setViewerIndex(nextIndex);
    await loadSlideTelemetry(viewerSlides[nextIndex]);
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
    revokePreviewBlobUrl();
    setPendingVideoFile(null);
    setCheckingMedia(true);
    try {
      const dur = await probeExternalVideoDuration(trimmed);
      setMediaUrl(trimmed);
      setType('video');
      setClipStartSec(0);
      if (dur !== null) {
        setVideoDurationSec(dur);
        setClipDurationSec(Math.min(MAX_STATUS_VIDEO_SECONDS, dur));
        if (dur > MAX_STATUS_VIDEO_SECONDS) {
          setNotice(
            `Vidéo de ${formatDuration(dur)} détectée : choisissez ci-dessous la partie de 2:00 maximum à publier.`
          );
        }
      } else {
        setVideoDurationSec(null);
        setClipDurationSec(MAX_STATUS_VIDEO_SECONDS);
        setNotice('Le lecteur publiera un extrait de 2:00 maximum.');
      }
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
      if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
        setError('La vidéo dépasse la capacité d’envoi maximale (80 Mo).');
        return;
      }

      setCheckingMedia(true);
      try {
        const duration = await getVideoDurationSeconds(file, 15000);
        revokePreviewBlobUrl();
        const objectUrl = URL.createObjectURL(file);
        previewBlobUrlRef.current = objectUrl;

        setPendingVideoFile(file);
        setMediaUrl(objectUrl);
        setVideoDurationSec(duration);
        setClipStartSec(0);
        setClipDurationSec(Math.min(MAX_STATUS_VIDEO_SECONDS, duration));
        setType('video');

        if (duration > MAX_STATUS_VIDEO_SECONDS) {
          setNotice(
            `Vidéo complète : ${formatDuration(duration)}. Choisissez ci-dessous la partie de 2:00 maximum à publier.`
          );
        }
      } catch {
        setError('Impossible de lire le format ou la durée de cette vidéo (MP4/WebM recommandé).');
      } finally {
        setCheckingMedia(false);
      }
      return;
    }

    const check = validateAttachmentFile(file.name, file.size);
    if (!check.ok || check.category !== 'image') {
      setError('Veuillez sélectionner une photo (JPG/PNG/WebP) ou une vidéo.');
      return;
    }

    try {
      revokePreviewBlobUrl();
      setPendingVideoFile(null);
      const url = await compressImageToDataUrl(file, 720, 0.72);
      setMediaUrl(url);
      setVideoDurationSec(null);
      setType('image');
    } catch {
      setError('Impossible de traiter cette image.');
    }
  };

  const handleClipStartChange = (nextStart: number) => {
    const total = videoDurationSec ?? MAX_STATUS_VIDEO_SECONDS;
    const norm = normalizeStatusClipRange(total, nextStart, clipDurationSec);
    setClipStartSec(norm.clipStartSec);
    setClipDurationSec(norm.clipDurationSec);
    if (previewVideoRef.current) {
      previewVideoRef.current.currentTime = norm.clipStartSec;
    }
  };

  const handleClipDurationChange = (nextDur: number) => {
    const total = videoDurationSec ?? MAX_STATUS_VIDEO_SECONDS;
    const norm = normalizeStatusClipRange(total, clipStartSec, nextDur);
    setClipDurationSec(norm.clipDurationSec);
  };

  const handlePreviewSelectedClip = () => {
    const el = previewVideoRef.current;
    if (!el) return;
    el.currentTime = activeClipRange.clipStartSec;
    void el.play().catch(() => undefined);
  };

  const handlePreviewTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const el = e.currentTarget;
    if (el.currentTime >= activeClipRange.clipEndSec) {
      el.pause();
      el.currentTime = activeClipRange.clipStartSec;
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (type === 'text' && !content.trim()) return;
    if ((type === 'image' || type === 'video') && !mediaUrl) {
      setError('Ajoutez une photo ou une vidéo.');
      return;
    }

    setBusy(true);
    setError('');
    const isSuperAdminAuthor = isAdmin || currentUser.uid === SUPER_ADMIN_UID;
    const finalVisibility = isSuperAdminAuthor ? 'everyone' : visibility;

    try {
      let finalMediaUrl = mediaUrl;
      if (type === 'video' && pendingVideoFile) {
        setUploadPct(5);
        finalMediaUrl = await uploadSowChatMedia({
          file: pendingVideoFile,
          fileName: pendingVideoFile.name,
          contentType: pendingVideoFile.type || 'video/mp4',
          folder: 'statuses',
          userId: currentUser.uid,
          onProgress: (pct) => setUploadPct(pct),
        });
      } else if (type === 'text') {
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

      const clipMeta =
        type === 'video'
          ? {
              clipStartSec: activeClipRange.clipStartSec,
              clipEndSec: activeClipRange.clipEndSec,
            }
          : {};

      await createStatus({
        author: currentUser,
        type,
        content: content.trim(),
        bgGradient: bg,
        mediaUrl: finalMediaUrl,
        ...clipMeta,
        visibility: finalVisibility,
        allowedViewerIds: finalVisibility === 'contacts' ? contactIds : undefined,
      });

      resetComposer();
      setCreating(false);
    } catch {
      setError('Erreur lors de la publication du statut.');
    } finally {
      setBusy(false);
      setUploadPct(null);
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

  const getStatusClipBounds = (status: StatusPost): { start: number; end: number } => {
    const start = typeof status.clipStartSec === 'number' && status.clipStartSec >= 0 ? status.clipStartSec : 0;
    const end =
      typeof status.clipEndSec === 'number' && status.clipEndSec > start
        ? Math.min(start + MAX_STATUS_VIDEO_SECONDS, status.clipEndSec)
        : start + MAX_STATUS_VIDEO_SECONDS;
    return { start, end };
  };

  const handleViewerLoadedMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    if (!activeStatus) return;
    const { start } = getStatusClipBounds(activeStatus);
    if (start > 0 && Math.abs(e.currentTarget.currentTime - start) > 0.5) {
      e.currentTarget.currentTime = start;
    }
  };

  const handleViewerTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    if (!activeStatus) return;
    const el = e.currentTarget;
    const { start, end } = getStatusClipBounds(activeStatus);
    if (el.currentTime < start - 0.5) {
      el.currentTime = start;
      return;
    }
    if (el.currentTime >= end) {
      el.pause();
      if (viewerIndex < viewerSlides.length - 1) {
        void goToSlide(viewerIndex + 1);
      } else {
        el.currentTime = start;
      }
    }
  };

  const isAdminStatus = (s: StatusPost) => s.authorId === SUPER_ADMIN_UID;

  const ownStatuses = useMemo(
    () => statuses.filter((s) => s.authorId === currentUser.uid),
    [statuses, currentUser.uid]
  );

  const otherGroups = useMemo<StatusAuthorGroup[]>(() => {
    const grouped = new Map<string, StatusPost[]>();
    for (const st of statuses) {
      if (st.authorId === currentUser.uid) continue;
      const list = grouped.get(st.authorId) || [];
      list.push(st);
      grouped.set(st.authorId, list);
    }
    const groups: StatusAuthorGroup[] = [];
    for (const [authorId, items] of grouped.entries()) {
      const sorted = [...items].sort((a, b) => getCreatedTimeMs(a.createdAt) - getCreatedTimeMs(b.createdAt));
      const latest = sorted[sorted.length - 1];
      groups.push({
        authorId,
        authorName: latest.authorName,
        authorPhoto: latest.authorPhoto,
        isAdminAuthor: isAdminStatus(latest),
        items: sorted,
        latest,
      });
    }
    return groups.sort((a, b) => {
      if (a.isAdminAuthor && !b.isAdminAuthor) return -1;
      if (!a.isAdminAuthor && b.isAdminAuthor) return 1;
      return getCreatedTimeMs(b.latest.createdAt) - getCreatedTimeMs(a.latest.createdAt);
    });
  }, [statuses, currentUser.uid]);

  const ownTotalViews = useMemo(
    () => ownStatuses.reduce((sum, s) => sum + (s.viewCount || 0), 0),
    [ownStatuses]
  );

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#090D16] p-6 pb-24 lg:pb-8">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              {t.statuses}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Publications illimitées par jour · Vidéo max 2:00
            </p>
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

        {/* Own grouped statuses */}
        {ownStatuses.length > 0 && (
          <section className="mb-8">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.myStatus} ({ownStatuses.length})
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" /> {ownTotalViews} {t.views}
              </span>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-2">
              <button
                type="button"
                onClick={() => {
                  resetComposer();
                  setCreating(true);
                }}
                className="w-32 shrink-0 aspect-[3/4] rounded-2xl border-2 border-dashed border-indigo-300 dark:border-indigo-800 bg-white/80 dark:bg-slate-900/70 hover:bg-indigo-50/70 dark:hover:bg-slate-800/70 flex flex-col items-center justify-center gap-2 text-blue-900 dark:text-violet-300 p-3 transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-800 to-violet-700 text-white flex items-center justify-center shadow-sm">
                  <Plus className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-center">Ajouter un statut</span>
              </button>

              {ownStatuses.map((s, idx) => {
                const clipBounds = getStatusClipBounds(s);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void openStoryGroup(ownStatuses, idx)}
                    className={`w-36 shrink-0 relative aspect-[3/4] rounded-2xl overflow-hidden text-left p-3 flex flex-col justify-between bg-gradient-to-br ${s.bgGradient || GRADIENTS[0]} text-white shadow-sm`}
                  >
                    {s.type === 'image' && getSafeMediaUrl(s.mediaUrl) && (
                      <img src={getSafeMediaUrl(s.mediaUrl)!} alt="" className="absolute inset-0 w-full h-full object-cover" />
                    )}
                    {s.type === 'video' && getSafeMediaUrl(s.mediaUrl) && (
                      <video
                        src={`${getSafeMediaUrl(s.mediaUrl)!}#t=${clipBounds.start}`}
                        muted
                        playsInline
                        preload="metadata"
                        className="absolute inset-0 w-full h-full object-cover opacity-85"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35" />
                    <div className="relative z-10 flex items-center justify-between text-[10px] gap-1">
                      <span className="font-mono tabular-nums truncate">
                        {formatMessageTime(s.createdAt, lang)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-mono tabular-nums shrink-0">
                        <Eye className="w-3 h-3" /> {s.viewCount}
                      </span>
                    </div>
                    {s.type === 'video' && (
                      <div className="relative z-10 self-center w-9 h-9 rounded-full bg-black/45 backdrop-blur-sm border border-white/30 flex items-center justify-center">
                        <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                      </div>
                    )}
                    <p className="relative z-10 text-[11px] font-medium line-clamp-2">
                      {s.content || (s.type === 'video' ? `Extrait ${formatDuration(clipBounds.end - clipBounds.start)}` : t.myStatus)}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Other users' grouped statuses (1 card per author with story count) */}
        <section>
          {otherGroups.length === 0 && ownStatuses.length === 0 ? (
            <div className="py-16 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">{t.noStatuses}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.statusTextPlaceholder}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {otherGroups.map((group) => {
                const s = group.latest;
                const clipBounds = getStatusClipBounds(s);
                return (
                  <button
                    key={group.authorId}
                    type="button"
                    onClick={() => void openStoryGroup(group.items, 0)}
                    className={`relative aspect-[3/4] rounded-2xl overflow-hidden text-left p-4 flex flex-col justify-between bg-gradient-to-br ${s.bgGradient || GRADIENTS[0]} text-white`}
                  >
                    {s.type === 'image' && getSafeMediaUrl(s.mediaUrl) && (
                      <img src={getSafeMediaUrl(s.mediaUrl)!} alt="" className="absolute inset-0 w-full h-full object-cover" />
                    )}
                    {s.type === 'video' && getSafeMediaUrl(s.mediaUrl) && (
                      <video
                        src={`${getSafeMediaUrl(s.mediaUrl)!}#t=${clipBounds.start}`}
                        muted
                        playsInline
                        preload="metadata"
                        className="absolute inset-0 w-full h-full object-cover opacity-85"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/40" />

                    {/* Top segmented story bars inside card */}
                    {group.items.length > 1 && (
                      <div className="relative z-10 flex gap-1 mb-1.5">
                        {group.items.slice(0, 8).map((item) => (
                          <span key={item.id} className="h-1 flex-1 rounded-full bg-white/75" />
                        ))}
                      </div>
                    )}

                    <div className="relative z-10 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Avatar
                          name={group.authorName}
                          src={group.authorPhoto}
                          size="xs"
                          className={group.isAdminAuthor ? 'ring-2 ring-violet-400' : ''}
                        />
                        <span className="text-xs font-semibold truncate">{group.authorName}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {group.items.length > 1 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-black/50 text-white text-[10px] font-mono font-bold tabular-nums">
                            {group.items.length}
                          </span>
                        )}
                        {group.isAdminAuthor && (
                          <span className="px-1.5 py-0.5 rounded-full bg-violet-600/90 text-white text-[9px] font-bold tracking-wider uppercase">
                            Officiel
                          </span>
                        )}
                      </div>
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
                );
              })}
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
                  Texte, photo ou vidéo (extrait de 2:00 max par statut)
                </p>
                {(isAdmin || currentUser.uid === SUPER_ADMIN_UID) && (
                  <p className="text-[11px] text-violet-700 dark:text-violet-300 font-semibold mt-0.5">
                    Statut officiel diffusé à toute la communauté NEXILYA
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  resetComposer();
                  setCreating(false);
                }}
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && (
              <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-xl px-3 py-2 mb-3">
                {error}
              </p>
            )}
            {notice && (
              <p className="text-xs text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/50 rounded-xl px-3 py-2 mb-3">
                {notice}
              </p>
            )}
            <form onSubmit={handlePublish} className="space-y-4">
              <div className={`rounded-2xl p-4 min-h-[160px] flex items-center justify-center bg-gradient-to-br ${bg} text-white relative overflow-hidden`}>
                {type === 'image' && mediaUrl ? (
                  <img src={mediaUrl} alt="Aperçu" className="absolute inset-0 w-full h-full object-cover" />
                ) : type === 'video' && mediaUrl ? (
                  <div className="w-full flex flex-col items-center gap-2">
                    <video
                      ref={previewVideoRef}
                      src={mediaUrl}
                      controls
                      playsInline
                      preload="metadata"
                      onTimeUpdate={handlePreviewTimeUpdate}
                      className="max-h-48 w-full rounded-lg bg-black/50"
                    />
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-white/90">
                      <Video className="w-3.5 h-3.5" />
                      Extrait : {formatDuration(activeClipRange.clipStartSec)} →{' '}
                      {formatDuration(activeClipRange.clipEndSec)} (
                      {formatDuration(activeClipRange.clipDurationSec)})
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

              {/* Video Segment Picker (supports 30-min source videos -> pick up to 2:00) */}
              {type === 'video' && mediaUrl && (videoDurationSec === null || videoDurationSec > 1) && (
                <div className="p-3.5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/60 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-blue-950 dark:text-white inline-flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300" />
                      Choisir la partie (2:00 max)
                    </span>
                    <button
                      type="button"
                      onClick={handlePreviewSelectedClip}
                      className="px-2.5 py-1 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" /> Aperçu
                    </button>
                  </div>

                  {videoDurationSec !== null && videoDurationSec > MAX_STATUS_VIDEO_SECONDS && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                        <span>Début de l’extrait</span>
                        <span>
                          {formatDuration(activeClipRange.clipStartSec)} / {formatDuration(videoDurationSec)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, Math.floor(videoDurationSec - 2))}
                        step={1}
                        value={Math.floor(activeClipRange.clipStartSec)}
                        onChange={(e) => handleClipStartChange(Number(e.target.value))}
                        className="w-full accent-violet-700"
                      />
                    </div>
                  )}

                  {videoDurationSec !== null && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                        <span>Durée publiée (max 2:00)</span>
                        <span>{formatDuration(activeClipRange.clipDurationSec)}</span>
                      </div>
                      <input
                        type="range"
                        min={Math.min(3, Math.floor(videoDurationSec))}
                        max={Math.max(
                          1,
                          Math.floor(
                            Math.min(MAX_STATUS_VIDEO_SECONDS, Math.max(1, videoDurationSec - activeClipRange.clipStartSec))
                          )
                        )}
                        step={1}
                        value={Math.floor(activeClipRange.clipDurationSec)}
                        onChange={(e) => handleClipDurationChange(Number(e.target.value))}
                        className="w-full accent-blue-800"
                      />
                    </div>
                  )}
                </div>
              )}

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
                        revokePreviewBlobUrl();
                        setPendingVideoFile(null);
                        setBg(g);
                        setType('text');
                        setMediaUrl('');
                        setVideoDurationSec(null);
                        setClipStartSec(0);
                        setClipDurationSec(MAX_STATUS_VIDEO_SECONDS);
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
                    title="Ajouter une vidéo via lien HTTPS"
                  >
                    <Link2 className="w-3.5 h-3.5" /> Lien vidéo
                  </button>
                  <label className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" /> {checkingMedia ? 'Chargement…' : 'Photo / Vidéo'}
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
                    placeholder="https://.../ma-video.mp4"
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

              {uploadPct !== null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-medium text-blue-900 dark:text-violet-200">
                    <span>Envoi de la vidéo en cours…</span>
                    <span className="font-mono tabular-nums">{uploadPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-800 to-violet-600 transition-all duration-150"
                      style={{ width: `${uploadPct}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || checkingMedia}
                className="w-full py-3 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-60"
              >
                {busy ? (uploadPct !== null ? `Publication… ${uploadPct}%` : t.loading) : t.publish}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Multi-Status Story Viewer Overlay */}
      {activeStatus && (
        <div className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-3xl overflow-hidden bg-gradient-to-br ${activeStatus.bgGradient || GRADIENTS[0]} text-white relative min-h-[540px] flex flex-col justify-between`}>
            {activeStatus.type === 'image' && getSafeMediaUrl(activeStatus.mediaUrl) && (
              <img src={getSafeMediaUrl(activeStatus.mediaUrl)!} alt="" className="absolute inset-0 w-full h-full object-cover" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/55 pointer-events-none" />

            {/* Segmented progress bars + Header */}
            <div className="relative z-10 p-4 space-y-3">
              {viewerSlides.length > 1 && (
                <div className="flex gap-1">
                  {viewerSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      aria-label={`Statut ${idx + 1}`}
                      onClick={() => void goToSlide(idx)}
                      className={`h-1 flex-1 rounded-full transition-colors ${
                        idx < viewerIndex
                          ? 'bg-white'
                          : idx === viewerIndex
                            ? 'bg-violet-300'
                            : 'bg-white/30'
                      }`}
                    />
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={activeStatus.authorName} src={activeStatus.authorPhoto} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{activeStatus.authorName}</p>
                    <p className="text-[11px] text-white/75 font-mono tabular-nums">
                      {formatMessageTime(activeStatus.createdAt, lang)}
                      {viewerSlides.length > 1 ? ` · ${viewerIndex + 1}/${viewerSlides.length}` : ''}
                      {activeStatus.type === 'video' ? ' · Max 2:00' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {activeStatus.authorId === currentUser.uid && (
                    <button
                      type="button"
                      aria-label={t.delete}
                      onClick={async () => {
                        const deletedId = activeStatus.id;
                        await deleteStatus(deletedId);
                        const remaining = viewerSlides.filter((s) => s.id !== deletedId);
                        if (remaining.length === 0) {
                          setViewerSlides([]);
                          setViewerIndex(0);
                        } else {
                          const nextIdx = Math.min(viewerIndex, remaining.length - 1);
                          setViewerSlides(remaining);
                          setViewerIndex(nextIdx);
                          await loadSlideTelemetry(remaining[nextIdx]);
                        }
                      }}
                      className="p-2 rounded-full bg-white/15 hover:bg-red-600/80"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={t.close}
                    onClick={() => setViewerSlides([])}
                    className="p-2 rounded-full bg-white/15 hover:bg-white/25"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Body with Left / Right Slide Arrows */}
            <div className="relative z-10 px-6 text-center flex-1 flex flex-col items-center justify-center">
              {viewerIndex > 0 && (
                <button
                  type="button"
                  aria-label="Statut précédent"
                  onClick={() => void goToSlide(viewerIndex - 1)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 hover:bg-black/65 text-white z-20"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              {viewerIndex < viewerSlides.length - 1 && (
                <button
                  type="button"
                  aria-label="Statut suivant"
                  onClick={() => void goToSlide(viewerIndex + 1)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 hover:bg-black/65 text-white z-20"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}

              {activeStatus.type === 'video' && getSafeMediaUrl(activeStatus.mediaUrl) && (
                <video
                  key={activeStatus.id}
                  ref={viewerVideoRef}
                  src={getSafeMediaUrl(activeStatus.mediaUrl)!}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  onLoadedMetadata={handleViewerLoadedMetadata}
                  onTimeUpdate={handleViewerTimeUpdate}
                  className="max-h-72 w-full rounded-2xl mb-4 bg-black/60"
                />
              )}
              {activeStatus.content && (
                <p className="text-lg font-medium leading-relaxed">{activeStatus.content}</p>
              )}
            </div>

            {/* Footer */}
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
