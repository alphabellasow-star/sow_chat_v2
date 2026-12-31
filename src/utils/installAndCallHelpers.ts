export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export type AudioOutputKind = 'speaker' | 'earpiece' | 'bluetooth' | 'headset' | 'default';

export type CallControlAction =
  | 'request_ice_restart'
  | 'hold'
  | 'resume'
  | 'video_on'
  | 'video_off'
  | 'screen_on'
  | 'screen_off';

export interface CallControlPayload {
  __sowchatControl: CallControlAction;
  ts: number;
}

const VALID_CONTROL_ACTIONS = new Set<CallControlAction>([
  'request_ice_restart',
  'hold',
  'resume',
  'video_on',
  'video_off',
  'screen_on',
  'screen_off',
]);

export const RESILIENT_INTERNATIONAL_STUN_SERVERS: IceServerEntry[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.relay.metered.ca:80' },
  { urls: 'stun:stun.qq.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
];

export function mergeIceServers(primary?: IceServerEntry[]): IceServerEntry[] {
  const seen = new Set<string>();
  const combined: IceServerEntry[] = [];

  for (const entry of [...(primary || []), ...RESILIENT_INTERNATIONAL_STUN_SERVERS]) {
    if (!entry || !entry.urls) continue;
    const key = Array.isArray(entry.urls) ? entry.urls.join(',') : entry.urls;
    const fullKey = `${key}|${entry.username || ''}`;
    if (seen.has(fullKey)) continue;
    seen.add(fullKey);
    combined.push(entry);
  }

  return combined;
}

export function shouldTriggerIceRestart(
  connectionState: string,
  iceConnectionState: string
): boolean {
  return (
    connectionState === 'failed' ||
    iceConnectionState === 'failed' ||
    iceConnectionState === 'disconnected'
  );
}

export function shouldApplyRemoteSdp(nextSdp: string | undefined, lastAppliedSdp: string): boolean {
  if (!nextSdp || !nextSdp.trim()) return false;
  return nextSdp !== lastAppliedSdp;
}

export function classifyAudioOutputDevice(label: string): AudioOutputKind {
  const lower = (label || '').toLowerCase();
  if (
    lower.includes('bluetooth') ||
    lower.includes('airpods') ||
    lower.includes('buds') ||
    lower.includes('bose') ||
    lower.includes('jbl') ||
    lower.includes('hands-free') ||
    lower.includes('handsfree') ||
    lower.includes('a2dp') ||
    lower.includes('freebuds') ||
    lower.includes('bt ')
  ) {
    return 'bluetooth';
  }
  if (
    lower.includes('headset') ||
    lower.includes('headphone') ||
    lower.includes('casque') ||
    lower.includes('écouteur') ||
    lower.includes('ecouteur') ||
    lower.includes('wired') ||
    lower.includes('usb audio') ||
    lower.includes('earphone')
  ) {
    return 'headset';
  }
  if (lower.includes('earpiece') || lower.includes('receiver') || lower.includes('combiné')) {
    return 'earpiece';
  }
  if (lower.includes('speaker') || lower.includes('haut-parleur') || lower.includes('loud')) {
    return 'speaker';
  }
  return 'default';
}

export function buildCallControlMessage(action: CallControlAction, nowMs = Date.now()): CallControlPayload {
  return {
    __sowchatControl: action,
    ts: nowMs,
  };
}

export function parseCallControlMessage(raw: unknown): CallControlAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = (raw as { __sowchatControl?: unknown }).__sowchatControl;
  if (typeof candidate !== 'string') return null;
  if (VALID_CONTROL_ACTIONS.has(candidate as CallControlAction)) {
    return candidate as CallControlAction;
  }
  return null;
}

export interface CallQualityInfo {
  level: 'excellent' | 'good' | 'fair' | 'poor' | 'connecting';
  label: string;
}

export function formatCallQuality(
  rttMs: number | null,
  packetLossPct: number | null
): CallQualityInfo {
  if (rttMs === null || !Number.isFinite(rttMs)) {
    return { level: 'connecting', label: 'Connexion…' };
  }
  const loss = packetLossPct !== null && Number.isFinite(packetLossPct) ? packetLossPct : 0;
  if (rttMs <= 120 && loss <= 2) {
    return { level: 'excellent', label: 'Excellente' };
  }
  if (rttMs <= 260 && loss <= 5) {
    return { level: 'good', label: 'Bonne' };
  }
  if (rttMs <= 500 && loss <= 10) {
    return { level: 'fair', label: 'Moyenne' };
  }
  return { level: 'poor', label: 'Faible' };
}

/**
 * Optimizes Opus voice parameters in SDP for clear, resilient continuous mobile calls:
 * - useinbandfec=1 enables forward error correction on packet loss (4G/cellular)
 * - usedtx=0 avoids clipping quiet speech
 * - maxaveragebitrate=48000 balances crisp voice with low bandwidth
 */
export function hasRelayIceServer(servers?: IceServerEntry[]): boolean {
  if (!Array.isArray(servers) || servers.length === 0) return false;
  return servers.some((entry) => {
    const urls = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
    return urls.some((u) => typeof u === 'string' && /^(turn|turns):/i.test(u.trim()));
  });
}

export type VideoQualityTier = 'hd' | 'sd';

export function getVideoConstraints(
  facingMode: 'user' | 'environment',
  tier: VideoQualityTier = 'hd',
  exactFacing = false
): MediaTrackConstraints {
  const facing = exactFacing ? { exact: facingMode } : facingMode;
  if (tier === 'sd') {
    return {
      facingMode: facing,
      width: { ideal: 640, min: 320 },
      height: { ideal: 480, min: 240 },
      frameRate: { ideal: 24, max: 30 },
    };
  }
  return {
    facingMode: facing,
    width: { ideal: 1280, min: 320 },
    height: { ideal: 720, min: 240 },
    frameRate: { ideal: 30, max: 30 },
  };
}

export function getVideoFilterStyle(nightBoost: boolean): string {
  return nightBoost ? 'brightness(1.38) contrast(1.12) saturate(1.08)' : 'none';
}

export function boostOpusVoiceSdp(sdp: string): string {
  if (!sdp || !sdp.includes('opus/48000')) return sdp;
  const match = sdp.match(/a=rtpmap:(\d+)\s+opus\/48000/i);
  if (!match) return sdp;
  const pt = match[1];
  const fmtpRegex = new RegExp(`a=fmtp:${pt}\\s+([^\\r\\n]+)`, 'i');
  if (!fmtpRegex.test(sdp)) return sdp;
  return sdp.replace(fmtpRegex, (_full, params: string) => {
    const cleaned = params
      .replace(/;?\s*useinbandfec=\d+/gi, '')
      .replace(/;?\s*usedtx=\d+/gi, '')
      .replace(/;?\s*maxaveragebitrate=\d+/gi, '')
      .replace(/^;+|;+$/g, '')
      .trim();
    const extra = 'useinbandfec=1;usedtx=0;maxaveragebitrate=48000';
    return `a=fmtp:${pt} ${cleaned ? `${cleaned};${extra}` : extra}`;
  });
}

export function getShareableAppUrl(href?: string): string {
  if (!href) return '';
  try {
    const parsed = new URL(href);
    return `${parsed.origin}/`;
  } catch {
    return href;
  }
}

export function buildWhatsAppShareUrl(appUrl: string, senderName?: string): string {
  const cleanUrl = getShareableAppUrl(appUrl) || appUrl;
  const intro = senderName?.trim()
    ? `${senderName.trim()} vous invite sur NEXILYA !`
    : 'Rejoignez-moi sur NEXILYA !';

  const message = [
    intro,
    `Ouvrez ce lien pour discuter et appeler en audio/vidéo : ${cleanUrl}`,
    `• Sur iPhone (Safari) : touchez Partager puis « Sur l’écran d’accueil ».`,
    `• Sur Android (Chrome) : touchez « Installer l’application ».`,
  ].join('\n');

  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
