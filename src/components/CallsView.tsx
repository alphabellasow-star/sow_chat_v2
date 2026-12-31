import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  Check,
  Flashlight,
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  Moon,
  MoreHorizontal,
  Pause,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Play,
  RefreshCw,
  RotateCcw,
  Signal,
  Smartphone,
  Sun,
  Trash2,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { CallRecord, CallType, SupportedLang, UserPublic } from '../types/sowchat';
import {
  addCallIceCandidate,
  deleteCallRecord,
  sendCallControlMessage,
  sendMessage,
  subscribeCallDoc,
  subscribeCallIceCandidates,
  updateCallRecord,
} from '../services/firestoreService';
import { formatDuration, formatMessageTime } from '../utils/validation';
import {
  boostOpusVoiceSdp,
  classifyAudioOutputDevice,
  formatCallQuality,
  getVideoConstraints,
  hasRelayIceServer,
  mergeIceServers,
  RESILIENT_INTERNATIONAL_STUN_SERVERS,
  shouldApplyRemoteSdp,
  shouldTriggerIceRestart,
  type AudioOutputKind,
  type CallControlAction,
  type CallQualityInfo,
} from '../utils/installAndCallHelpers';
import {
  computeLuminanceAverage,
  getAdaptiveVideoParams,
  getAudioBitrateBps,
  loadTurboSettings,
  recordDataUsage,
  saveTurboSettings,
  shouldAutoEnableNightBoost,
  type NightModeSetting,
  type VideoQualityMode,
} from '../utils/turboAndData';
import { startIncomingRingtone, startOutgoingRingback } from '../utils/ringtone';
import { Avatar } from './Avatar';

interface AudioOutputOption {
  deviceId: string;
  label: string;
  kind: AudioOutputKind;
}

async function fetchIceServers(): Promise<{ iceServers: RTCIceServer[]; hasTurn: boolean }> {
  try {
    const resp = await fetch('/api/turn-credentials', { cache: 'no-store' });
    if (resp.ok) {
      const data = (await resp.json()) as { iceServers?: RTCIceServer[]; hasTurn?: boolean };
      if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
        const merged = mergeIceServers(data.iceServers);
        return {
          iceServers: merged,
          hasTurn: Boolean(data.hasTurn) || hasRelayIceServer(merged),
        };
      }
    }
  } catch {
    // Graceful fallback to international STUN servers
  }
  return { iceServers: RESILIENT_INTERNATIONAL_STUN_SERVERS, hasTurn: false };
}

function tuneVideoSender(sender: RTCRtpSender | null, maxBitrate = 950_000, maxFramerate = 26, scaleDown = 1.0) {
  if (!sender) return;
  try {
    const params = sender.getParameters();
    if (params.encodings && params.encodings.length > 0) {
      params.encodings[0].maxBitrate = maxBitrate;
      params.encodings[0].maxFramerate = maxFramerate;
      if (scaleDown >= 1) {
        params.encodings[0].scaleResolutionDownBy = scaleDown;
      }
    }
    if ('degradationPreference' in params) {
      params.degradationPreference = maxBitrate <= 450_000 ? 'maintain-framerate' : 'maintain-resolution';
    }
    void sender.setParameters(params).catch(() => undefined);
  } catch {
    // Ignore unsupported video encoding hints
  }
}

function tuneAudioSenderBitrate(pc: RTCPeerConnection | null, targetBps: number) {
  if (!pc) return;
  try {
    pc.getSenders().forEach((sender) => {
      if (sender.track?.kind !== 'audio') return;
      const params = sender.getParameters();
      if (params.encodings && params.encodings.length > 0 && params.encodings[0].maxBitrate !== targetBps) {
        params.encodings[0].maxBitrate = targetBps;
        void sender.setParameters(params).catch(() => undefined);
      }
    });
  } catch {
    // Ignore unsupported audio bitrate hints
  }
}

function checkTrackSupportsTorch(track: MediaStreamTrack | null): boolean {
  if (!track || typeof track.getCapabilities !== 'function') return false;
  try {
    const caps = track.getCapabilities() as { torch?: boolean };
    return Boolean(caps.torch);
  } catch {
    return false;
  }
}

async function applyCameraLowLightHint(track: MediaStreamTrack | null, enabled: boolean) {
  if (!track || typeof track.getCapabilities !== 'function' || typeof track.applyConstraints !== 'function') {
    return;
  }
  try {
    const caps = track.getCapabilities() as {
      exposureMode?: string[];
      exposureCompensation?: { max?: number; min?: number };
      whiteBalanceMode?: string[];
      focusMode?: string[];
    };
    const advanced: Record<string, unknown> = {};
    if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
      advanced.focusMode = 'continuous';
    }
    if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
      advanced.exposureMode = 'continuous';
    }
    if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes('continuous')) {
      advanced.whiteBalanceMode = 'continuous';
    }
    if (caps.exposureCompensation && typeof caps.exposureCompensation.max === 'number') {
      const target = enabled ? Math.min(2, caps.exposureCompensation.max) : 0;
      advanced.exposureCompensation = Math.max(caps.exposureCompensation.min ?? 0, target);
    }
    if (Object.keys(advanced).length > 0) {
      await track.applyConstraints({ advanced: [advanced as MediaTrackConstraintSet] });
    }
  } catch {
    // Hardware exposure/focus hints are optional enhancements
  }
}

function safeApplyOpusSdp(sdp?: string): string | undefined {
  if (!sdp) return sdp;
  try {
    return boostOpusVoiceSdp(sdp);
  } catch {
    return sdp;
  }
}

interface CallsHistoryViewProps {
  t: Translations;
  lang: SupportedLang;
  currentUser: UserPublic;
  calls: CallRecord[];
  usersById: Record<string, UserPublic>;
  onStartCall: (type: CallType, calleeIds: string[], isGroup: boolean, convId?: string) => void;
}

export const CallsHistoryView: React.FC<CallsHistoryViewProps> = ({
  t,
  lang,
  currentUser,
  calls,
  usersById,
  onStartCall,
}) => {
  const [deletingCallId, setDeletingCallId] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);

  const sorted = [...calls].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  useEffect(() => clearLongPress, []);

  const handlePointerDown = (callId: string, e: React.PointerEvent) => {
    longPressedRef.current = false;
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    clearLongPress();
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      setDeleteError('');
      setDeletingCallId(callId);
    }, 480);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pressOriginRef.current) return;
    const dx = Math.abs(e.clientX - pressOriginRef.current.x);
    const dy = Math.abs(e.clientY - pressOriginRef.current.y);
    if (dx > 10 || dy > 10) {
      clearLongPress();
    }
  };

  const handleDeleteOne = async (callId: string) => {
    if (busy) return;
    setBusy(true);
    setDeleteError('');
    try {
      await deleteCallRecord(callId);
      setDeletingCallId(null);
    } catch {
      setDeleteError("Impossible de supprimer cet appel pour le moment.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAll = async () => {
    if (busy || sorted.length === 0) return;
    setBusy(true);
    setDeleteError('');
    try {
      const results = await Promise.allSettled(sorted.map((c) => deleteCallRecord(c.id)));
      const failedCount = results.filter((r) => r.status === 'rejected').length;
      if (failedCount > 0) {
        setDeleteError(`${failedCount} appel(s) n'ont pas pu être supprimés.`);
      } else {
        setDeletingCallId(null);
        setConfirmDeleteAll(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const selectedCall = sorted.find((c) => c.id === deletingCallId) || null;

  return (
    <div className="h-full overflow-y-auto sow-app-bg p-6 pb-24 lg:pb-8">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-start justify-between gap-3 mb-2">
          <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
            {t.callHistory}
          </h1>
          {sorted.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDeleteError('');
                setConfirmDeleteAll(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 border border-rose-200/80 dark:border-rose-800/60 shrink-0 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Supprimer tout</span>
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
          Appuyez longuement sur un appel de l’historique pour le supprimer ou tout effacer.
        </p>

        {deleteError && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200">
            {deleteError}
          </div>
        )}

        {sorted.length === 0 ? (
          <div className="py-16 text-center bg-white/85 dark:bg-slate-900/85 border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl">
            <Phone className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm text-slate-600 dark:text-slate-400">{t.noCalls}</p>
          </div>
        ) : (
          <ul className="bg-white/90 dark:bg-[#0f1730]/90 border border-indigo-200/70 dark:border-indigo-800/60 rounded-2xl divide-y divide-indigo-100 dark:divide-slate-800">
            {sorted.map((c) => {
              const isOut = c.callerId === currentUser.uid;
              const targetId = isOut ? c.calleeIds[0] || '' : c.callerId;
              const target = usersById[targetId];
              const label = isOut ? target?.fullName || 'Contact' : c.callerName;
              const Icon =
                c.status === 'missed' || c.status === 'declined'
                  ? PhoneMissed
                  : isOut
                    ? PhoneOutgoing
                    : PhoneIncoming;

              return (
                <li
                  key={c.id}
                  onPointerDown={(e) => handlePointerDown(c.id, e)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={clearLongPress}
                  onPointerCancel={clearLongPress}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    clearLongPress();
                    setDeleteError('');
                    setDeletingCallId(c.id);
                  }}
                  className="px-4 py-3.5 flex items-center justify-between gap-3 group relative select-none touch-pan-y cursor-pointer active:bg-indigo-50/60 dark:active:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={label} src={isOut ? target?.photoUrl : c.callerPhoto} size="sm" />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {label} {c.isGroup ? '· Groupe' : ''}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-mono tabular-nums">
                        <Icon
                          className={`w-3.5 h-3.5 ${
                            c.status === 'missed' || c.status === 'declined'
                              ? 'text-red-600'
                              : 'text-blue-800 dark:text-violet-400'
                          }`}
                        />
                        <span>{isOut ? t.outgoing : c.status === 'missed' ? t.missed : t.incoming}</span>
                        <span>·</span>
                        <span>{formatMessageTime(c.createdAt, lang)}</span>
                        {c.durationSec > 0 && (
                          <>
                            <span>·</span>
                            <span>{formatDuration(c.durationSec)}</span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Effacer cet appel"
                      title="Effacer de l’historique"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteError('');
                        setDeletingCallId(c.id);
                      }}
                      className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={c.type === 'video' ? t.videoCall : t.audioCall}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (longPressedRef.current) return;
                        onStartCall(c.type, isOut ? c.calleeIds : [c.callerId], c.isGroup, c.conversationId);
                      }}
                      className="p-2.5 rounded-xl bg-indigo-50 dark:bg-slate-800 hover:bg-gradient-to-r hover:from-blue-800 hover:to-violet-700 hover:text-white text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      {c.type === 'video' ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Long-press / Delete Call Action Modal */}
      {selectedCall && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4"
          onClick={() => !busy && setDeletingCallId(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
              Historique d’appel
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Voulez-vous supprimer cet appel ou tout l’historique ?
            </p>
            {deleteError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{deleteError}</p>
            )}
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteOne(selectedCall.id)}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {busy ? 'Suppression…' : 'Supprimer cet appel'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteAll()}
                className="w-full py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 disabled:opacity-50 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold"
              >
                Supprimer tout l’historique
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeletingCallId(null)}
                className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete All Modal */}
      {confirmDeleteAll && !selectedCall && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => !busy && setConfirmDeleteAll(false)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
              Supprimer tout l’historique ?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tous les {sorted.length} appel(s) affichés seront effacés définitivement.
            </p>
            {deleteError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{deleteError}</p>
            )}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDeleteAll(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteAll()}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {busy ? 'Suppression…' : 'Tout supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface ActiveCallOverlayProps {
  t: Translations;
  call: CallRecord;
  currentUser: UserPublic;
  peerName: string;
  peerPhoto?: string;
  minimized?: boolean;
  onToggleMinimize?: (minimized: boolean) => void;
  onClose: () => void;
}

export const ActiveCallOverlay: React.FC<ActiveCallOverlayProps> = ({
  t,
  call,
  currentUser,
  peerName,
  peerPhoto,
  minimized = false,
  onToggleMinimize,
  onClose,
}) => {
  const isCaller = call.callerId === currentUser.uid;
  const [status, setStatus] = useState(call.status);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(call.type === 'audio');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [screenSharing, setScreenSharing] = useState(false);
  const initialTurbo = loadTurboSettings(currentUser.uid);
  const [nightModeSetting, setNightModeSetting] = useState<NightModeSetting>(initialTurbo.nightModeSetting);
  const [nightBoost, setNightBoost] = useState(initialTurbo.nightModeSetting === 'boost');
  const [videoQualityMode, setVideoQualityMode] = useState<VideoQualityMode>(initialTurbo.videoQualityMode);
  const [audioEconomyMode] = useState<boolean>(initialTurbo.audioEconomyMode);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [fillLight, setFillLight] = useState(false);
  const [hasTurnRelay, setHasTurnRelay] = useState(true);
  const [slowConnect, setSlowConnect] = useState(false);
  const [onHold, setOnHold] = useState(false);
  const [peerOnHold, setPeerOnHold] = useState(false);
  const [peerScreenSharing, setPeerScreenSharing] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputOption[]>([]);
  const [selectedSinkId, setSelectedSinkId] = useState<string>('default');
  const [showAudioSheet, setShowAudioSheet] = useState(false);
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [localAudioLevel, setLocalAudioLevel] = useState(0);
  const [remoteAudioLevel, setRemoteAudioLevel] = useState(0);
  const [quality, setQuality] = useState<CallQualityInfo>({ level: 'connecting', label: 'Connexion…' });
  const [supportsSinkId] = useState(() => {
    if (typeof window === 'undefined') return false;
    return typeof HTMLMediaElement.prototype.setSinkId === 'function';
  });

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const audioSenderRef = useRef<RTCRtpSender | null>(null);
  const videoSenderRef = useRef<RTCRtpSender | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const callDocRef = useRef<CallRecord>(call);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const iceRestartTimerRef = useRef<number | null>(null);
  const iceRestartAttemptsRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const localAnalyserRef = useRef<AnalyserNode | null>(null);
  const remoteAnalyserRef = useRef<AnalyserNode | null>(null);
  const answeredRef = useRef(false);
  const lastRemoteOfferRef = useRef('');
  const lastRemoteAnswerRef = useRef('');
  const isNegotiatingRef = useRef(false);
  const pendingIceRestartRef = useRef(false);
  const lastPacketsRef = useRef<{ lost: number; received: number } | null>(null);
  const lastCallBytesRef = useRef<number | null>(null);
  const closedRef = useRef(false);

  const showNotice = useCallback((msg: string) => {
    setActionNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setActionNotice('');
      noticeTimerRef.current = null;
    }, 2800);
  }, []);

  const ensureAudioContext = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const playRemoteAudio = useCallback(() => {
    const el = remoteAudioRef.current;
    if (!el) return;
    el.volume = 1;
    el.muted = speakerMuted || onHold || peerOnHold;
    const promise = el.play();
    if (promise && typeof promise.then === 'function') {
      promise
        .then(() => {
          setAudioBlocked(false);
        })
        .catch(() => {
          setAudioBlocked(true);
        });
    }
  }, [onHold, peerOnHold, speakerMuted]);

  const unlockAudioPlayback = useCallback(() => {
    ensureAudioContext();
    playRemoteAudio();
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.muted = true;
      void remoteVideoRef.current.play().catch(() => undefined);
    }
  }, [ensureAudioContext, playRemoteAudio]);

  const refreshAudioOutputs = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices.filter((d) => d.kind === 'audiooutput');
      const mapped: AudioOutputOption[] = outputs.map((d, idx) => {
        const label = d.label || (idx === 0 ? 'Haut-parleur / Défaut' : `Sortie audio ${idx + 1}`);
        return {
          deviceId: d.deviceId,
          label,
          kind: classifyAudioOutputDevice(label),
        };
      });
      setAudioOutputs(mapped);
    } catch {
      // Ignore permission restriction
    }
  }, []);

  const applyAudioOutput = async (deviceId: string, label: string) => {
    unlockAudioPlayback();
    setSpeakerMuted(false);
    setSelectedSinkId(deviceId);
    const el = remoteAudioRef.current;
    if (!el) return;
    el.muted = onHold || peerOnHold;
    if (typeof el.setSinkId === 'function') {
      try {
        await el.setSinkId(deviceId);
        showNotice(`Audio : ${label}`);
      } catch {
        showNotice('Sortie audio gérée par le téléphone.');
      }
    } else {
      showNotice('Sur iPhone, choisissez la sortie audio dans le centre de contrôle.');
    }
    setShowAudioSheet(false);
  };

  const attachAudioMeter = useCallback(
    (stream: MediaStream, target: 'local' | 'remote') => {
      try {
        // Avoid creating or hijacking a suspended AudioContext on remote WebRTC tracks
        // because some Android/iOS browsers silence <audio> playback when doing so.
        const ctx = audioCtxRef.current;
        if (!ctx || ctx.state !== 'running') return;
        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length === 0) return;
        const source = ctx.createMediaStreamSource(new MediaStream([audioTracks[0]]));
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);
        if (target === 'local') localAnalyserRef.current = analyser;
        else remoteAnalyserRef.current = analyser;
      } catch {
        // Metering is optional enhancement
      }
    },
    []
  );

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => undefined);
      wakeLockRef.current = null;
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (!navigator.wakeLock?.request || document.visibilityState !== 'visible') return;
    try {
      releaseWakeLock();
      wakeLockRef.current = await navigator.wakeLock.request('screen');
    } catch {
      // Ignore unsupported/denied wake lock
    }
  }, [releaseWakeLock]);

  const cleanupMedia = useCallback(() => {
    if (iceRestartTimerRef.current !== null) {
      window.clearTimeout(iceRestartTimerRef.current);
      iceRestartTimerRef.current = null;
    }
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    releaseWakeLock();
    screenTrackRef.current?.stop();
    screenTrackRef.current = null;
    localVideoTrackRef.current?.stop();
    localVideoTrackRef.current = null;
    localStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    localStreamRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    localAnalyserRef.current = null;
    remoteAnalyserRef.current = null;
    remoteAudioTrackRef.current = null;
    audioSenderRef.current = null;
    videoSenderRef.current = null;
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
  }, [releaseWakeLock]);

  const closeOnce = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    cleanupMedia();
    onClose();
  }, [cleanupMedia, onClose]);

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    while (pendingIceRef.current.length > 0) {
      const cand = pendingIceRef.current.shift();
      if (!cand) continue;
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidate
      }
    }
  }, []);

  const triggerIceRestart = useCallback(
    async (manual = false) => {
      const pc = pcRef.current;
      if (!pc) return;
      if (manual) unlockAudioPlayback();
      setReconnecting(true);

      if (!isCaller) {
        await sendCallControlMessage(call.id, currentUser.uid, 'request_ice_restart');
        if (manual) showNotice('Reconnexion demandée…');
        return;
      }

      if (isNegotiatingRef.current || pc.signalingState !== 'stable') {
        pendingIceRestartRef.current = true;
        return;
      }

      isNegotiatingRef.current = true;
      try {
        if (typeof pc.restartIce === 'function') pc.restartIce();
        const offer = await pc.createOffer({
          iceRestart: true,
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        const tunedOffer: RTCSessionDescriptionInit = {
          type: offer.type,
          sdp: safeApplyOpusSdp(offer.sdp),
        };
        try {
          await pc.setLocalDescription(tunedOffer);
        } catch {
          await pc.setLocalDescription(offer);
        }
        const finalDesc = pc.localDescription || offer;
        await updateCallRecord(call.id, {
          offerSdp: JSON.stringify(finalDesc),
        });
        if (manual) showNotice('Reconnexion en cours…');
      } catch {
        // Retry allowed on next network event
      } finally {
        isNegotiatingRef.current = false;
        if (pendingIceRestartRef.current && pc.signalingState === 'stable') {
          pendingIceRestartRef.current = false;
          void triggerIceRestart(false);
        }
      }
    },
    [call.id, currentUser.uid, isCaller, showNotice, unlockAudioPlayback]
  );

  const handleRemoteControlAction = useCallback(
    (action: CallControlAction) => {
      if (action === 'request_ice_restart' && isCaller) {
        void triggerIceRestart(false);
      } else if (action === 'hold') {
        setPeerOnHold(true);
      } else if (action === 'resume') {
        setPeerOnHold(false);
      } else if (action === 'video_on') {
        setHasRemoteVideo(true);
      } else if (action === 'video_off') {
        setHasRemoteVideo(false);
      } else if (action === 'screen_on') {
        setPeerScreenSharing(true);
        setHasRemoteVideo(true);
      } else if (action === 'screen_off') {
        setPeerScreenSharing(false);
      }
    },
    [isCaller, triggerIceRestart]
  );

  const finishCalleeAnswer = useCallback(
    async (pc: RTCPeerConnection, offerJson: string) => {
      if (!shouldApplyRemoteSdp(offerJson, lastRemoteOfferRef.current)) return;
      if (isNegotiatingRef.current) return;
      isNegotiatingRef.current = true;
      lastRemoteOfferRef.current = offerJson;
      try {
        const offer = JSON.parse(offerJson) as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await flushPendingIce(pc);

        // Locate negotiated video sender for screen sharing or audio->video upgrade
        const existingVideoSender = pc.getSenders().find((s) => s.track?.kind === 'video') ||
          pc.getTransceivers().find((tr) => tr.receiver.track?.kind === 'video')?.sender ||
          null;
        if (existingVideoSender) videoSenderRef.current = existingVideoSender;

        const answer = await pc.createAnswer();
        const tunedAnswer: RTCSessionDescriptionInit = {
          type: answer.type,
          sdp: safeApplyOpusSdp(answer.sdp),
        };
        try {
          await pc.setLocalDescription(tunedAnswer);
        } catch {
          await pc.setLocalDescription(answer);
        }
        const finalDesc = pc.localDescription || answer;
        await updateCallRecord(call.id, {
          status: 'active',
          answerSdp: JSON.stringify(finalDesc),
        });
      } catch {
        lastRemoteOfferRef.current = '';
      } finally {
        isNegotiatingRef.current = false;
      }
    },
    [call.id, flushPendingIce]
  );

  const attachLocalTracksAndHandlers = useCallback(
    (pc: RTCPeerConnection, stream: MediaStream | null) => {
      const remote = new MediaStream();
      remoteStreamRef.current = remote;
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remote;
        remoteVideoRef.current.muted = true; // ALWAYS muted to prevent mobile echo/conflict
      }

      const audioTracks = stream ? stream.getAudioTracks() : [];
      if (audioTracks.length > 0 && stream) {
        audioTracks.forEach((tr) => {
          tr.enabled = !muted && !onHold;
          const sender = pc.addTrack(tr, stream);
          audioSenderRef.current = sender;
        });
      } else {
        // Always negotiate audio even if local mic is temporarily unavailable so incoming voice works
        try {
          const tr = pc.addTransceiver('audio', { direction: 'recvonly' });
          audioSenderRef.current = tr.sender;
        } catch {
          // Ignore if browser rejects transceiver
        }
      }

      const videoTracks = stream ? stream.getVideoTracks() : [];
      if (videoTracks.length > 0 && stream) {
        localVideoTrackRef.current = videoTracks[0];
        videoSenderRef.current = pc.addTrack(videoTracks[0], stream);
        tuneVideoSender(videoSenderRef.current);
      } else if (isCaller && call.type === 'video') {
        // Reserve a video transceiver only for video calls (keeps audio calls ultra-compatible)
        try {
          const tr = pc.addTransceiver('video', { direction: 'sendrecv' });
          videoSenderRef.current = tr.sender;
        } catch {
          // Ignore if browser rejects empty transceiver
        }
      }

      if (stream) {
        attachAudioMeter(stream, 'local');
      }

      pc.ontrack = (ev) => {
        const incomingStream = ev.streams[0];
        if (incomingStream) {
          incomingStream.getTracks().forEach((tr) => {
            if (!remote.getTracks().some((t0) => t0.id === tr.id)) {
              remote.addTrack(tr);
            }
          });
        } else if (!remote.getTracks().some((t0) => t0.id === ev.track.id)) {
          remote.addTrack(ev.track);
        }

        if (ev.track.kind === 'audio') {
          remoteAudioTrackRef.current = ev.track;
          // Bind a fresh dedicated MediaStream directly to <audio> for iOS/Android compatibility
          const dedicatedAudio = new MediaStream([ev.track]);
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = dedicatedAudio;
            remoteAudioRef.current.autoplay = true;
            remoteAudioRef.current.setAttribute('playsinline', 'true');
            remoteAudioRef.current.volume = 1;
            remoteAudioRef.current.muted = speakerMuted || onHold || peerOnHold;
            playRemoteAudio();
          }
          ev.track.onunmute = () => {
            if (remoteAudioRef.current && remoteAudioRef.current.srcObject !== dedicatedAudio) {
              remoteAudioRef.current.srcObject = dedicatedAudio;
            }
            playRemoteAudio();
          };
          attachAudioMeter(dedicatedAudio, 'remote');
        }

        if (ev.track.kind === 'video') {
          ev.track.onmute = () => {
            if (!peerScreenSharing) setHasRemoteVideo(false);
          };
          ev.track.onunmute = () => {
            setHasRemoteVideo(true);
          };
          if (ev.track.readyState === 'live' && !ev.track.muted) {
            setHasRemoteVideo(true);
          }
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remote;
            remoteVideoRef.current.muted = true;
            void remoteVideoRef.current.play().catch(() => undefined);
          }
        }
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void addCallIceCandidate(call.id, currentUser.uid, ev.candidate.toJSON());
        }
      };

      const scheduleRestart = (delayMs: number) => {
        if (iceRestartTimerRef.current !== null || iceRestartAttemptsRef.current >= 4) return;
        iceRestartTimerRef.current = window.setTimeout(() => {
          iceRestartTimerRef.current = null;
          if (
            pcRef.current === pc &&
            pc.iceConnectionState !== 'connected' &&
            pc.iceConnectionState !== 'completed'
          ) {
            iceRestartAttemptsRef.current += 1;
            setSlowConnect(true);
            void triggerIceRestart(false);
            scheduleRestart(5000);
          }
        }, delayMs);
      };

      const handleStateSync = () => {
        const st = pc.connectionState;
        const iceSt = pc.iceConnectionState;

        if (st === 'connected' || iceSt === 'connected' || iceSt === 'completed') {
          if (iceRestartTimerRef.current !== null) {
            window.clearTimeout(iceRestartTimerRef.current);
            iceRestartTimerRef.current = null;
          }
          iceRestartAttemptsRef.current = 0;
          setReconnecting(false);
          setSlowConnect(false);
          setConnected(true);
          setStatus('active');
          playRemoteAudio();
          return;
        }

        if (iceSt === 'checking') {
          scheduleRestart(4500);
          return;
        }

        if (shouldTriggerIceRestart(st, iceSt)) {
          setReconnecting(true);
          if (st === 'failed' || iceSt === 'failed') {
            setSlowConnect(true);
            if (iceRestartAttemptsRef.current < 4) {
              iceRestartAttemptsRef.current += 1;
              void triggerIceRestart(false);
              scheduleRestart(5000);
            }
          } else if (iceSt === 'disconnected') {
            scheduleRestart(2000);
          }
        }
      };

      pc.onconnectionstatechange = handleStateSync;
      pc.oniceconnectionstatechange = handleStateSync;
    },
    [
      attachAudioMeter,
      call.id,
      call.type,
      currentUser.uid,
      isCaller,
      muted,
      onHold,
      peerOnHold,
      peerScreenSharing,
      playRemoteAudio,
      speakerMuted,
      triggerIceRestart,
    ]
  );

  const acquireLocalMedia = useCallback(async (): Promise<MediaStream | null> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      return null;
    }
    // Never force sampleRate or channelCount: older/budget Android phones & Bluetooth mics
    // reject those constraints with OverconstrainedError even when permission is granted.
    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };
    const attachAndReturn = (stream: MediaStream) => {
      localStreamRef.current = stream;
      const vt = stream.getVideoTracks()[0];
      if (vt) {
        localVideoTrackRef.current = vt;
        setTorchSupported(checkTrackSupportsTorch(vt));
        void applyCameraLowLightHint(vt, nightBoost);
      }
      if (localVideoRef.current && call.type === 'video' && vt) {
        localVideoRef.current.srcObject = stream;
      }
      void refreshAudioOutputs();
      return stream;
    };

    const acquireSafeAudioOnly = async (): Promise<MediaStream | null> => {
      try {
        return attachAndReturn(await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false }));
      } catch {
        try {
          return attachAndReturn(await navigator.mediaDevices.getUserMedia({ audio: true, video: false }));
        } catch {
          return null;
        }
      }
    };

    if (call.type === 'video') {
      // Try HD 720p@30 first, then graceful SD fallback, then audio-only silently
      try {
        const hdStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: getVideoConstraints(facingMode, 'hd', false),
        });
        return attachAndReturn(hdStream);
      } catch {
        try {
          const sdStream = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: getVideoConstraints(facingMode, 'sd', false),
          });
          return attachAndReturn(sdStream);
        } catch {
          setCamOff(true);
          return await acquireSafeAudioOnly();
        }
      }
    }

    return await acquireSafeAudioOnly();
  }, [call.type, facingMode, nightBoost, refreshAudioOutputs]);

  // Call duration timer once active
  useEffect(() => {
    if (status !== 'active') return;
    const id = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [status]);

  // Keep remote audio element volume/mute state synced; keep remote video ALWAYS muted
  useEffect(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.volume = 1;
      remoteAudioRef.current.muted = speakerMuted || onHold || peerOnHold;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = true;
    }
  }, [speakerMuted, onHold, peerOnHold]);

  // Auto-unlock remote audio playback on the very first touch anywhere during an active call
  useEffect(() => {
    if (status !== 'active') return;
    const onFirstTouch = () => {
      if (remoteAudioRef.current && remoteAudioRef.current.paused && remoteAudioRef.current.srcObject) {
        unlockAudioPlayback();
      }
    };
    document.addEventListener('pointerdown', onFirstTouch, { passive: true });
    document.addEventListener('touchstart', onFirstTouch, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onFirstTouch);
      document.removeEventListener('touchstart', onFirstTouch);
    };
  }, [status, unlockAudioPlayback]);

  // Keep Wake Lock active during call so screen doesn't kill audio on long calls
  useEffect(() => {
    if (status === 'active') {
      void requestWakeLock();
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && status === 'active') {
        void requestWakeLock();
        playRemoteAudio();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      releaseWakeLock();
    };
  }, [playRemoteAudio, releaseWakeLock, requestWakeLock, status]);

  // Auto-reconnect on network recovery (Wi-Fi <-> 4G handoff)
  useEffect(() => {
    const onOnline = () => {
      if (status === 'active') {
        void triggerIceRestart(false);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [status, triggerIceRestart]);

  // Live audio output list updates (Bluetooth headset plugged/paired during call)
  useEffect(() => {
    void refreshAudioOutputs();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const handler = () => void refreshAudioOutputs();
    md.addEventListener('devicechange', handler);
    return () => md.removeEventListener('devicechange', handler);
  }, [refreshAudioOutputs]);

  // Live audio level bars
  useEffect(() => {
    const buffer = new Uint8Array(64);
    const readLevel = (analyser: AnalyserNode | null): number => {
      if (!analyser) return 0;
      analyser.getByteFrequencyData(buffer);
      let sum = 0;
      for (let i = 0; i < buffer.length; i += 1) sum += buffer[i];
      return Math.min(100, Math.round((sum / buffer.length / 180) * 100));
    };
    const id = window.setInterval(() => {
      setLocalAudioLevel(muted || onHold ? 0 : readLevel(localAnalyserRef.current));
      setRemoteAudioLevel(speakerMuted || onHold || peerOnHold ? 0 : readLevel(remoteAnalyserRef.current));
    }, 140);
    return () => window.clearInterval(id);
  }, [muted, onHold, peerOnHold, speakerMuted]);

  // Live connection quality polling + adaptive bitrate + real byte metering via getStats()
  useEffect(() => {
    if (!connected && status !== 'active') return;
    lastCallBytesRef.current = null;
    const callDataCategory = call.type === 'video' ? 'videoCalls' : 'audioCalls';

    const id = window.setInterval(() => {
      const pc = pcRef.current;
      if (!pc) return;
      void pc
        .getStats()
        .then((stats) => {
          let rttMs: number | null = null;
          let lost = 0;
          let received = 0;
          let totalBytes = 0;
          stats.forEach((report) => {
            if (
              report.type === 'candidate-pair' &&
              (report as RTCIceCandidatePairStats).state === 'succeeded' &&
              typeof (report as RTCIceCandidatePairStats).currentRoundTripTime === 'number'
            ) {
              const rtt = (report as RTCIceCandidatePairStats).currentRoundTripTime;
              if (rtt !== undefined) rttMs = Math.round(rtt * 1000);
            }
            if (
              report.type === 'inbound-rtp' &&
              (report as RTCInboundRtpStreamStats).kind === 'audio'
            ) {
              lost += Number((report as RTCInboundRtpStreamStats).packetsLost || 0);
              received += Number((report as RTCInboundRtpStreamStats).packetsReceived || 0);
            }
            if (report.type === 'inbound-rtp') {
              totalBytes += Number((report as RTCInboundRtpStreamStats).bytesReceived || 0);
            }
            if (report.type === 'outbound-rtp') {
              totalBytes += Number((report as RTCOutboundRtpStreamStats).bytesSent || 0);
            }
          });
          let lossPct: number | null = null;
          if (lastPacketsRef.current) {
            const dLost = Math.max(0, lost - lastPacketsRef.current.lost);
            const dRecv = Math.max(0, received - lastPacketsRef.current.received);
            const total = dLost + dRecv;
            if (total > 0) lossPct = (dLost / total) * 100;
          }
          lastPacketsRef.current = { lost, received };
          setQuality(formatCallQuality(rttMs, lossPct));

          // Real call data usage metering (bytesSent + bytesReceived delta)
          if (totalBytes > 0) {
            if (lastCallBytesRef.current !== null && totalBytes > lastCallBytesRef.current) {
              const delta = totalBytes - lastCallBytesRef.current;
              recordDataUsage(callDataCategory, delta);
            }
            lastCallBytesRef.current = totalBytes;
          }

          // Adaptive Opus audio bitrate & intelligent video quality
          const audioBps = getAudioBitrateBps(audioEconomyMode, rttMs, lossPct);
          tuneAudioSenderBitrate(pc, audioBps);
          if (videoSenderRef.current && !camOff) {
            const videoPlan = getAdaptiveVideoParams(videoQualityMode, rttMs, lossPct);
            tuneVideoSender(
              videoSenderRef.current,
              videoPlan.maxBitrate,
              videoPlan.maxFramerate,
              videoPlan.scaleResolutionDownBy
            );
          }
        })
        .catch(() => undefined);
    }, 3000);
    return () => window.clearInterval(id);
  }, [audioEconomyMode, call.type, camOff, connected, status, videoQualityMode]);

  // Automatic SowChat Night Mode luminance sampling (tiny 32x24 offscreen canvas)
  useEffect(() => {
    if (nightModeSetting !== 'auto' || camOff || status !== 'active') return;
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 24;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const id = window.setInterval(() => {
      const video = localVideoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;
      try {
        ctx.drawImage(video, 0, 0, 32, 24);
        const frame = ctx.getImageData(0, 0, 32, 24).data;
        const avgLum = computeLuminanceAverage(frame);
        setNightBoost((prev) => {
          const next = shouldAutoEnableNightBoost(avgLum, prev);
          if (next !== prev) {
            void applyCameraLowLightHint(localVideoTrackRef.current, next);
          }
          return next;
        });
      } catch {
        // Ignore transient canvas sampling issues
      }
    }, 1800);
    return () => window.clearInterval(id);
  }, [camOff, nightModeSetting, status]);

  // Detect Wi-Fi <-> 4G handoff / reconnect events and trigger fast ICE restart
  useEffect(() => {
    if (status !== 'active' || typeof window === 'undefined') return;
    const onNetChange = () => {
      if (navigator.onLine && pcRef.current && pcRef.current.iceConnectionState !== 'connected') {
        void triggerIceRestart(false);
      }
    };
    window.addEventListener('online', onNetChange);
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    conn?.addEventListener?.('change', onNetChange);
    return () => {
      window.removeEventListener('online', onNetChange);
      conn?.removeEventListener?.('change', onNetChange);
    };
  }, [status]);

  // Outgoing unanswered call timeout (45s) -> mark as missed automatically
  useEffect(() => {
    if (!isCaller || status !== 'ringing') return;
    const timer = window.setTimeout(() => {
      if (closedRef.current) return;
      void updateCallRecord(call.id, { status: 'missed', durationSec: 0 });
      if (call.conversationId) {
        void sendMessage({
          conversationId: call.conversationId,
          senderId: currentUser.uid,
          senderName: currentUser.fullName,
          type: 'system',
          text: call.type === 'video' ? 'Appel vidéo manqué' : 'Appel audio manqué',
        }).catch(() => undefined);
      }
      setStatus('missed');
      showNotice('Aucune réponse — appel manqué');
      window.setTimeout(() => closeOnce(), 900);
    }, 45_000);
    return () => window.clearTimeout(timer);
  }, [call.conversationId, call.id, call.type, currentUser.fullName, currentUser.uid, isCaller, status]);

  // Rebind local preview when camera toggles back on or minimized changes
  useEffect(() => {
    if (!camOff && !minimized && localVideoRef.current) {
      if (screenSharing && screenTrackRef.current) {
        localVideoRef.current.srcObject = new MediaStream([screenTrackRef.current]);
      } else if (localVideoTrackRef.current) {
        localVideoRef.current.srcObject = new MediaStream([localVideoTrackRef.current]);
      } else if (localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      void localVideoRef.current.play().catch(() => undefined);
    }
  }, [camOff, minimized, screenSharing]);

  // Rebind remote video when remote video stream arrives or unminimized
  useEffect(() => {
    if (hasRemoteVideo && !minimized && remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
      remoteVideoRef.current.muted = true;
      void remoteVideoRef.current.play().catch(() => undefined);
    }
  }, [hasRemoteVideo, minimized]);

  // Loud, clear harmonic ringtone + vibration for incoming calls, classic ringback for outgoing calls
  useEffect(() => {
    if (status !== 'ringing') return;
    if (isCaller) {
      return startOutgoingRingback();
    }
    return startIncomingRingtone();
  }, [isCaller, status]);

  // Real-time call document, renegotiation & ICE candidate signaling
  useEffect(() => {
    const unsubCall = subscribeCallDoc(call.id, (latest) => {
      if (!latest) return;
      callDocRef.current = latest;
      if (latest.status === 'ended' || latest.status === 'declined' || latest.status === 'missed') {
        closeOnce();
        return;
      }
      setStatus(latest.status);

      const pc = pcRef.current;
      if (
        isCaller &&
        pc &&
        pc.signalingState === 'have-local-offer' &&
        shouldApplyRemoteSdp(latest.answerSdp, lastRemoteAnswerRef.current)
      ) {
        lastRemoteAnswerRef.current = latest.answerSdp!;
        try {
          const answer = JSON.parse(latest.answerSdp!) as RTCSessionDescriptionInit;
          void pc
            .setRemoteDescription(new RTCSessionDescription(answer))
            .then(() => flushPendingIce(pc))
            .then(() => playRemoteAudio())
            .catch(() => {
              lastRemoteAnswerRef.current = '';
            });
        } catch {
          lastRemoteAnswerRef.current = '';
        }
      }

      if (!isCaller && answeredRef.current && pc && shouldApplyRemoteSdp(latest.offerSdp, lastRemoteOfferRef.current)) {
        void finishCalleeAnswer(pc, latest.offerSdp!);
      }
    });

    const unsubIce = subscribeCallIceCandidates(
      call.id,
      (senderId, candidate) => {
        if (senderId === currentUser.uid) return;
        const pc = pcRef.current;
        if (pc && pc.remoteDescription) {
          void pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
        } else {
          pendingIceRef.current.push(candidate);
        }
      },
      (senderId, action) => {
        if (senderId === currentUser.uid) return;
        handleRemoteControlAction(action);
      }
    );

    return () => {
      unsubCall();
      unsubIce();
      cleanupMedia();
    };
  }, [
    call.id,
    cleanupMedia,
    closeOnce,
    currentUser.uid,
    finishCalleeAnswer,
    flushPendingIce,
    handleRemoteControlAction,
    isCaller,
    playRemoteAudio,
  ]);

  // Caller immediately starts media + fetches ICE servers in parallel + creates WebRTC SDP offer
  useEffect(() => {
    if (!isCaller) return;
    let active = true;
    const startCallerOffer = async () => {
      ensureAudioContext();
      const [stream, iceData] = await Promise.all([acquireLocalMedia(), fetchIceServers()]);
      if (!active) {
        stream?.getTracks().forEach((tr) => tr.stop());
        return;
      }
      setHasTurnRelay(iceData.hasTurn);
      const pc = new RTCPeerConnection({
        iceServers: iceData.iceServers,
        iceCandidatePoolSize: 10,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
      });
      pcRef.current = pc;
      attachLocalTracksAndHandlers(pc, stream);
      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: call.type === 'video',
        });
        const tunedOffer: RTCSessionDescriptionInit = {
          type: offer.type,
          sdp: safeApplyOpusSdp(offer.sdp),
        };
        try {
          await pc.setLocalDescription(tunedOffer);
        } catch {
          await pc.setLocalDescription(offer);
        }
        const finalDesc = pc.localDescription || offer;
        await updateCallRecord(call.id, {
          offerSdp: JSON.stringify(finalDesc),
        });
      } catch {
        // Signaling error
      }
    };
    void startCallerOffer();
    return () => {
      active = false;
    };
  }, [acquireLocalMedia, attachLocalTracksAndHandlers, call.id, call.type, ensureAudioContext, isCaller]);

  const toggleMute = () => {
    unlockAudioPlayback();
    const existingAudio = localStreamRef.current?.getAudioTracks() || [];
    if (existingAudio.length === 0 && navigator.mediaDevices?.getUserMedia) {
      // Silently retry attaching microphone if it was busy or unavailable at call start
      void navigator.mediaDevices
        .getUserMedia({ audio: true, video: false })
        .then(async (micStream) => {
          const track = micStream.getAudioTracks()[0];
          if (!track) return;
          localStreamRef.current = micStream;
          track.enabled = true;
          setMuted(false);
          if (audioSenderRef.current && pcRef.current) {
            const tr = pcRef.current.getTransceivers().find((t0) => t0.sender === audioSenderRef.current);
            if (tr && tr.direction === 'recvonly') {
              tr.direction = 'sendrecv';
            }
            await audioSenderRef.current.replaceTrack(track).catch(() => undefined);
          } else if (pcRef.current) {
            audioSenderRef.current = pcRef.current.addTrack(track, micStream);
          }
          void triggerIceRestart(false);
        })
        .catch(() => undefined);
      return;
    }
    const next = !muted;
    setMuted(next);
    existingAudio.forEach((tr) => {
      tr.enabled = !next && !onHold;
    });
  };

  const toggleHold = () => {
    unlockAudioPlayback();
    const next = !onHold;
    setOnHold(next);
    localStreamRef.current?.getAudioTracks().forEach((tr) => {
      tr.enabled = !next && !muted;
    });
    void sendCallControlMessage(call.id, currentUser.uid, next ? 'hold' : 'resume');
    showNotice(next ? 'Appel mis en pause' : 'Appel repris');
    setShowMoreSheet(false);
  };

  const stopScreenShare = async () => {
    const scTrack = screenTrackRef.current;
    screenTrackRef.current = null;
    if (scTrack) {
      scTrack.onended = null;
      scTrack.stop();
    }
    setScreenSharing(false);
    const sender = videoSenderRef.current;
    if (sender) {
      const camTrack = !camOff ? localVideoTrackRef.current : null;
      try {
        await sender.replaceTrack(camTrack);
      } catch {
        // Ignore replace failure
      }
    }
    void sendCallControlMessage(call.id, currentUser.uid, 'screen_off');
    if (camOff) {
      void sendCallControlMessage(call.id, currentUser.uid, 'video_off');
    }
  };

  const toggleScreenShare = async () => {
    unlockAudioPlayback();
    setShowMoreSheet(false);
    if (screenSharing) {
      await stopScreenShare();
      showNotice('Partage d’écran arrêté');
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      showNotice('Partage d’écran non disponible sur ce navigateur.');
      return;
    }
    if (!videoSenderRef.current) {
      showNotice('Partage d’écran indisponible sur cet appel.');
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const track = displayStream.getVideoTracks()[0];
      if (!track) return;
      screenTrackRef.current = track;
      track.onended = () => {
        void stopScreenShare();
      };
      await videoSenderRef.current.replaceTrack(track);
      setScreenSharing(true);
      void sendCallControlMessage(call.id, currentUser.uid, 'screen_on');
      showNotice('Partage d’écran actif');
    } catch {
      showNotice('Partage d’écran annulé.');
    }
  };

  const toggleCamera = async () => {
    unlockAudioPlayback();
    if (screenSharing) {
      await stopScreenShare();
    }
    const nextOff = !camOff;
    if (nextOff) {
      setCamOff(true);
      localVideoTrackRef.current && (localVideoTrackRef.current.enabled = false);
      localStreamRef.current?.getVideoTracks().forEach((tr) => {
        tr.enabled = false;
      });
      void sendCallControlMessage(call.id, currentUser.uid, 'video_off');
      return;
    }

    // Turning camera ON — acquire if missing (e.g. upgraded from audio call)
    if (localVideoTrackRef.current && localVideoTrackRef.current.readyState === 'live') {
      localVideoTrackRef.current.enabled = true;
      setCamOff(false);
      if (videoSenderRef.current) {
        void videoSenderRef.current.replaceTrack(localVideoTrackRef.current).catch(() => undefined);
      }
      void sendCallControlMessage(call.id, currentUser.uid, 'video_on');
      return;
    }

    try {
      let videoStream: MediaStream;
      try {
        videoStream = await navigator.mediaDevices.getUserMedia({
          video: getVideoConstraints(facingMode, 'hd', false),
        });
      } catch {
        videoStream = await navigator.mediaDevices.getUserMedia({
          video: getVideoConstraints(facingMode, 'sd', false),
        });
      }
      const newTrack = videoStream.getVideoTracks()[0];
      if (!newTrack) return;
      localVideoTrackRef.current = newTrack;
      void applyCameraLowLightHint(newTrack, nightBoost);
      if (videoSenderRef.current) {
        await videoSenderRef.current.replaceTrack(newTrack);
        tuneVideoSender(videoSenderRef.current);
      } else if (pcRef.current) {
        videoSenderRef.current = pcRef.current.addTrack(newTrack, localStreamRef.current || videoStream);
        tuneVideoSender(videoSenderRef.current);
        void triggerIceRestart(false);
      }
      setCamOff(false);
      void sendCallControlMessage(call.id, currentUser.uid, 'video_on');
      showNotice('Caméra HD activée');
    } catch {
      showNotice('Impossible d’activer la caméra.');
    }
  };

  const applyNightModeSetting = (mode: NightModeSetting) => {
    unlockAudioPlayback();
    setNightModeSetting(mode);
    const saved = loadTurboSettings(currentUser.uid);
    saveTurboSettings(currentUser.uid, { ...saved, nightModeSetting: mode });
    if (mode === 'boost') {
      setNightBoost(true);
      void applyCameraLowLightHint(localVideoTrackRef.current, true);
      showNotice('Mode nuit : Clair');
    } else if (mode === 'normal') {
      setNightBoost(false);
      void applyCameraLowLightHint(localVideoTrackRef.current, false);
      showNotice('Mode nuit : Normal');
    } else {
      showNotice('Mode nuit : Auto');
    }
  };

  const applyVideoQualityMode = (mode: VideoQualityMode) => {
    unlockAudioPlayback();
    setVideoQualityMode(mode);
    const saved = loadTurboSettings(currentUser.uid);
    saveTurboSettings(currentUser.uid, { ...saved, videoQualityMode: mode });
    const plan = getAdaptiveVideoParams(mode, null, null);
    if (videoSenderRef.current) {
      tuneVideoSender(videoSenderRef.current, plan.maxBitrate, plan.maxFramerate, plan.scaleResolutionDownBy);
    }
    showNotice(mode === 'economy' ? 'Vidéo : Éco' : mode === 'high' ? 'Vidéo : HD' : 'Vidéo : Normale');
  };

  const toggleTorch = async () => {
    const track = localVideoTrackRef.current;
    if (!track || !torchSupported) return;
    const next = !torchEnabled;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchEnabled(next);
      showNotice(next ? 'Flash activé' : 'Flash désactivé');
    } catch {
      showNotice('Flash non disponible sur cette caméra.');
    }
  };

  const toggleFillLight = () => {
    unlockAudioPlayback();
    setShowMoreSheet(false);
    const next = !fillLight;
    setFillLight(next);
    if (next && !nightBoost) {
      setNightBoost(true);
      void applyCameraLowLightHint(localVideoTrackRef.current, true);
    }
    showNotice(next ? 'Éclairage écran activé' : 'Éclairage écran désactivé');
  };

  const flipCamera = async () => {
    unlockAudioPlayback();
    setShowMoreSheet(false);
    const nextFacing: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: getVideoConstraints(nextFacing, 'hd', true),
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: getVideoConstraints(nextFacing, 'sd', true),
        });
      }
      const newTrack = stream.getVideoTracks()[0];
      if (!newTrack) return;
      const oldTrack = localVideoTrackRef.current;
      localVideoTrackRef.current = newTrack;
      setTorchEnabled(false);
      setTorchSupported(checkTrackSupportsTorch(newTrack));
      void applyCameraLowLightHint(newTrack, nightBoost);
      if (videoSenderRef.current) {
        await videoSenderRef.current.replaceTrack(newTrack);
        const plan = getAdaptiveVideoParams(videoQualityMode, null, null);
        tuneVideoSender(videoSenderRef.current, plan.maxBitrate, plan.maxFramerate, plan.scaleResolutionDownBy);
      }
      oldTrack?.stop();
      setFacingMode(nextFacing);
      setCamOff(false);
      showNotice(nextFacing === 'environment' ? 'Caméra arrière' : 'Caméra avant');
    } catch {
      showNotice('Une seule caméra disponible.');
    }
  };

  const logCallInConversation = async (outcomeText: string) => {
    if (!call.conversationId) return;
    try {
      await sendMessage({
        conversationId: call.conversationId,
        senderId: currentUser.uid,
        senderName: currentUser.fullName,
        type: 'system',
        text: outcomeText,
      });
    } catch {
      // Best-effort conversation call log
    }
  };

  const handleAccept = async () => {
    unlockAudioPlayback();
    answeredRef.current = true;
    setStatus('active');
    const [stream, iceData] = await Promise.all([acquireLocalMedia(), fetchIceServers()]);
    setHasTurnRelay(iceData.hasTurn);
    const pc = new RTCPeerConnection({
      iceServers: iceData.iceServers,
      iceCandidatePoolSize: 10,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
    });
    pcRef.current = pc;
    attachLocalTracksAndHandlers(pc, stream);
    const offerSdp = callDocRef.current.offerSdp || call.offerSdp;
    if (offerSdp) {
      await finishCalleeAnswer(pc, offerSdp);
    } else {
      await updateCallRecord(call.id, { status: 'active' });
    }
    playRemoteAudio();
  };

  const handleDecline = async () => {
    const label = call.type === 'video' ? 'Appel vidéo' : 'Appel audio';
    await updateCallRecord(call.id, { status: 'declined', durationSec: 0 });
    await logCallInConversation(`${label} refusé`);
    closeOnce();
  };

  const handleEnd = async () => {
    const label = call.type === 'video' ? 'Appel vidéo' : 'Appel audio';
    const outcome =
      status === 'active' || elapsed > 0
        ? `${label} · ${formatDuration(elapsed)}`
        : `${label} sans réponse`;
    await updateCallRecord(call.id, { status: 'ended', durationSec: elapsed });
    await logCallInConversation(outcome);
    closeOnce();
  };

  const statusText = reconnecting
    ? 'Reconnexion…'
    : onHold
      ? 'En pause'
      : peerOnHold
        ? `${peerName} est en pause`
        : status === 'active'
          ? connected || elapsed > 0
            ? formatDuration(elapsed)
            : 'Connexion…'
          : isCaller
            ? 'Appel en cours…'
            : 'Appel entrant…';

  const qualityColorClass =
    quality.level === 'excellent'
      ? 'text-emerald-400'
      : quality.level === 'good'
        ? 'text-lime-300'
        : quality.level === 'fair'
          ? 'text-amber-300'
          : quality.level === 'poor'
            ? 'text-rose-400'
            : 'text-slate-300';

  const audioDeviceIcon = (kind: AudioOutputKind) => {
    if (kind === 'bluetooth') return <Bluetooth className="w-4 h-4 text-sky-400" />;
    if (kind === 'headset') return <Headphones className="w-4 h-4 text-violet-300" />;
    if (kind === 'earpiece') return <Smartphone className="w-4 h-4 text-slate-200" />;
    return <Volume2 className="w-4 h-4 text-emerald-300" />;
  };

  return (
    <>
      {/* Always-mounted remote audio element so minimizing NEVER cuts the voice */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {minimized ? (
        <div className="fixed top-3 left-3 right-3 sm:left-auto sm:right-5 sm:w-80 z-50 bg-[#0d1430]/95 backdrop-blur-md border border-violet-500/40 rounded-2xl px-3.5 py-2.5 shadow-2xl text-white flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              unlockAudioPlayback();
              onToggleMinimize?.(false);
            }}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
          >
            <Avatar name={peerName} src={peerPhoto} size="xs" />
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{peerName}</p>
              <p className="text-[11px] font-mono tabular-nums text-emerald-300 truncate">
                {statusText}
              </p>
            </div>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={t.mute}
              className={`w-8 h-8 rounded-full flex items-center justify-center ${
                muted ? 'bg-white text-slate-950' : 'bg-white/15 hover:bg-white/25'
              }`}
            >
              {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onToggleMinimize?.(false)}
              aria-label="Agrandir l’appel"
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleEnd()}
              aria-label={t.endCall}
              className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center"
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`fixed inset-0 z-50 bg-gradient-to-b from-[#070c1f] via-[#0e1533] to-[#190d33] text-white flex flex-col items-center justify-between p-5 sm:p-8 transition-all ${
            fillLight ? 'ring-[22px] sm:ring-[32px] ring-inset ring-white/85' : ''
          }`}
          onClick={() => {
            if (audioBlocked || (status === 'active' && remoteAudioRef.current?.paused && remoteAudioRef.current?.srcObject)) {
              unlockAudioPlayback();
            }
          }}
        >
          {/* Top bar: Minimize, peer info, connection quality */}
          <div className="w-full max-w-lg flex items-start justify-between gap-2 pt-2 z-10">
            {onToggleMinimize && status === 'active' ? (
              <button
                type="button"
                onClick={() => onToggleMinimize(true)}
                aria-label="Réduire l’appel"
                title="Réduire l’appel"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-10" />
            )}

            <div className="text-center min-w-0 flex-1">
              <p className="text-xs font-medium text-violet-300 mb-1">
                {peerScreenSharing
                  ? 'Écran partagé'
                  : call.type === 'video' || !camOff
                    ? t.videoCall
                    : t.audioCall}{' '}
                {call.isGroup ? '· Groupe' : ''}
              </p>
              <h2 className="font-display font-bold text-xl sm:text-2xl truncate">{peerName}</h2>
              <p className="text-sm font-mono tabular-nums text-slate-300 mt-0.5">{statusText}</p>
              {status === 'active' && (
                <p className={`text-[11px] font-medium inline-flex items-center gap-1.5 mt-1 ${qualityColorClass}`}>
                  <Signal className="w-3 h-3" />
                  <span>{reconnecting ? 'Reconnexion…' : quality.label}</span>
                </p>
              )}
            </div>

            {status === 'active' ? (
              <button
                type="button"
                onClick={() => void triggerIceRestart(true)}
                aria-label="Reconnecter l’audio"
                title="Reconnecter l’audio"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${reconnecting ? 'animate-spin' : ''}`} />
              </button>
            ) : (
              <div className="w-10" />
            )}
          </div>

          {/* Tap-to-unblock audio banner for strict mobile autoplay */}
          {audioBlocked && status === 'active' && (
            <button
              type="button"
              onClick={unlockAudioPlayback}
              className="mt-3 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold shadow-lg flex items-center gap-2 z-20 animate-pulse"
            >
              <Volume2 className="w-4 h-4" />
              <span>Appuyez ici pour activer le son</span>
            </button>
          )}

          {actionNotice && (
            <div className="mt-2 px-3.5 py-1.5 rounded-xl bg-white/15 backdrop-blur-md text-xs font-medium text-white z-20">
              {actionNotice}
            </div>
          )}

          {slowConnect && !connected && status === 'active' && (
            <div className="mt-2 px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-[11px] text-amber-100 text-center max-w-sm z-20 flex items-center justify-center gap-2">
              <span>{hasTurnRelay ? 'Connexion audio en cours…' : 'Connexion lente entre les deux réseaux…'}</span>
              <button
                type="button"
                onClick={() => void triggerIceRestart(true)}
                className="px-2 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 text-white font-semibold shrink-0"
              >
                Réessayer
              </button>
            </div>
          )}

          {/* Main media area */}
          <div className="relative flex flex-col items-center justify-center flex-1 w-full max-w-lg my-4 min-h-0">
            {hasRemoteVideo ? (
              <div className="relative w-full h-full max-h-[430px] rounded-3xl overflow-hidden bg-slate-900 border border-white/10 shadow-2xl">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full transition-all ${
                    peerScreenSharing ? 'object-contain bg-black' : 'object-cover'
                  } ${nightBoost ? 'brightness-[1.38] contrast-[1.12] saturate-[1.08]' : ''}`}
                />
                {(!camOff || screenSharing) && (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`absolute top-3 right-3 w-24 h-32 sm:w-28 sm:h-36 object-cover rounded-2xl border-2 border-white/25 bg-slate-950 shadow-lg transition-all ${
                      screenSharing || facingMode === 'environment' ? '' : '-scale-x-100'
                    } ${nightBoost ? 'brightness-[1.38] contrast-[1.12] saturate-[1.08]' : ''}`}
                  />
                )}
              </div>
            ) : !camOff || screenSharing ? (
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`w-full max-h-[380px] object-cover rounded-3xl bg-slate-900 border border-white/10 shadow-2xl transition-all ${
                  screenSharing || facingMode === 'environment' ? '' : '-scale-x-100'
                } ${nightBoost ? 'brightness-[1.38] contrast-[1.12] saturate-[1.08]' : ''}`}
              />
            ) : (
              <div className="flex flex-col items-center gap-5">
                <Avatar
                  name={peerName}
                  src={peerPhoto}
                  size="xl"
                  className={`w-32 h-32 text-4xl ring-4 transition-all ${
                    connected
                      ? remoteAudioLevel > 12
                        ? 'ring-emerald-400 scale-[1.03]'
                        : 'ring-emerald-400/50'
                      : 'ring-violet-500/45 animate-pulse'
                  }`}
                />

                {/* Compact dual voice activity meter */}
                {status === 'active' && (
                  <div className="w-56 space-y-2">
                    <div className="flex items-center gap-2 text-[11px] text-slate-300">
                      <span className="w-12 text-right truncate">Voix</span>
                      <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-100"
                          style={{ width: `${Math.max(4, remoteAudioLevel)}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-300">
                      <span className="w-12 text-right truncate">Micro</span>
                      <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-violet-400 transition-all duration-100"
                          style={{ width: `${Math.max(4, localAudioLevel)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>

          {/* Primary thumb-friendly mobile control bar */}
          <div className="w-full max-w-md flex items-center justify-center gap-3 sm:gap-4 pb-3 z-10">
            {!isCaller && status === 'ringing' ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleDecline()}
                  aria-label={t.decline}
                  className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-lg"
                >
                  <PhoneOff className="w-7 h-7" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleAccept()}
                  aria-label={t.accept}
                  className="w-16 h-16 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center shadow-lg"
                >
                  <Phone className="w-7 h-7" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={t.mute}
                  title={muted ? 'Activer le micro' : 'Couper le micro'}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    muted ? 'bg-white text-slate-950' : 'bg-white/15 hover:bg-white/25'
                  }`}
                >
                  {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>

                <button
                  type="button"
                  onClick={() => void toggleCamera()}
                  aria-label={t.camera}
                  title={camOff ? 'Activer la caméra' : 'Couper la caméra'}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    !camOff ? 'bg-violet-600 text-white' : 'bg-white/15 hover:bg-white/25'
                  }`}
                >
                  {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    unlockAudioPlayback();
                    setShowAudioSheet(true);
                  }}
                  aria-label="Sortie audio / Bluetooth"
                  title="Haut-parleur / Bluetooth"
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    speakerMuted ? 'bg-white text-slate-950' : 'bg-white/15 hover:bg-white/25'
                  }`}
                >
                  {speakerMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>

                <button
                  type="button"
                  onClick={() => setShowMoreSheet(true)}
                  aria-label="Plus d’options"
                  title="Plus d’options"
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    screenSharing || onHold
                      ? 'bg-sky-500 text-white'
                      : 'bg-white/15 hover:bg-white/25'
                  }`}
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleEnd()}
                  aria-label={t.endCall}
                  title="Raccrocher"
                  className="w-14 h-14 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-lg"
                >
                  <PhoneOff className="w-6 h-6" />
                </button>
              </>
            )}
          </div>

          {/* Audio Output Picker Sheet (Speaker / Earpiece / Bluetooth / Headset) */}
          {showAudioSheet && (
            <div
              className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4"
              onClick={() => setShowAudioSheet(false)}
            >
              <div
                className="w-full max-w-sm bg-[#121936] border border-white/15 rounded-3xl p-5 shadow-2xl space-y-2.5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-1">
                  <h3 className="font-display font-bold text-base">Sortie audio</h3>
                  <button type="button" onClick={() => setShowAudioSheet(false)} aria-label={t.close}>
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {audioOutputs.length > 0 ? (
                  audioOutputs.map((dev) => {
                    const active = !speakerMuted && selectedSinkId === dev.deviceId;
                    return (
                      <button
                        key={dev.deviceId}
                        type="button"
                        onClick={() => void applyAudioOutput(dev.deviceId, dev.label)}
                        className={`w-full px-3.5 py-3 rounded-xl flex items-center justify-between text-sm transition-colors ${
                          active
                            ? 'bg-violet-600/30 border border-violet-400/60 text-white'
                            : 'bg-white/5 hover:bg-white/10 text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          {audioDeviceIcon(dev.kind)}
                          <span className="truncate">{dev.label}</span>
                        </span>
                        {active && <Check className="w-4 h-4 shrink-0 text-emerald-400" />}
                      </button>
                    );
                  })
                ) : (
                  <button
                    type="button"
                    onClick={() => void applyAudioOutput('default', 'Haut-parleur / Défaut')}
                    className="w-full px-3.5 py-3 rounded-xl bg-white/10 hover:bg-white/15 flex items-center gap-3 text-sm"
                  >
                    <Volume2 className="w-4 h-4 text-emerald-300" />
                    <span>Haut-parleur / Audio du téléphone</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSpeakerMuted((s) => !s);
                    setShowAudioSheet(false);
                  }}
                  className="w-full px-3.5 py-3 rounded-xl bg-white/5 hover:bg-white/10 flex items-center gap-3 text-sm text-slate-200"
                >
                  {speakerMuted ? (
                    <>
                      <Volume2 className="w-4 h-4 text-emerald-300" />
                      <span>Réactiver le son entrant</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-4 h-4 text-rose-400" />
                      <span>Couper le son entrant</span>
                    </>
                  )}
                </button>

                {!supportsSinkId && (
                  <p className="text-[11px] text-slate-400 pt-1 leading-relaxed">
                    Astuce : sur iPhone/iPad, choisissez Bluetooth, AirPods ou Haut-parleur depuis le centre de contrôle.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* More Useful Call Actions Sheet */}
          {showMoreSheet && (
            <div
              className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4"
              onClick={() => setShowMoreSheet(false)}
            >
              <div
                className="w-full max-w-sm bg-[#121936] border border-white/15 rounded-3xl p-5 shadow-2xl space-y-2"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-1">
                  <h3 className="font-display font-bold text-base">Options d’appel</h3>
                  <button type="button" onClick={() => setShowMoreSheet(false)} aria-label={t.close}>
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void toggleScreenShare()}
                  className="w-full px-3.5 py-3 rounded-xl bg-white/5 hover:bg-white/10 flex items-center gap-3 text-sm"
                >
                  {screenSharing ? (
                    <MonitorOff className="w-4 h-4 text-amber-300" />
                  ) : (
                    <Monitor className="w-4 h-4 text-sky-400" />
                  )}
                  <span>{screenSharing ? 'Arrêter le partage d’écran' : 'Partager l’écran'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void flipCamera()}
                  className="w-full px-3.5 py-3 rounded-xl bg-white/5 hover:bg-white/10 flex items-center gap-3 text-sm"
                >
                  <RotateCcw className="w-4 h-4 text-violet-300" />
                  <span>Retourner la caméra</span>
                </button>

                <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-2">
                  <p className="text-[11px] font-semibold text-amber-200 flex items-center gap-1.5">
                    <Moon className="w-3.5 h-3.5" /> Mode nuit
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'auto', label: 'Auto' },
                        { id: 'boost', label: 'Clair' },
                        { id: 'normal', label: 'Normal' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => applyNightModeSetting(opt.id)}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                          nightModeSetting === opt.id
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/10 hover:bg-white/20 text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-2">
                  <p className="text-[11px] font-semibold text-sky-200 flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5" /> Qualité vidéo
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'economy', label: 'Éco' },
                        { id: 'balanced', label: 'Normale' },
                        { id: 'high', label: 'HD' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => applyVideoQualityMode(opt.id)}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                          videoQualityMode === opt.id
                            ? 'bg-sky-400 text-slate-950'
                            : 'bg-white/10 hover:bg-white/20 text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void toggleTorch()}
                    className={`w-full px-3.5 py-3 rounded-xl flex items-center gap-3 text-sm ${
                      torchEnabled ? 'bg-yellow-400/25 border border-yellow-300/60 text-yellow-100' : 'bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <Flashlight className="w-4 h-4 text-yellow-300" />
                    <span>{torchEnabled ? 'Éteindre le flash' : 'Allumer le flash (nuit)'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleFillLight}
                  className={`w-full px-3.5 py-3 rounded-xl flex items-center gap-3 text-sm ${
                    fillLight ? 'bg-white/25 border border-white/60 text-white' : 'bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <Sun className="w-4 h-4 text-yellow-200" />
                  <span>{fillLight ? 'Éteindre l’éclairage écran' : 'Éclairage écran (selfie nuit)'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleHold}
                  className="w-full px-3.5 py-3 rounded-xl bg-white/5 hover:bg-white/10 flex items-center gap-3 text-sm"
                >
                  {onHold ? (
                    <Play className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Pause className="w-4 h-4 text-amber-300" />
                  )}
                  <span>{onHold ? 'Reprendre l’appel' : 'Mettre en pause'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMoreSheet(false);
                    void triggerIceRestart(true);
                  }}
                  className="w-full px-3.5 py-3 rounded-xl bg-white/5 hover:bg-white/10 flex items-center gap-3 text-sm"
                >
                  <RefreshCw className="w-4 h-4 text-emerald-400" />
                  <span>Reconnecter l’appel</span>
                </button>

                {onToggleMinimize && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreSheet(false);
                      onToggleMinimize(true);
                    }}
                    className="w-full px-3.5 py-3 rounded-xl bg-white/5 hover:bg-white/10 flex items-center gap-3 text-sm"
                  >
                    <Minimize2 className="w-4 h-4 text-slate-300" />
                    <span>Réduire en barre flottante</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
