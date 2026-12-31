export type DataCategory =
  | 'messages'
  | 'images'
  | 'videos'
  | 'audioCalls'
  | 'videoCalls'
  | 'documents';

export type DataUsagePeriod = 'today' | 'week' | 'month' | 'total';

export type VideoQualityMode = 'economy' | 'balanced' | 'high';
export type NightModeSetting = 'auto' | 'boost' | 'normal';

export interface SowChatTurboSettings {
  dataSaverMode: boolean;
  lowNetworkMode: boolean;
  audioEconomyMode: boolean;
  videoQualityMode: VideoQualityMode;
  nightModeSetting: NightModeSetting;
  autoDownloadOnMobile: boolean;
}

export const DEFAULT_TURBO_SETTINGS: SowChatTurboSettings = {
  dataSaverMode: false,
  lowNetworkMode: false,
  audioEconomyMode: true,
  videoQualityMode: 'balanced',
  nightModeSetting: 'auto',
  autoDownloadOnMobile: false,
};

export type DataUsageBuckets = Record<DataCategory, number>;

export interface DataUsageStore {
  byDay: Record<string, DataUsageBuckets>;
}

const TURBO_KEY_PREFIX = 'sowchat_turbo_settings_';
const USAGE_STORAGE_KEY = 'sowchat_data_usage_v1';
const PENDING_QUEUE_PREFIX = 'sowchat_pending_msgs_';

export const DATA_CATEGORIES: DataCategory[] = [
  'messages',
  'images',
  'videos',
  'audioCalls',
  'videoCalls',
  'documents',
];

export function emptyUsageBuckets(): DataUsageBuckets {
  return {
    messages: 0,
    images: 0,
    videos: 0,
    audioCalls: 0,
    videoCalls: 0,
    documents: 0,
  };
}

export function getDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadTurboSettings(uid?: string): SowChatTurboSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_TURBO_SETTINGS };
  try {
    const raw = localStorage.getItem(`${TURBO_KEY_PREFIX}${uid || 'default'}`);
    if (!raw) return { ...DEFAULT_TURBO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SowChatTurboSettings>;
    return {
      dataSaverMode: Boolean(parsed.dataSaverMode),
      lowNetworkMode: Boolean(parsed.lowNetworkMode),
      audioEconomyMode:
        parsed.audioEconomyMode !== undefined
          ? Boolean(parsed.audioEconomyMode)
          : DEFAULT_TURBO_SETTINGS.audioEconomyMode,
      videoQualityMode:
        parsed.videoQualityMode === 'economy' ||
        parsed.videoQualityMode === 'balanced' ||
        parsed.videoQualityMode === 'high'
          ? parsed.videoQualityMode
          : DEFAULT_TURBO_SETTINGS.videoQualityMode,
      nightModeSetting:
        parsed.nightModeSetting === 'auto' ||
        parsed.nightModeSetting === 'boost' ||
        parsed.nightModeSetting === 'normal'
          ? parsed.nightModeSetting
          : DEFAULT_TURBO_SETTINGS.nightModeSetting,
      autoDownloadOnMobile: Boolean(parsed.autoDownloadOnMobile),
    };
  } catch {
    return { ...DEFAULT_TURBO_SETTINGS };
  }
}

export function saveTurboSettings(uid: string | undefined, next: SowChatTurboSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${TURBO_KEY_PREFIX}${uid || 'default'}`, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('sowchat:turbo-changed', { detail: next }));
  } catch {
    // ignore storage quota errors
  }
}

export function loadDataUsageStore(): DataUsageStore {
  if (typeof window === 'undefined') return { byDay: {} };
  try {
    const raw = localStorage.getItem(USAGE_STORAGE_KEY);
    if (!raw) return { byDay: {} };
    const parsed = JSON.parse(raw) as Partial<DataUsageStore>;
    if (!parsed || typeof parsed.byDay !== 'object' || !parsed.byDay) return { byDay: {} };
    return { byDay: parsed.byDay };
  } catch {
    return { byDay: {} };
  }
}

export function recordDataUsage(
  category: DataCategory,
  bytes: number,
  now: Date = new Date()
): void {
  if (!Number.isFinite(bytes) || bytes <= 0) return;
  if (typeof window === 'undefined') return;
  const safeBytes = Math.round(bytes);
  const store = loadDataUsageStore();
  const key = getDayKey(now);
  const bucket = store.byDay[key] ? { ...emptyUsageBuckets(), ...store.byDay[key] } : emptyUsageBuckets();
  bucket[category] = (bucket[category] || 0) + safeBytes;
  store.byDay[key] = bucket;

  // Keep up to 120 most recent days to stay tiny in localStorage
  const sortedKeys = Object.keys(store.byDay).sort();
  if (sortedKeys.length > 120) {
    for (const oldKey of sortedKeys.slice(0, sortedKeys.length - 120)) {
      delete store.byDay[oldKey];
    }
  }

  try {
    localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

export function resetDataUsage(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(USAGE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function aggregateDataUsage(
  store: DataUsageStore,
  period: DataUsagePeriod,
  now: Date = new Date()
): DataUsageBuckets & { total: number } {
  const result = emptyUsageBuckets();
  const todayKey = getDayKey(now);

  const weekStart = new Date(now);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - 6);
  const weekStartKey = getDayKey(weekStart);

  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-`;

  for (const [dayKey, bucket] of Object.entries(store.byDay || {})) {
    const include =
      period === 'total' ||
      (period === 'today' && dayKey === todayKey) ||
      (period === 'week' && dayKey >= weekStartKey && dayKey <= todayKey) ||
      (period === 'month' && dayKey.startsWith(monthPrefix));
    if (!include || !bucket) continue;
    for (const cat of DATA_CATEGORIES) {
      const v = Number(bucket[cat] || 0);
      if (Number.isFinite(v) && v > 0) {
        result[cat] += v;
      }
    }
  }

  const total = DATA_CATEGORIES.reduce((sum, cat) => sum + result[cat], 0);
  return { ...result, total };
}

export function formatDataBytes(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe >= 1024 * 1024 * 1024) {
    return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} Go`;
  }
  if (safe >= 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(2)} Mo`;
  }
  if (safe >= 1024) {
    return `${(safe / 1024).toFixed(1)} Ko`;
  }
  return `${Math.round(safe)} o`;
}

export function estimateStringBytes(text: string): number {
  if (!text) return 0;
  try {
    return new TextEncoder().encode(text).length;
  } catch {
    return text.length * 2;
  }
}

export type NetworkKind = 'wifi' | '5g' | '4g' | 'weak' | 'offline' | 'unknown';

export interface NetworkProfile {
  online: boolean;
  kind: NetworkKind;
  label: string;
  isMeteredOrWeak: boolean;
}

interface NetworkInformationLike {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}

export function classifyNetworkProfile(input: {
  online: boolean;
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}): NetworkProfile {
  if (!input.online) {
    return { online: false, kind: 'offline', label: 'Hors ligne', isMeteredOrWeak: true };
  }
  const type = (input.type || '').toLowerCase();
  const eff = (input.effectiveType || '').toLowerCase();

  if (type === 'wifi' || type === 'ethernet') {
    return { online: true, kind: 'wifi', label: 'Wi-Fi', isMeteredOrWeak: false };
  }
  if (eff === '5g') {
    return { online: true, kind: '5g', label: '5G', isMeteredOrWeak: Boolean(input.saveData) };
  }
  if (eff === 'slow-2g' || eff === '2g') {
    return {
      online: true,
      kind: type === 'cellular' ? '4g' : 'weak',
      label: type === 'cellular' ? '4G' : 'Mobile',
      isMeteredOrWeak: true,
    };
  }
  if (type === 'cellular' || eff === '4g' || eff === '3g') {
    return {
      online: true,
      kind: '4g',
      label: '4G',
      isMeteredOrWeak: true,
    };
  }
  return { online: true, kind: 'unknown', label: 'Connecté', isMeteredOrWeak: Boolean(input.saveData) };
}

export function detectNetworkProfile(): NetworkProfile {
  if (typeof navigator === 'undefined') {
    return { online: true, kind: 'unknown', label: 'Connecté', isMeteredOrWeak: false };
  }
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  return classifyNetworkProfile({
    online: navigator.onLine,
    type: conn?.type,
    effectiveType: conn?.effectiveType,
    saveData: conn?.saveData,
  });
}

export interface AdaptiveVideoParams {
  maxBitrate: number;
  maxFramerate: number;
  scaleResolutionDownBy: number;
  label: string;
}

export function getAdaptiveVideoParams(
  mode: VideoQualityMode,
  rttMs: number | null,
  packetLossPct: number | null
): AdaptiveVideoParams {
  const rtt = rttMs ?? 0;
  const loss = packetLossPct ?? 0;
  const severeNetwork = loss >= 8 || rtt >= 450;
  const moderateNetwork = loss >= 3 || rtt >= 220;

  if (mode === 'economy' || severeNetwork) {
    return {
      maxBitrate: severeNetwork ? 240_000 : 380_000,
      maxFramerate: severeNetwork ? 15 : 20,
      scaleResolutionDownBy: severeNetwork ? 2.0 : 1.5,
      label: 'Économique',
    };
  }

  if (mode === 'high' && !moderateNetwork) {
    return {
      maxBitrate: 1_800_000,
      maxFramerate: 30,
      scaleResolutionDownBy: 1.0,
      label: 'Haute qualité',
    };
  }

  return {
    maxBitrate: moderateNetwork ? 580_000 : 950_000,
    maxFramerate: moderateNetwork ? 22 : 26,
    scaleResolutionDownBy: moderateNetwork ? 1.35 : 1.0,
    label: 'Équilibrée',
  };
}

export function getAudioBitrateBps(
  audioEconomyMode: boolean,
  rttMs: number | null,
  packetLossPct: number | null
): number {
  const loss = packetLossPct ?? 0;
  const rtt = rttMs ?? 0;
  if (loss >= 6 || rtt >= 380) return 18_000;
  if (audioEconomyMode) return 24_000;
  return 48_000;
}

export function computeLuminanceAverage(rgba: Uint8ClampedArray | number[]): number {
  if (!rgba || rgba.length < 4) return 128;
  let sum = 0;
  let count = 0;
  for (let i = 0; i + 2 < rgba.length; i += 4) {
    // Rec. 709 luma formula
    sum += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    count += 1;
  }
  return count > 0 ? sum / count : 128;
}

export function shouldAutoEnableNightBoost(avgLuminance: number, currentlyEnabled: boolean): boolean {
  // Hysteresis prevents rapid flickering around the threshold
  if (currentlyEnabled) return avgLuminance < 92;
  return avgLuminance < 72;
}

export function getImageCompressionForSettings(settings: SowChatTurboSettings): {
  maxDimension: number;
  quality: number;
} {
  if (settings.dataSaverMode || settings.lowNetworkMode) {
    return { maxDimension: 480, quality: 0.56 };
  }
  return { maxDimension: 640, quality: 0.72 };
}

export function shouldAutoLoadMedia(
  settings: SowChatTurboSettings,
  network: NetworkProfile,
  mediaType: 'image' | 'video'
): boolean {
  if (!network.online) return false;
  if (settings.dataSaverMode || settings.lowNetworkMode) return false;
  if (network.isMeteredOrWeak) {
    if (mediaType === 'video') return Boolean(settings.autoDownloadOnMobile);
    return network.kind !== 'weak' || Boolean(settings.autoDownloadOnMobile);
  }
  return true;
}

export interface PendingOfflineMessage {
  localId: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  replyTo?: { id: string; text: string; sender: string };
  recipientIds?: string[];
  createdAtMs: number;
}

export function listPendingMessages(uid: string): PendingOfflineMessage[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = localStorage.getItem(`${PENDING_QUEUE_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PendingOfflineMessage[]) : [];
  } catch {
    return [];
  }
}

export function enqueuePendingMessage(uid: string, msg: PendingOfflineMessage): PendingOfflineMessage[] {
  const existing = listPendingMessages(uid);
  const next = [...existing.filter((m) => m.localId !== msg.localId), msg].slice(-100);
  if (typeof window !== 'undefined' && uid) {
    try {
      localStorage.setItem(`${PENDING_QUEUE_PREFIX}${uid}`, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next;
}

export function removePendingMessage(uid: string, localId: string): PendingOfflineMessage[] {
  const next = listPendingMessages(uid).filter((m) => m.localId !== localId);
  if (typeof window !== 'undefined' && uid) {
    try {
      localStorage.setItem(`${PENDING_QUEUE_PREFIX}${uid}`, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}
